import os
import io
import time
import uuid
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any

from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from fastapi.responses import StreamingResponse
import cv2

from langgraph.graph import StateGraph, START, END
from typing_extensions import TypedDict

from app.core.config import settings
from app.vision.detector import Detector
from app.vision.safety_rules import SafetyRulesEngine
from app.models.safety_rule import SafetyRule
from app.models.investigation import Investigation
from app.services.document_service import DocumentService
from app.schemas.milestone3_schemas import (
    PolicyRuleCitation,
    VisualDetectionItem,
    IdentifiedViolation,
    InvestigationNodeExecution,
    ComplianceEvaluationItem,
    HazardRiskItem,
    PrioritizedCorrectiveAction,
    InvestigationFinalDossier,
    InvestigationDetailResponse,
)

logger = logging.getLogger("safevision.investigation_service")


# -------------------------------------------------------------------
# LANGGRAPH 6-NODE STATE DEFINITION FOR INVESTIGATION PIPELINE
# -------------------------------------------------------------------
class InvestigationState(TypedDict, total=False):
    investigation_id: str
    original_filename: str
    incident_description: str
    db: Any
    organization_id: str
    repository_id: Optional[str]
    confidence_threshold: float

    # Visual Evidence
    original_image_path: str
    annotated_image_path: str
    original_image_url: str
    annotated_image_url: str
    detected_workers_count: int
    compliance_score: float
    visual_findings: List[Dict[str, Any]]
    compliant_detections: List[Dict[str, Any]]
    identified_violations: List[Dict[str, Any]]

    # RAG Policies
    retrieved_policies: List[Dict[str, Any]]

    # LangGraph Node Tracking Timeline
    timeline: List[Dict[str, Any]]

    # Node 3 Outputs: Policy Compliance Assessment
    compliance_evaluations: List[Dict[str, Any]]

    # Node 4 Outputs: Risk Assessment
    risk_level: str
    risk_score: int
    risk_explanation: str
    hazard_breakdown: List[Dict[str, Any]]

    # Node 5 Outputs: Precautions and Corrective Actions
    immediate_actions: List[str]
    preventive_measures: List[str]
    corrective_actions: List[Dict[str, Any]]

    # Node 6 Outputs: Final Safety Report
    final_dossier: Dict[str, Any]


# -------------------------------------------------------------------
# LANGGRAPH NODE 1: VISUAL EVIDENCE ANALYSIS
# -------------------------------------------------------------------
def visual_evidence_analysis_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 1 – Visual Evidence Analysis:
    Runs YOLO computer vision detection and SafetyRulesEngine evaluation.
    Extracts actual detected violations, compliant PPE items, and renders
    OpenCV annotated image with color-coded bounding boxes.
    """
    t0 = time.perf_counter()
    orig_path = state["original_image_path"]
    annotated_path = state["annotated_image_path"]
    conf_thresh = state.get("confidence_threshold", 0.25)
    db = state["db"]
    org_id = state["organization_id"]

    detector = Detector()
    try:
        raw_detections = detector.detect_image(
            image_path=orig_path,
            confidence_threshold=conf_thresh,
        )
    except Exception as e:
        logger.error(f"Detector failed on {orig_path}: {e}")
        raw_detections = []

    active_rules = db.query(SafetyRule).filter(
        SafetyRule.organization_id == org_id,
        SafetyRule.enabled == True,
    ).all()

    findings, eval_stats = SafetyRulesEngine.evaluate(
        detections=raw_detections,
        rules=active_rules,
        image_input=orig_path,
    )

    # Generate OpenCV annotated image directly over original image
    annotated_url = state.get("annotated_image_url", state["original_image_url"])
    try:
        from app.vision.annotator import Annotator
        cv_annotated = Annotator.draw_annotations_opencv(
            image_input=orig_path,
            detections=raw_detections,
            findings=findings,
            eval_stats=eval_stats,
        )
        Annotator.save_annotated_image(cv_annotated, annotated_path)
        annotated_url = f"/media/investigations/{Path(annotated_path).name}"
    except Exception as e:
        logger.error(f"OpenCV annotated image generation failed: {e}")

    # Build detection item lists
    all_visual_items: List[Dict[str, Any]] = []
    compliant_items: List[Dict[str, Any]] = []

    # Map findings per detection index for status lookup
    det_violation_map: Dict[int, bool] = {}
    det_review_map: Dict[int, bool] = {}
    for fc in findings:
        t_idx = fc.target_detection_index
        if t_idx is not None:
            if fc.assessment_status == "VIOLATION":
                det_violation_map[t_idx] = True
            elif fc.assessment_status == "REVIEW_REQUIRED":
                det_review_map[t_idx] = True

    for i, det in enumerate(raw_detections):
        cat = det.canonical_class or det.class_name
        status_val = "COMPLIANT"
        if "no_" in cat:
            status_val = "VIOLATION"
        elif cat == "person":
            # Person status based on associated findings
            person_findings = [f for f in findings if f.associated_person_index == i]
            has_violation = any(f.assessment_status == "VIOLATION" for f in person_findings)
            has_review = any(f.assessment_status == "REVIEW_REQUIRED" for f in person_findings)
            if has_violation:
                status_val = "VIOLATION"
            elif has_review:
                status_val = "REVIEW_REQUIRED"
            else:
                status_val = "COMPLIANT"
        elif i in det_violation_map:
            status_val = "VIOLATION"
        elif i in det_review_map:
            status_val = "REVIEW_REQUIRED"

        # Associate worker ID
        worker_id_label = None
        if cat == "person":
            matching_fc = next((f for f in findings if f.associated_person_index == i), None)
            worker_id_label = getattr(matching_fc, "worker_id", None) if matching_fc else None

        item_dict = {
            "label": cat.replace("_", " ").title(),
            "category": cat,
            "confidence": round(det.confidence, 2),
            "bbox": [round(b, 1) for b in det.bbox],
            "status": status_val,
            "worker_id": worker_id_label,
        }
        all_visual_items.append(item_dict)
        if status_val == "COMPLIANT":
            compliant_items.append(item_dict)

    # Collect actual identified violations with worker IDs
    violations_list: List[Dict[str, Any]] = []
    seen_viol_keys = set()
    for fc in findings:
        if fc.assessment_status == "VIOLATION":
            cat = fc.category
            w_id = getattr(fc, "worker_id", None) or "WORKER"
            key = f"{w_id}-{cat}"
            if key in seen_viol_keys:
                continue
            seen_viol_keys.add(key)
            viol_id = f"VIOL-{uuid.uuid4().hex[:6].upper()}"
            evid_str = fc.description or f"Missing required {cat.replace('_', ' ')} in active work zone."
            act_str = fc.recommended_action or f"Mandate and verify {cat} before continuing operations."
            violations_list.append({
                "violation_id": viol_id,
                "id": viol_id,
                "category": cat,
                "severity": fc.severity.upper() if fc.severity else "HIGH",
                "title": f"{w_id}: Missing {cat.replace('_', ' ').title()}",
                "description": evid_str,
                "visual_evidence": evid_str,
                "evidence": evid_str,
                "recommended_action": act_str,
                "action": act_str,
                "worker_id": w_id,
                "mapped_rule_citation": None,
            })

    workers_count = sum(1 for d in all_visual_items if d["category"] == "person")
    if workers_count == 0 and all_visual_items:
        workers_count = 1

    compliance_score = max(0.0, round(100.0 - (len(violations_list) * 35.0), 1))
    duration = round((time.perf_counter() - t0) * 1000, 2)

    node_record = {
        "node_id": "node_1_visual_evidence_analysis",
        "name": "Node 1 – Visual Evidence Analysis",
        "status": "completed",
        "processing_description": f"Executed YOLO inference and safety rules engine. Detected {len(all_visual_items)} visual object(s) and identified {len(violations_list)} safety infraction(s).",
        "input_data": {
            "image": Path(orig_path).name,
            "confidence_threshold": conf_thresh,
        },
        "output_data": {
            "detected_workers_count": workers_count,
            "violations_count": len(violations_list),
            "compliance_score": compliance_score,
            "violation_categories": [v["category"] for v in violations_list],
        },
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "visual_findings": all_visual_items,
        "compliant_detections": compliant_items,
        "identified_violations": violations_list,
        "annotated_image_url": annotated_url,
        "detected_workers_count": workers_count,
        "compliance_score": compliance_score,
    }


# -------------------------------------------------------------------
# LANGGRAPH NODE 2: POLICY RETRIEVAL
# -------------------------------------------------------------------
def policy_retrieval_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 2 – Policy Retrieval:
    Uses the ACTUAL detected violations from Node 1 to perform semantic
    retrieval against uploaded safety policy documents in the vector database.
    """
    t0 = time.perf_counter()
    violations = state.get("identified_violations", [])
    db = state["db"]
    org_id = state["organization_id"]
    repo_id = state.get("repository_id")

    queries: List[str] = []
    if violations:
        for v in violations:
            cat = v.get("category", "")
            if "helmet" in cat:
                queries.append("mandatory industrial hardhat head protection ANSI Z89.1")
            elif "vest" in cat:
                queries.append("high visibility safety vest reflective clothing Class 2 ANSI/ISEA 107")
            elif "glove" in cat:
                queries.append("hand protection cut puncture chemical safety gloves")
            elif "goggle" in cat or "eye" in cat:
                queries.append("eye protection safety goggles ANSI Z87.1 glasses")
            elif "boot" in cat or "foot" in cat:
                queries.append("safety footwear steel toe boots ASTM F2413")
            elif "mask" in cat or "respirat" in cat:
                queries.append("respiratory protection dust mask particulate respirator")
            elif "harness" in cat or "fall" in cat:
                queries.append("personal fall arrest system PFAS safety harness lanyard tie-off")
            else:
                queries.append(f"mandatory {cat.replace('_', ' ')} requirements PPE compliance")
    else:
        # Compliant scenario
        queries.append("mandatory personal protective equipment standard operating procedures general safety rules")

    # Search vector chunks across document repository
    retrieved: List[Dict[str, Any]] = []
    seen_chunk_ids = set()

    for q in queries:
        try:
            chunks = DocumentService.search_chunks(
                db=db,
                query_text=q,
                organization_id=org_id,
                repository_id=repo_id,
                limit=3,
            )
            for c in chunks:
                if c.id not in seen_chunk_ids:
                    seen_chunk_ids.add(c.id)
                    retrieved.append({
                        "document_id": c.document_id,
                        "document_name": c.document.filename if c.document else "Safety Policy Manual",
                        "repository_name": c.document.repository.name if (c.document and c.document.repository) else "Enterprise Standards",
                        "page_number": c.page_number or 1,
                        "rule_category": "regulatory_compliance",
                        "rule_text": c.content.strip(),
                        "relevance_score": round(float(getattr(c, "similarity_score", 0.85)), 2),
                    })
        except Exception as e:
            logger.warning(f"RAG search error for query '{q}': {e}")

    # Fallback to statutory standards if repository has no indexed documents
    if not retrieved:
        logger.info("No matching policy chunks found in vector store; utilizing statutory baseline standards.")
        retrieved.append({
            "document_id": "std-osha-1910",
            "document_name": "General Industry Safety & Health Regulations (29 CFR 1910)",
            "repository_name": "Statutory Standards Repository",
            "page_number": 1,
            "rule_category": "ppe_mandate",
            "rule_text": "Protective equipment, including personal protective equipment for eyes, face, head, and extremities, protective clothing, and protective shields, shall be provided, used, and maintained in a sanitary and reliable condition.",
            "relevance_score": 0.88,
        })

    duration = round((time.perf_counter() - t0) * 1000, 2)

    node_record = {
        "node_id": "node_2_policy_retrieval",
        "name": "Node 2 – Policy Retrieval",
        "status": "completed",
        "processing_description": f"Retrieved {len(retrieved)} relevant regulatory policy clause(s) using {len(queries)} violation-specific semantic search queries.",
        "input_data": {
            "search_queries": queries,
            "repository_id": repo_id or "all_repositories",
        },
        "output_data": {
            "policies_retrieved_count": len(retrieved),
            "source_documents": list(set(p["document_name"] for p in retrieved)),
        },
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "retrieved_policies": retrieved,
    }


# -------------------------------------------------------------------
# LANGGRAPH NODE 3: POLICY COMPLIANCE ASSESSMENT
# -------------------------------------------------------------------
def policy_compliance_assessment_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 3 – Policy Compliance Assessment:
    Compares the visual findings from Node 1 directly with the retrieved
    policy clauses from Node 2 to explain why the condition violates standards.
    """
    t0 = time.perf_counter()
    violations = state.get("identified_violations", [])
    policies = state.get("retrieved_policies", [])

    evaluations: List[Dict[str, Any]] = []

    if violations:
        for v in violations:
            cat = v.get("category", "")
            clean_name = cat.replace("no_", "").replace("_", " ").title()

            # Find matching policy
            matched_policy = None
            for p in policies:
                rule_text_lower = p.get("rule_text", "").lower()
                if (
                    cat.lower() in rule_text_lower
                    or clean_name.lower() in rule_text_lower
                    or "ppe" in rule_text_lower
                    or "protective" in rule_text_lower
                ):
                    matched_policy = p
                    break

            if not matched_policy and policies:
                matched_policy = policies[0]

            if matched_policy:
                req_text = matched_policy.get("rule_text", "Mandatory protective gear required.")
                doc_name = matched_policy.get("document_name", "Safety Manual")
                page_no = matched_policy.get("page_number", 1)
                explanation = (
                    f"Visual detection confirmed absence of required {clean_name}. "
                    f"Governing standard '{doc_name}' explicitly mandates: \"{req_text[:120]}...\". "
                    f"Observed condition violates documented compliance standards."
                )
            else:
                req_text = f"General Duty Clause: Appropriate {clean_name} must be worn in active industrial zones."
                doc_name = "General Workplace Safety Guidelines"
                page_no = 1
                explanation = f"Detected absence of {clean_name} contravenes statutory duty of care standards."

            evaluations.append({
                "violation_category": cat,
                "detected_condition": f"Worker observed without {clean_name}",
                "policy_requirement": req_text,
                "source_document": doc_name,
                "page_number": page_no,
                "compliance_status": "NON_COMPLIANT",
                "explanation": explanation,
            })
    else:
        # Compliant scenario
        policy_item = policies[0] if policies else {
            "rule_text": "All personnel shall wear designated PPE in operations areas.",
            "document_name": "Standard Operating Procedures",
            "page_number": 1,
        }
        evaluations.append({
            "violation_category": "general_ppe",
            "detected_condition": "All detected personnel wear required protective equipment.",
            "policy_requirement": policy_item.get("rule_text", ""),
            "source_document": policy_item.get("document_name", "Safety Manual"),
            "page_number": policy_item.get("page_number", 1),
            "compliance_status": "COMPLIANT",
            "explanation": "Observed worker PPE matches or exceeds mandatory standard operating guidelines.",
        })

    duration = round((time.perf_counter() - t0) * 1000, 2)

    input_snapshot = {
        "violations_to_evaluate": len(violations),
        "available_policies_count": len(policies),
    }

    output_snapshot = {
        "evaluations_count": len(evaluations),
        "non_compliant_count": sum(1 for e in evaluations if e["compliance_status"] == "NON_COMPLIANT"),
        "compliant_count": sum(1 for e in evaluations if e["compliance_status"] == "COMPLIANT"),
    }

    node_record = {
        "node_id": "node_3_policy_compliance_assessment",
        "name": "Node 3 – Policy Compliance Assessment",
        "status": "completed",
        "processing_description": "Cross-referenced visual infractions with retrieved regulatory clauses to generate legally grounded compliance assessments.",
        "input_data": input_snapshot,
        "output_data": output_snapshot,
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "compliance_evaluations": evaluations,
    }


# -------------------------------------------------------------------
# LANGGRAPH NODE 4: RISK ASSESSMENT
# -------------------------------------------------------------------
def risk_assessment_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 4 – Risk Assessment:
    Calculates multi-dimensional risk level (Low, Medium, High, Critical)
    and risk score dynamically based strictly on what was detected.
    """
    t0 = time.perf_counter()
    violations = state.get("identified_violations", [])
    desc = state.get("incident_description", "").strip()

    hazard_items: List[Dict[str, Any]] = []

    if violations:
        critical_count = 0
        high_count = 0
        medium_count = 0

        for v in violations:
            cat = v.get("category", "")
            clean = cat.replace("no_", "").replace("_", " ").title()

            if "helmet" in cat:
                hazard_items.append({
                    "hazard_name": "Overhead Struck-By Hazard",
                    "severity": "HIGH",
                    "potential_consequence": "Traumatic brain injury or skull fracture from dropped tooling or overhead suspended loads",
                    "risk_contribution": "Critical point of vulnerability: Head protection missing in active industrial zone",
                })
                high_count += 1
            elif "vest" in cat:
                hazard_items.append({
                    "hazard_name": "Low-Visibility Pedestrian Struck-By Hazard",
                    "severity": "HIGH",
                    "potential_consequence": "Pedestrian worker crushing or collision injuries from mobile forklifts and transport vehicles",
                    "risk_contribution": "Significant visual obscuration in shared pedestrian-vehicle transit paths",
                })
                high_count += 1
            elif "harness" in cat or "fall" in cat:
                hazard_items.append({
                    "hazard_name": "Imminent Fall Hazard From Elevation",
                    "severity": "CRITICAL",
                    "potential_consequence": "Catastrophic fall from height causing fatal impact injuries",
                    "risk_contribution": "Total absence of secondary fall arrest anchor or lanyard tie-off",
                })
                critical_count += 1
            elif "goggles" in cat or "eye" in cat:
                hazard_items.append({
                    "hazard_name": "Eye Projection & Splash Hazard",
                    "severity": "MEDIUM",
                    "potential_consequence": "Corneal abrasions, chemical eye burns, or permanent visual impairment",
                    "risk_contribution": "Direct exposure to airborne metal fines, sparks, or chemical mist",
                })
                medium_count += 1
            else:
                hazard_items.append({
                    "hazard_name": f"{clean} Protection Non-Compliance",
                    "severity": "MEDIUM",
                    "potential_consequence": f"Occupational injury attributable to missing {clean}",
                    "risk_contribution": f"Non-conformance with facility {clean} standard operating procedure",
                })
                medium_count += 1

        # Calculate dynamic risk score and level
        base_score = 30 + (critical_count * 30) + (high_count * 20) + (medium_count * 10)
        risk_score = min(95, max(15, base_score))

        if critical_count > 0 or risk_score >= 80 or len(violations) >= 3:
            risk_level = "CRITICAL"
            explanation = f"Critical risk designation: {len(violations)} non-compliant safety condition(s) detected with direct life-safety implications."
        elif high_count > 0 or risk_score >= 60:
            risk_level = "HIGH"
            explanation = f"High risk designation: Significant safety infractions detected ({', '.join(v['title'] for v in violations)}) in active work environment."
        else:
            risk_level = "MEDIUM"
            explanation = f"Medium risk designation: Non-compliant PPE condition detected requiring immediate corrective issuance."
    else:
        risk_level = "LOW"
        risk_score = 15
        explanation = "Low risk designation: All observed personnel are fully compliant with mandatory safety wear; continuous routine monitoring advised."
        hazard_items.append({
            "hazard_name": "Routine Operational Exposure",
            "severity": "LOW",
            "potential_consequence": "Minor workplace incidents mitigated by compliant personal protective gear",
            "risk_contribution": "Residual baseline risk under compliant standard operating procedures",
        })

    duration = round((time.perf_counter() - t0) * 1000, 2)

    input_snapshot = {
        "violations_detected_count": len(violations),
        "incident_context_provided": bool(desc),
    }
    output_snapshot = {
        "risk_level": risk_level,
        "risk_score": risk_score,
        "hazard_items_count": len(hazard_items),
    }

    node_record = {
        "node_id": "node_4_risk_assessment",
        "name": "Node 4 – Risk Assessment",
        "status": "completed",
        "processing_description": f"Computed multi-dimensional risk score ({risk_score}/100) designating '{risk_level}' severity based on observed visual evidence.",
        "input_data": input_snapshot,
        "output_data": output_snapshot,
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "risk_level": risk_level,
        "risk_score": risk_score,
        "risk_explanation": explanation,
        "hazard_breakdown": hazard_items,
    }


# -------------------------------------------------------------------
# LANGGRAPH NODE 5: PRECAUTIONS AND CORRECTIVE ACTIONS
# -------------------------------------------------------------------
def precautions_and_corrective_actions_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 5 – Precautions and Corrective Actions:
    Synthesizes practical immediate containment actions and preventive
    long-term measures tailored to the detected violations and risk level.
    """
    t0 = time.perf_counter()
    violations = state.get("identified_violations", [])
    risk_level = state.get("risk_level", "MEDIUM")

    actions: List[Dict[str, Any]] = []
    immediate: List[str] = []
    preventive: List[str] = []
    action_counter = 1

    if violations:
        for v in violations:
            cat = v.get("category", "")
            clean = cat.replace("no_", "").replace("_", " ").title()

            # Immediate action
            act_text_imm = f"Halt affected work task immediately. Provide certified {clean} (ANSI/OSHA compliant) to worker and inspect fit before work resumes."
            immediate.append(act_text_imm)
            actions.append({
                "action_id": f"ACT-{action_counter:02d}",
                "violation_category": cat,
                "title": f"Immediate Pause & Issue {clean}",
                "action_text": act_text_imm,
                "priority": "IMMEDIATE" if risk_level in ["CRITICAL", "HIGH"] else "HIGH",
                "control_type": "PPE_ENFORCEMENT",
            })
            action_counter += 1

            # Preventive measure
            act_text_prev = f"Conduct targeted pre-shift briefing detailing statutory requirements for {clean}. Document worker acknowledgment in safety register."
            preventive.append(act_text_prev)
            actions.append({
                "action_id": f"ACT-{action_counter:02d}",
                "violation_category": cat,
                "title": f"Toolbox Talk & Daily Inspection on {clean}",
                "action_text": act_text_prev,
                "priority": "HIGH" if risk_level == "CRITICAL" else "MEDIUM",
                "control_type": "ADMINISTRATIVE_CONTROL",
            })
            action_counter += 1

        # Site supervisor verification
        sup_action = "Designated safety supervisor must complete physical walkthrough and sign off compliance before normal shift operations proceed."
        immediate.append(sup_action)
        actions.append({
            "action_id": f"ACT-{action_counter:02d}",
            "violation_category": "supervisory",
            "title": "Safety Supervisor Area Re-Inspection",
            "action_text": sup_action,
            "priority": "IMMEDIATE" if risk_level == "CRITICAL" else "HIGH",
            "control_type": "ADMINISTRATIVE_CONTROL",
        })
    else:
        act1 = "Sustain automated camera surveillance and periodic supervisory walkthroughs to ensure ongoing adherence to site PPE standards."
        act2 = "Acknowledge shift crew compliance during safety meeting to foster positive safety culture across the worksite."
        preventive.extend([act1, act2])
        actions.append({
            "action_id": "ACT-01",
            "violation_category": "routine_monitoring",
            "title": "Maintain Continuous Visual PPE Auditing",
            "action_text": act1,
            "priority": "LOW",
            "control_type": "ADMINISTRATIVE_CONTROL",
        })
        actions.append({
            "action_id": "ACT-02",
            "violation_category": "recognition",
            "title": "Worker Safety Compliance Recognition",
            "action_text": act2,
            "priority": "LOW",
            "control_type": "ADMINISTRATIVE_CONTROL",
        })

    duration = round((time.perf_counter() - t0) * 1000, 2)

    input_snapshot = {
        "violations_addressed": len(violations),
        "risk_level_governing": risk_level,
    }
    output_snapshot = {
        "actions_generated_count": len(actions),
        "immediate_actions_count": len(immediate),
        "preventive_measures_count": len(preventive),
    }

    node_record = {
        "node_id": "node_5_precautions_and_corrective_actions",
        "name": "Node 5 – Precautions & Corrective Actions",
        "status": "completed",
        "processing_description": f"Formulated {len(actions)} prioritized corrective actions separated into immediate containment and preventive measures.",
        "input_data": input_snapshot,
        "output_data": output_snapshot,
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "immediate_actions": immediate,
        "preventive_measures": preventive,
        "corrective_actions": actions,
    }


# -------------------------------------------------------------------
# LANGGRAPH NODE 6: FINAL INVESTIGATION REPORT
# -------------------------------------------------------------------
def final_investigation_report_node(state: InvestigationState) -> Dict[str, Any]:
    """
    Node 6 – Final Safety Report:
    Combines the image findings, policy evidence, compliance assessment,
    risk level, and corrective actions into a structured final investigation result.
    """
    t0 = time.perf_counter()

    inv_id = state.get("investigation_id", "")
    fname = state.get("original_filename", "inspection_image.jpg")
    workers_cnt = state.get("detected_workers_count", 0)
    violations = state.get("identified_violations", [])
    evaluations = state.get("compliance_evaluations", [])
    risk_level = state.get("risk_level", "MEDIUM")
    risk_score = state.get("risk_score", 50)
    actions = state.get("corrective_actions", [])
    comp_score = state.get("compliance_score", 0.0)

    incident_summary = (
        f"Investigation {inv_id}: Automated safety evaluation of worksite visual evidence '{fname}'. "
        f"Detected {workers_cnt} worker(s) in active operational area with {len(violations)} non-compliant safety condition(s)."
    )

    visual_summary = (
        f"Computer vision model completed inspection: identified {len(state.get('visual_findings', []))} distinct visual objects "
        f"with an overall compliance score of {comp_score}%. "
        + (f"Infractions found: {', '.join(v['title'] for v in violations)}." if violations else "No PPE infractions detected.")
    )

    policy_findings = (
        f"Cross-referenced findings against regulatory policies. Evaluated {len(evaluations)} standard clauses. "
        + (f"Confirmed {len(violations)} documented policy non-compliance points." if violations else "Confirmed full adherence to governing standards.")
    )

    risk_summary = f"Risk Designated: [{risk_level}] ({risk_score}/100). {state.get('risk_explanation', '')}"

    corrective_summary = (
        f"Formulated {len(actions)} prioritized corrective actions. "
        f"{sum(1 for a in actions if a['priority'] == 'IMMEDIATE')} immediate stop-work/containment measures required."
    )

    conclusion = (
        f"Investigation {inv_id} concluded with [{risk_level}] Risk status. "
        + ("Immediate remedial intervention is mandatory before affected operations resume." if violations else "Workplace conditions meet required standards; routine monitoring continues.")
    )

    final_dossier = {
        "incident_summary": incident_summary,
        "visual_detection_summary": visual_summary,
        "policy_compliance_findings": policy_findings,
        "risk_assessment_summary": risk_summary,
        "corrective_actions_summary": corrective_summary,
        "final_safety_conclusion": conclusion,
    }

    duration = round((time.perf_counter() - t0) * 1000, 2)

    input_snapshot = {
        "investigation_id": inv_id,
        "total_nodes_completed_so_far": 5,
    }
    output_snapshot = {
        "dossier_compiled": True,
        "risk_status": risk_level,
    }

    node_record = {
        "node_id": "node_6_final_investigation_report",
        "name": "Node 6 – Final Safety Report",
        "status": "completed",
        "processing_description": "Synthesized visual evidence, statutory policy citations, risk computations, and corrective actions into official safety dossier.",
        "input_data": input_snapshot,
        "output_data": output_snapshot,
        "execution_time_ms": duration,
    }

    timeline = list(state.get("timeline", []))
    timeline.append(node_record)

    return {
        "timeline": timeline,
        "final_dossier": final_dossier,
    }


# -------------------------------------------------------------------
# COMPILE 6-NODE LANGGRAPH STATEGRAPH
# -------------------------------------------------------------------
def build_investigation_graph():
    builder = StateGraph(InvestigationState)

    builder.add_node("visual_evidence_analysis", visual_evidence_analysis_node)
    builder.add_node("policy_retrieval", policy_retrieval_node)
    builder.add_node("policy_compliance_assessment", policy_compliance_assessment_node)
    builder.add_node("risk_assessment", risk_assessment_node)
    builder.add_node("precautions_and_corrective_actions", precautions_and_corrective_actions_node)
    builder.add_node("final_investigation_report", final_investigation_report_node)

    builder.add_edge(START, "visual_evidence_analysis")
    builder.add_edge("visual_evidence_analysis", "policy_retrieval")
    builder.add_edge("policy_retrieval", "policy_compliance_assessment")
    builder.add_edge("policy_compliance_assessment", "risk_assessment")
    builder.add_edge("risk_assessment", "precautions_and_corrective_actions")
    builder.add_edge("precautions_and_corrective_actions", "final_investigation_report")
    builder.add_edge("final_investigation_report", END)

    return builder.compile()


INVESTIGATION_GRAPH = build_investigation_graph()


# -------------------------------------------------------------------
# MAIN INVESTIGATION SERVICE
# -------------------------------------------------------------------
class InvestigationService:
    @classmethod
    def execute_complete_investigation(
        cls,
        db: Session,
        organization_id: str,
        user_id: str,
        image_bytes: bytes,
        original_filename: str,
        incident_description: Optional[str] = None,
        repository_id: Optional[str] = None,
        confidence_threshold: float = 0.25,
    ) -> InvestigationDetailResponse:
        """
        Executes the COMPLETE 6-node LangGraph investigation:
        IMAGE UPLOAD → VISUAL DETECTION → RAG POLICY RETRIEVAL → COMPLIANCE ASSESSMENT
        → RISK ASSESSMENT → PRECAUTIONS & CORRECTIVE ACTIONS → FINAL SAFETY DOSSIER.
        """
        investigation_id = f"INV-{uuid.uuid4().hex[:8].upper()}"

        # Setup storage
        media_dir = Path(settings.MEDIA_DIR) / "investigations"
        media_dir.mkdir(parents=True, exist_ok=True)

        clean_filename = Path(original_filename).name or "evidence.jpg"
        file_id = uuid.uuid4().hex[:10]

        original_image_path = media_dir / f"orig_{file_id}_{clean_filename}"
        with open(original_image_path, "wb") as f:
            f.write(image_bytes)

        original_image_url = f"/media/investigations/{original_image_path.name}"
        annotated_image_filename = f"annotated_{file_id}_{clean_filename}"
        annotated_image_path = media_dir / annotated_image_filename
        annotated_image_url = f"/media/investigations/{annotated_image_filename}"

        # Initialize shared LangGraph Investigation State
        initial_state: InvestigationState = {
            "investigation_id": investigation_id,
            "original_filename": clean_filename,
            "incident_description": (incident_description or "").strip(),
            "db": db,
            "organization_id": organization_id,
            "repository_id": repository_id,
            "confidence_threshold": confidence_threshold,
            "original_image_path": str(original_image_path),
            "annotated_image_path": str(annotated_image_path),
            "original_image_url": original_image_url,
            "annotated_image_url": annotated_image_url,
            "timeline": [],
        }

        # Execute 6-Node LangGraph Orchestration
        logger.info(f"Triggering LangGraph 6-node orchestration for {investigation_id}...")
        final_state = INVESTIGATION_GRAPH.invoke(initial_state)
        logger.info(f"LangGraph execution completed for {investigation_id}.")

        # Extract graph state outputs
        all_visual_items = final_state.get("visual_findings", [])
        compliant_items = final_state.get("compliant_detections", [])
        violations_list = final_state.get("identified_violations", [])
        retrieved_policies = final_state.get("retrieved_policies", [])
        evaluations = final_state.get("compliance_evaluations", [])
        risk_level = final_state.get("risk_level", "MEDIUM")
        risk_score = final_state.get("risk_score", 50)
        risk_explanation = final_state.get("risk_explanation", "")
        hazard_items = final_state.get("hazard_breakdown", [])
        corrective_actions = final_state.get("corrective_actions", [])
        final_dossier = final_state.get("final_dossier", {})
        timeline_records = final_state.get("timeline", [])
        workers_count = final_state.get("detected_workers_count", 1)
        compliance_score = final_state.get("compliance_score", 100.0)
        final_annotated_url = final_state.get("annotated_image_url", annotated_image_url)

        full_data_payload = {
            "investigation_id": investigation_id,
            "original_filename": clean_filename,
            "incident_description": incident_description,
            "original_image_url": original_image_url,
            "annotated_image_url": final_annotated_url,
            "risk_level": risk_level,
            "risk_score": risk_score,
            "compliance_score": compliance_score,
            "detected_workers_count": workers_count,
            "violations_count": len(violations_list),
            "visual_findings": all_visual_items,
            "compliant_detections": compliant_items,
            "identified_violations": violations_list,
            "retrieved_policies": retrieved_policies,
            "compliance_evaluations": evaluations,
            "risk_explanation": risk_explanation,
            "hazard_breakdown": hazard_items,
            "corrective_actions": corrective_actions,
            "final_dossier": final_dossier,
            "execution_timeline": timeline_records,
        }

        # Persist to database
        db_inv = Investigation(
            id=investigation_id,
            organization_id=organization_id,
            submitted_by=user_id,
            repository_id=repository_id,
            original_filename=clean_filename,
            original_image_path=str(original_image_path),
            annotated_image_path=str(annotated_image_path),
            original_image_url=original_image_url,
            annotated_image_url=final_annotated_url,
            incident_description=incident_description,
            status="completed",
            risk_level=risk_level,
            risk_score=risk_score,
            compliance_score=compliance_score,
            detected_workers_count=workers_count,
            violations_count=len(violations_list),
            data=full_data_payload,
        )

        db.add(db_inv)
        db.commit()
        db.refresh(db_inv)

        return cls._build_response_from_model(db_inv)

    @classmethod
    def get_investigation(cls, db: Session, investigation_id: str, organization_id: str) -> InvestigationDetailResponse:
        inv = db.query(Investigation).filter(
            Investigation.id == investigation_id,
            Investigation.organization_id == organization_id,
        ).first()

        if not inv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Investigation record not found")

        return cls._build_response_from_model(inv)

    @classmethod
    def list_investigations(cls, db: Session, organization_id: str, limit: int = 15) -> List[Dict[str, Any]]:
        invs = db.query(Investigation).filter(
            Investigation.organization_id == organization_id
        ).order_by(Investigation.created_at.desc()).limit(limit).all()

        return [
            {
                "id": i.id,
                "original_filename": i.original_filename,
                "created_at": i.created_at.isoformat(),
                "risk_level": i.risk_level,
                "violations_count": i.violations_count,
                "compliance_score": i.compliance_score,
                "annotated_image_url": i.annotated_image_url,
            }
            for i in invs
        ]

    @classmethod
    def generate_investigation_pdf(cls, db: Session, investigation_id: str, organization_id: str) -> StreamingResponse:
        inv = db.query(Investigation).filter(
            Investigation.id == investigation_id,
            Investigation.organization_id == organization_id,
        ).first()

        if not inv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Investigation record not found")

        try:
            from reportlab.lib.pagesizes import letter
            from reportlab.lib import colors
            from reportlab.platypus import (
                SimpleDocTemplate,
                Paragraph,
                Spacer,
                Table,
                TableStyle,
                Image as RLImage,
            )
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        except ImportError:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="ReportLab is not available"
            )

        data = inv.data or {}
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=36,
            leftMargin=36,
            topMargin=36,
            bottomMargin=36,
        )

        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "ReportTitle",
            parent=styles["Title"],
            fontSize=20,
            leading=24,
            textColor=colors.HexColor("#0F172A"),
            alignment=0,
        )
        h2_style = ParagraphStyle(
            "H2",
            parent=styles["Heading2"],
            fontSize=13,
            leading=17,
            textColor=colors.HexColor("#1E3A8A"),
            spaceBefore=12,
            spaceAfter=6,
        )
        normal_style = ParagraphStyle(
            "ReportNormal",
            parent=styles["Normal"],
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor("#334155"),
        )
        bold_style = ParagraphStyle(
            "ReportBold",
            parent=normal_style,
            fontName="Helvetica-Bold",
            textColor=colors.HexColor("#0F172A"),
        )

        story = []

        # Header Title
        story.append(Paragraph("AI Workplace Safety Investigation Dossier", title_style))
        story.append(Paragraph(f"Official Investigation ID: <b>{inv.id}</b> | Concluded: {inv.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}", normal_style))
        story.append(Spacer(1, 10))

        # Risk Banner
        risk_color_hex = "#16A34A" if inv.risk_level == "LOW" else "#D97706" if inv.risk_level == "MEDIUM" else "#DC2626"
        banner_data = [
            [
                Paragraph(f"<b>Overall Risk:</b> {inv.risk_level} ({inv.risk_score}/100)", bold_style),
                Paragraph(f"<b>Compliance Score:</b> {inv.compliance_score}%", bold_style),
                Paragraph(f"<b>Infractions:</b> {inv.violations_count}", bold_style),
                Paragraph(f"<b>Workers Detected:</b> {inv.detected_workers_count}", bold_style),
            ]
        ]
        t_banner = Table(banner_data, colWidths=[135, 135, 135, 135])
        t_banner.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
            ("BOX", (0, 0), (-1, -1), 1, colors.HexColor(risk_color_hex)),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(t_banner)
        story.append(Spacer(1, 12))

        # Incident Description
        if inv.incident_description:
            story.append(Paragraph("Incident Context", h2_style))
            story.append(Paragraph(inv.incident_description, normal_style))
            story.append(Spacer(1, 8))

        # Annotated Image
        if inv.annotated_image_url:
            media_path = Path(settings.MEDIA_DIR) / "investigations" / Path(inv.annotated_image_url).name
            if media_path.exists():
                story.append(Paragraph("Annotated Visual Evidence", h2_style))
                try:
                    img = RLImage(str(media_path), width=480, height=270)
                    story.append(img)
                    story.append(Spacer(1, 10))
                except Exception as img_err:
                    logger.warning(f"Could not insert image into PDF: {img_err}")

        # Section 2: Detected Violations Table
        story.append(Paragraph("Detected Safety Infractions", h2_style))
        violations = data.get("identified_violations", [])
        if violations:
            v_data = [["#", "Violation Title", "Severity", "Action Required"]]
            for idx, v in enumerate(violations, start=1):
                v_data.append([
                    str(idx),
                    Paragraph(v.get("title", "Safety Infraction"), normal_style),
                    Paragraph(v.get("severity", "HIGH"), bold_style),
                    Paragraph(v.get("action", "Issue PPE"), normal_style),
                ])
            t_viol = Table(v_data, colWidths=[25, 190, 75, 250])
            t_viol.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ]))
            story.append(t_viol)
        else:
            story.append(Paragraph("No safety infractions detected. All personnel appear compliant with required PPE standards.", normal_style))
        story.append(Spacer(1, 12))

        # Section 3: Governing Policy References
        story.append(Paragraph("Governing Safety Policies & Standard Operating Clauses", h2_style))
        policies = data.get("retrieved_policies", [])
        if policies:
            p_data = [["Document", "Page", "Regulatory Policy Clause"]]
            for p in policies[:4]:
                p_data.append([
                    Paragraph(p.get("document_name", "Safety Manual"), bold_style),
                    str(p.get("page_number", 1)),
                    Paragraph(p.get("rule_text", "")[:280] + ("..." if len(p.get("rule_text", "")) > 280 else ""), normal_style),
                ])
            t_pol = Table(p_data, colWidths=[150, 40, 350])
            t_pol.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ]))
            story.append(t_pol)
        else:
            story.append(Paragraph("No relevant policy clauses retrieved.", normal_style))
        story.append(Spacer(1, 12))

        # Section 4: Prioritized Corrective Actions
        story.append(Paragraph("Prioritized Corrective Actions & Controls", h2_style))
        actions = data.get("corrective_actions", [])
        if actions:
            act_data = [["ID", "Priority", "Title", "Corrective Action Details"]]
            for a in actions:
                act_data.append([
                    a.get("action_id", "ACT"),
                    Paragraph(a.get("priority", "HIGH"), bold_style),
                    Paragraph(a.get("title", ""), bold_style),
                    Paragraph(a.get("action_text", ""), normal_style),
                ])
            t_act = Table(act_data, colWidths=[45, 75, 140, 280])
            t_act.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0284C7")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ]))
            story.append(t_act)
        story.append(Spacer(1, 12))

        # Section 5: Executive Conclusion
        dossier = data.get("final_dossier", {})
        conclusion = dossier.get("final_safety_conclusion")
        if conclusion:
            story.append(Paragraph("Executive Safety Conclusion", h2_style))
            story.append(Paragraph(conclusion, normal_style))

        doc.build(story)
        buffer.seek(0)

        filename = f"{inv.id}_Safety_Investigation_Dossier.pdf"
        return StreamingResponse(
            buffer,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )

    @classmethod
    def _build_response_from_model(cls, inv: Investigation) -> InvestigationDetailResponse:
        data = inv.data or {}
        raw_violations = data.get("identified_violations", [])
        clean_violations = []
        for v in raw_violations:
            viol_id = v.get("violation_id") or v.get("id") or f"VIOL-{uuid.uuid4().hex[:6].upper()}"
            evid_str = v.get("visual_evidence") or v.get("evidence") or "Visual detection"
            act_str = v.get("recommended_action") or v.get("action") or "Remediate hazard."
            clean_violations.append({
                "violation_id": viol_id,
                "id": viol_id,
                "category": v.get("category", "safety_violation"),
                "severity": v.get("severity", "HIGH"),
                "title": v.get("title", "Safety Infraction"),
                "description": v.get("description", "Safety requirement infraction detected."),
                "visual_evidence": evid_str,
                "evidence": evid_str,
                "recommended_action": act_str,
                "action": act_str,
                "mapped_rule_citation": v.get("mapped_rule_citation"),
            })

        return InvestigationDetailResponse(
            investigation_id=inv.id,
            original_filename=inv.original_filename,
            original_image_url=inv.original_image_url,
            annotated_image_url=inv.annotated_image_url,
            incident_description=inv.incident_description,
            status=inv.status,
            risk_level=inv.risk_level,
            risk_score=inv.risk_score,
            compliance_score=inv.compliance_score,
            detected_workers_count=inv.detected_workers_count,
            violations_count=inv.violations_count,
            visual_findings=data.get("visual_findings", []),
            compliant_detections=data.get("compliant_detections", []),
            identified_violations=clean_violations,
            retrieved_policies=data.get("retrieved_policies", []),
            compliance_evaluations=data.get("compliance_evaluations", []),
            risk_explanation=data.get("risk_explanation", ""),
            hazard_breakdown=data.get("hazard_breakdown", []),
            corrective_actions=data.get("corrective_actions", []),
            final_dossier=data.get("final_dossier", {
                "incident_summary": "",
                "visual_detection_summary": "",
                "policy_compliance_findings": "",
                "risk_assessment_summary": "",
                "corrective_actions_summary": "",
                "final_safety_conclusion": "",
            }),
            execution_timeline=data.get("execution_timeline", []),
            created_at=inv.created_at,
        )
