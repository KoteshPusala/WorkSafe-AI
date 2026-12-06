import os
import time
import uuid
import logging
from typing import TypedDict, List, Dict, Any, Optional
from sqlalchemy.orm import Session
from pathlib import Path

from langgraph.graph import StateGraph, START, END

from app.core.config import settings
from app.services.document_service import DocumentService
from app.services.multimodal_service import MultimodalService
from app.models.analysis import Analysis
from app.schemas.milestone3_schemas import (
    AgenticWorkflowResponse,
    WorkflowStage,
    PolicyRuleCitation,
    FinalSafetyReport,
)

logger = logging.getLogger("safevision.agentic_workflow")


class WorkflowState(TypedDict, total=False):
    # Inputs
    input_text: str
    organization_id: str
    repository_id: Optional[str]
    analysis_id: Optional[str]
    image_bytes: Optional[bytes]
    image_filename: Optional[str]
    db_session: Any

    # Stage tracking list
    stages: List[Dict[str, Any]]

    # Stage 1: Incident Analysis
    safety_issue_type: str
    extracted_hazards: List[str]
    keywords: List[str]

    # Stage 2: Visual Evidence Integration
    has_image: bool
    visual_evidence_available: bool
    visual_findings: List[Dict[str, Any]]
    visual_violations: List[str]
    detected_workers_count: int
    annotated_image_url: Optional[str]

    # Stage 3: RAG Policy Retrieval
    retrieved_policies: List[Dict[str, Any]]

    # Stage 4: Risk Assessment
    risk_level: str
    risk_score: int
    risk_explanation: str

    # Stage 5: Corrective Action Generation
    immediate_actions: List[str]
    preventive_recommendations: List[str]

    # Stage 6: Final Safety Report
    final_report: Dict[str, Any]
    final_response_markdown: str


# -------------------------------------------------------------------
# STAGE 1: INCIDENT ANALYSIS
# -------------------------------------------------------------------
def incident_analysis_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 1 - Incident Analysis:
    Analyzes incident description, identifies safety issue type, extracts hazards & keywords.
    """
    t0 = time.perf_counter()
    text = state.get("input_text", "").lower()

    issue_type = "General Workplace Safety"
    hazards = []
    keywords = []

    if any(k in text for k in ["height", "fall", "scaffold", "ladder", "roof", "tie-off", "harness", "edge"]):
        issue_type = "Working at Heights & Fall Protection"
        hazards = [
            "Imminent fall hazard from elevated structure (>6 ft)",
            "Absence or improper tie-off of Personal Fall Arrest System (PFAS)",
            "Unprotected edges or missing scaffold toe-boards"
        ]
        keywords = ["fall protection", "scaffold safety", "harness tie-off", "working at heights"]

    elif any(k in text for k in ["weld", "grind", "hot work", "torch", "spark", "fire", "burn", "flame"]):
        issue_type = "Hot Work & Welding Fire Risk"
        hazards = [
            "Combustible materials exposed to open sparks / heat sources",
            "Severe ocular injury from intense UV/IR welding radiation",
            "Toxic fume and gas accumulation without proper extraction"
        ]
        keywords = ["welding safety", "hot work permit", "fire prevention", "face shield"]

    elif any(k in text for k in ["helmet", "hardhat", "vest", "glove", "boot", "mask", "goggle", "ppe", "protective"]):
        issue_type = "PPE Compliance Violation"
        hazards = [
            "Worker head trauma risk due to missing ANSI Z89.1 hardhat",
            "Low-light struck-by hazard from absence of high-visibility apparel",
            "Chemical or abrasive hand/foot laceration hazards"
        ]
        keywords = ["mandatory ppe", "hardhat protection", "high-visibility vest", "safety footwear"]

    elif any(k in text for k in ["confined space", "tank", "vessel", "oxygen", "gas", "suffocation", "toxic"]):
        issue_type = "Confined Space Entry Hazard"
        hazards = [
            "Oxygen deficiency (<19.5% O2) or toxic gas accumulation",
            "Restricted entry/egress preventing rapid self-rescue",
            "Absence of certified standby rescue attendant"
        ]
        keywords = ["confined space protocol", "atmospheric testing", "standby attendant", "ventilation"]

    elif any(k in text for k in ["chemical", "spill", "acid", "solvent", "fume", "flammable", "leak"]):
        issue_type = "Chemical Handling & Hazardous Materials"
        hazards = [
            "Corrosive chemical exposure or vapor cloud ignition",
            "Incompatible substance reaction in unapproved storage",
            "Missing eye-wash station or SDS accessibility"
        ]
        keywords = ["hazardous chemicals", "flammable storage", "chemical spill response", "ghs labeling"]

    elif any(k in text for k in ["forklift", "vehicle", "crane", "rigging", "machinery", "struck", "guard"]):
        issue_type = "Machinery & Heavy Equipment Hazard"
        hazards = [
            "Pedestrian worker struck-by moving industrial mobile plant",
            "Rigging gear mechanical failure during overhead lifting",
            "Missing pinch-point machinery guards or emergency stop"
        ]
        keywords = ["forklift safety", "crane inspection", "machinery guarding", "pre-shift check"]

    else:
        issue_type = "Workplace Safety Inspection & Protocol Non-Compliance"
        hazards = [
            "Procedural deviation from standard operating guidelines",
            "Unassessed workplace hazard requiring supervisory walkthrough"
        ]
        keywords = ["standard operating procedure", "safety inspection", "workplace precautions"]

    duration = round((time.perf_counter() - t0) * 1000, 2)

    stage_output = {
        "safety_issue_type": issue_type,
        "extracted_hazards": hazards,
        "keywords": keywords,
        "incident_character_count": len(state.get("input_text", "")),
    }

    stage_record = {
        "stage_id": "stage_1_incident_analysis",
        "name": "Stage 1 – Incident Analysis",
        "status": "completed",
        "operation_performed": "Analyzed textual incident report to identify safety issue type and extract hazard keywords.",
        "description": f"Identified issue as '{issue_type}' with {len(hazards)} primary hazard factors.",
        "execution_time_ms": duration,
        "stage_output": stage_output,
    }

    updated_stages = list(state.get("stages", []))
    updated_stages.append(stage_record)

    return {
        "stages": updated_stages,
        "safety_issue_type": issue_type,
        "extracted_hazards": hazards,
        "keywords": keywords,
    }


# -------------------------------------------------------------------
# STAGE 2: VISUAL EVIDENCE INTEGRATION (CONDITIONAL EXECUTION)
# -------------------------------------------------------------------
def visual_evidence_integration_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 2 – Visual Evidence Integration:
    Conditionally integrates computer vision detections if an image or analysis is provided.
    Skips execution if no visual material was supplied.
    """
    t0 = time.perf_counter()
    db: Session = state.get("db_session")
    org_id = state.get("organization_id", "")
    analysis_id = state.get("analysis_id")
    image_bytes = state.get("image_bytes")

    has_visual = bool(analysis_id or image_bytes)

    if not has_visual:
        duration = round((time.perf_counter() - t0) * 1000, 2)
        stage_output = {
            "visual_evidence_available": False,
            "status": "skipped",
            "reason": "No workplace image or existing inspection ID was supplied; continuing with text-based analysis.",
        }
        stage_record = {
            "stage_id": "stage_2_visual_evidence",
            "name": "Stage 2 – Visual Evidence Integration",
            "status": "skipped",
            "operation_performed": "Visual evidence stage conditionally bypassed (no workplace image provided).",
            "description": "Skipped: Workflow proceeded directly to policy retrieval without image detections.",
            "execution_time_ms": duration,
            "stage_output": stage_output,
        }
        updated_stages = list(state.get("stages", []))
        updated_stages.append(stage_record)
        return {
            "stages": updated_stages,
            "has_image": False,
            "visual_evidence_available": False,
            "visual_findings": [],
            "visual_violations": [],
            "detected_workers_count": 0,
            "annotated_image_url": None,
        }

    # Execute / reuse visual intelligence
    try:
        audit_res = MultimodalService.audit_image_with_policies(
            db=db,
            organization_id=org_id,
            image_bytes=image_bytes,
            original_filename=state.get("image_filename", "incident_evidence.jpg"),
            analysis_id=analysis_id,
            repository_id=state.get("repository_id"),
        )
        duration = round((time.perf_counter() - t0) * 1000, 2)

        violations_titles = [v.title for v in audit_res.identified_violations]
        stage_output = {
            "visual_evidence_available": True,
            "detected_workers_count": audit_res.detected_workers_count,
            "violations_detected": violations_titles,
            "compliance_score": audit_res.compliance_score,
            "annotated_image_url": audit_res.image_url,
            "findings_count": len(audit_res.visual_findings),
        }

        stage_record = {
            "stage_id": "stage_2_visual_evidence",
            "name": "Stage 2 – Visual Evidence Integration",
            "status": "completed",
            "operation_performed": "Integrated computer vision detections and PPE compliance evidence from worksite imagery.",
            "description": f"Processed visual evidence: {audit_res.detected_workers_count} worker(s) and {len(violations_titles)} violation(s) found.",
            "execution_time_ms": duration,
            "stage_output": stage_output,
        }
        updated_stages = list(state.get("stages", []))
        updated_stages.append(stage_record)

        return {
            "stages": updated_stages,
            "has_image": True,
            "visual_evidence_available": True,
            "visual_findings": [f.model_dump() for f in audit_res.visual_findings],
            "visual_violations": violations_titles,
            "detected_workers_count": audit_res.detected_workers_count,
            "annotated_image_url": audit_res.image_url,
        }

    except Exception as e:
        logger.error(f"Visual evidence processing warning: {e}")
        duration = round((time.perf_counter() - t0) * 1000, 2)
        stage_record = {
            "stage_id": "stage_2_visual_evidence",
            "name": "Stage 2 – Visual Evidence Integration",
            "status": "failed",
            "operation_performed": f"Visual evidence processing encountered an issue: {str(e)}",
            "description": "Failed to extract visual detections; falling back to textual workflow.",
            "execution_time_ms": duration,
            "stage_output": {"error": str(e)},
        }
        updated_stages = list(state.get("stages", []))
        updated_stages.append(stage_record)
        return {
            "stages": updated_stages,
            "has_image": False,
            "visual_evidence_available": False,
            "visual_findings": [],
            "visual_violations": [],
            "detected_workers_count": 0,
            "annotated_image_url": None,
        }


# -------------------------------------------------------------------
# STAGE 3: RAG POLICY RETRIEVAL
# -------------------------------------------------------------------
def rag_policy_retrieval_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 3 – RAG Policy Retrieval:
    Retrieves matching safety policies, SOPs, and OSHA rules from knowledge base.
    """
    t0 = time.perf_counter()
    db: Session = state.get("db_session")
    org_id = state.get("organization_id", "")
    repo_id = state.get("repository_id")
    keywords = state.get("keywords", ["workplace safety"])
    visual_violations = state.get("visual_violations", [])

    search_queries = list(keywords)
    for v in visual_violations:
        search_queries.append(v)

    retrieved = []
    seen = set()

    for q in search_queries[:3]:
        citations = DocumentService.search_knowledge_base(
            db=db,
            organization_id=org_id,
            query=q,
            repository_id=repo_id,
            limit=3,
            mode="hybrid",
        )
        for c in citations:
            if c.chunk_id not in seen:
                seen.add(c.chunk_id)
                retrieved.append({
                    "document_id": c.document_id,
                    "document_name": c.filename,
                    "repository_name": c.repository_name or "Safety Knowledge Base",
                    "page_number": c.page_number,
                    "rule_category": "Standard Operating Procedure",
                    "rule_text": c.excerpt,
                    "relevance_score": round(c.score, 3),
                })

    duration = round((time.perf_counter() - t0) * 1000, 2)

    stage_output = {
        "retrieved_policies_count": len(retrieved),
        "source_documents": list(set(p["document_name"] for p in retrieved)),
        "policies": retrieved[:3],
    }

    stage_record = {
        "stage_id": "stage_3_rag_retrieval",
        "name": "Stage 3 – RAG Policy Retrieval",
        "status": "completed",
        "operation_performed": "Retrieved matching regulatory safety policies and internal SOP standards from knowledge base via hybrid RAG.",
        "description": f"Retrieved {len(retrieved)} verified policy clauses from {len(stage_output['source_documents'])} document(s).",
        "execution_time_ms": duration,
        "stage_output": stage_output,
    }

    updated_stages = list(state.get("stages", []))
    updated_stages.append(stage_record)

    return {
        "stages": updated_stages,
        "retrieved_policies": retrieved,
    }


# -------------------------------------------------------------------
# STAGE 4: RISK ASSESSMENT
# -------------------------------------------------------------------
def risk_assessment_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 4 – Risk Assessment:
    Evaluates incident combining identified hazards, visual evidence, and retrieved policies.
    Assigns Low, Medium, High, or Critical risk with detailed explanation.
    """
    t0 = time.perf_counter()
    issue_type = state.get("safety_issue_type", "")
    hazards = state.get("extracted_hazards", [])
    has_visual = state.get("visual_evidence_available", False)
    violations = state.get("visual_violations", [])
    policies = state.get("retrieved_policies", [])

    # Risk evaluation logic
    score = 40
    level = "MEDIUM"

    if "Height" in issue_type or "Fall" in issue_type or "Confined Space" in issue_type:
        score += 35
    elif "Hot Work" in issue_type or "Fire" in issue_type or "Chemical" in issue_type:
        score += 25
    elif "PPE" in issue_type or "Machinery" in issue_type:
        score += 15

    # Visual infractions multiplier
    if has_visual and violations:
        score += min(25, len(violations) * 15)

    if score >= 75:
        level = "CRITICAL"
        explanation = (
            f"CRITICAL risk designated due to severe life-safety exposure in {issue_type}. "
            f"The presence of active hazards ({', '.join(hazards[:2])}) "
            f"{'and verified visual PPE non-compliance ' if violations else ''}creates immediate liability under OSHA safety standards."
        )
    elif score >= 55:
        level = "HIGH"
        explanation = (
            f"HIGH risk determined because {issue_type} involves high-consequence failure modes. "
            f"Strict compliance with {policies[0]['document_name'] if policies else 'corporate safety standards'} is mandatory before operations proceed."
        )
    elif score >= 40:
        level = "MEDIUM"
        explanation = f"MEDIUM risk assigned: Standard operational hazards requiring supervisor verification and PPE inspection."
    else:
        level = "LOW"
        explanation = f"LOW risk assigned: Routine activity with minor safety exposure; standard housekeeping suffices."

    duration = round((time.perf_counter() - t0) * 1000, 2)

    stage_output = {
        "risk_level": level,
        "risk_score": score,
        "risk_explanation": explanation,
        "factors_considered": {
            "hazard_domain": issue_type,
            "visual_infractions_count": len(violations),
            "governing_policy": policies[0]["document_name"] if policies else "Default OSHA Standard",
        },
    }

    stage_record = {
        "stage_id": "stage_4_risk_assessment",
        "name": "Stage 4 – Risk Assessment",
        "status": "completed",
        "operation_performed": "Computed multi-factor risk assessment combining hazard classification, visual infraction severity, and policy criticality.",
        "description": f"Assigned {level} Risk ({score}/100) — {explanation[:80]}...",
        "execution_time_ms": duration,
        "stage_output": stage_output,
    }

    updated_stages = list(state.get("stages", []))
    updated_stages.append(stage_record)

    return {
        "stages": updated_stages,
        "risk_level": level,
        "risk_score": score,
        "risk_explanation": explanation,
    }


# -------------------------------------------------------------------
# STAGE 5: CORRECTIVE ACTION GENERATION
# -------------------------------------------------------------------
def corrective_action_generation_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 5 – Corrective Action Generation:
    Generates practical safety recommendations and immediate containment steps.
    """
    t0 = time.perf_counter()
    issue_type = state.get("safety_issue_type", "Workplace Safety")
    level = state.get("risk_level", "MEDIUM")
    violations = state.get("visual_violations", [])
    policies = state.get("retrieved_policies", [])

    immediate_actions = [
        f"1. Immediate Stop-Work / Pause: Issue work halt on active operations involving '{issue_type}' until safety controls are verified.",
        "2. Physical Equipment Verification: Inspect all required PPE, fall arrest lanyards, and hot-work safeguards for certified compliance.",
        "3. Site Safety Attendant Sign-Off: Secure written clearance from the safety supervisor before personnel re-enter the work zone."
    ]

    if violations:
        for idx, v in enumerate(violations[:2]):
            immediate_actions.insert(1, f"• Remedy Visual Infraction: Correct '{v}' immediately on site.")

    preventive = [
        f"Conduct a mandatory toolbox talk reviewing {policies[0]['document_name'] if policies else 'Site Safety Standard Operating Procedures'}.",
        "Perform pre-shift safety checklists and document visual PPE compliance in the VigilantAI daily log.",
        "Inspect all secondary safety infrastructure (guardrails, fire extinguishers, atmospheric monitors) on a weekly schedule."
    ]

    duration = round((time.perf_counter() - t0) * 1000, 2)

    stage_output = {
        "immediate_actions": immediate_actions,
        "preventive_recommendations": preventive,
        "actions_count": len(immediate_actions),
        "preventive_count": len(preventive),
    }

    stage_record = {
        "stage_id": "stage_5_corrective_actions",
        "name": "Stage 5 – Corrective Action Generation",
        "status": "completed",
        "operation_performed": "Synthesized immediate containment protocols and long-term preventive safety measures.",
        "description": f"Formulated {len(immediate_actions)} immediate containment actions and {len(preventive)} preventive measures.",
        "execution_time_ms": duration,
        "stage_output": stage_output,
    }

    updated_stages = list(state.get("stages", []))
    updated_stages.append(stage_record)

    return {
        "stages": updated_stages,
        "immediate_actions": immediate_actions,
        "preventive_recommendations": preventive,
    }


# -------------------------------------------------------------------
# STAGE 6: FINAL SAFETY REPORT
# -------------------------------------------------------------------
def final_safety_report_node(state: WorkflowState) -> Dict[str, Any]:
    """
    Stage 6 – Final Safety Report:
    Compiles structured final safety report containing summary, hazards,
    visual evidence, retrieved policies, risk level, and conclusion.
    """
    t0 = time.perf_counter()

    summary = state.get("input_text", "")
    hazards = state.get("extracted_hazards", [])
    has_visual = state.get("visual_evidence_available", False)
    violations = state.get("visual_violations", [])
    policies = state.get("retrieved_policies", [])
    level = state.get("risk_level", "MEDIUM")
    explanation = state.get("risk_explanation", "")
    actions = state.get("immediate_actions", [])
    preventive = state.get("preventive_recommendations", [])

    conclusion = (
        f"Workplace safety evaluation concluded. The incident was classified as {state.get('safety_issue_type', 'Safety Non-Compliance')} "
        f"with [{level}] Risk severity. Implementation of the specified immediate corrective actions and adherence to "
        f"{policies[0]['document_name'] if policies else 'corporate safety regulations'} is mandatory to prevent injury and ensure compliance."
    )

    visual_findings_data = None
    if has_visual:
        visual_findings_data = {
            "detected_workers": state.get("detected_workers_count", 0),
            "violations_detected": violations,
            "annotated_image_url": state.get("annotated_image_url"),
        }

    policy_citations = [
        PolicyRuleCitation(
            document_id=p["document_id"],
            document_name=p["document_name"],
            repository_name=p["repository_name"],
            page_number=p["page_number"],
            rule_category=p["rule_category"],
            rule_text=p["rule_text"],
            relevance_score=p["relevance_score"],
        )
        for p in policies
    ]

    final_report = {
        "incident_summary": summary,
        "identified_hazards": hazards,
        "visual_analysis_findings": visual_findings_data,
        "retrieved_safety_policies": policy_citations,
        "risk_level": level,
        "risk_explanation": explanation,
        "corrective_actions": actions,
        "final_safety_conclusion": conclusion,
    }

    # Generate complete structured response markdown
    report_md = (
        f"## VIGILANTAI SAFETY AGENT INCIDENT REPORT\n\n"
        f"**Incident Summary:** {summary}\n\n"
        f"**Classification:** {state.get('safety_issue_type')} | **Assigned Risk:** [{level}]\n\n"
        f"### 1. Identified Safety Hazards:\n"
        + "\n".join(f"- {h}" for h in hazards) + "\n\n"
        f"### 2. Visual Evidence:\n"
        f"{('• Detected ' + str(state.get('detected_workers_count', 0)) + ' worker(s) with violations: ' + ', '.join(violations)) if has_visual else '• No visual evidence attached (textual evaluation).'}\n\n"
        f"### 3. Retrieved Regulatory & Policy Standards:\n"
        + "\n".join(f"- **{p['document_name']}** (Page {p['page_number']}): \"{p['rule_text']}\"" for p in policies[:3]) + "\n\n"
        f"### 4. Risk Assessment Rationale:\n"
        f"{explanation}\n\n"
        f"### 5. Mandatory Corrective Action Protocol:\n"
        + "\n".join(f"{a}" for a in actions) + "\n\n"
        f"### 6. Final Conclusion:\n"
        f"{conclusion}"
    )

    duration = round((time.perf_counter() - t0) * 1000, 2)

    stage_output = {
        "report_compiled": True,
        "risk_level": level,
        "conclusion": conclusion,
        "policies_referenced_count": len(policies),
    }

    stage_record = {
        "stage_id": "stage_6_final_report",
        "name": "Stage 6 – Final Safety Report",
        "status": "completed",
        "operation_performed": "Compiled full structured safety inspection dossier and statutory compliance advisory.",
        "description": f"Generated final safety assessment with [{level}] Risk level and complete protocol checklist.",
        "execution_time_ms": duration,
        "stage_output": stage_output,
    }

    updated_stages = list(state.get("stages", []))
    updated_stages.append(stage_record)

    return {
        "stages": updated_stages,
        "final_report": final_report,
        "final_response_markdown": report_md,
    }


# -------------------------------------------------------------------
# BUILD COMPLETE 6-STAGE LANGGRAPH STATEGRAPH
# -------------------------------------------------------------------
def build_six_stage_agentic_graph():
    builder = StateGraph(WorkflowState)

    # Add all 6 nodes
    builder.add_node("incident_analysis", incident_analysis_node)
    builder.add_node("visual_evidence_integration", visual_evidence_integration_node)
    builder.add_node("rag_policy_retrieval", rag_policy_retrieval_node)
    builder.add_node("risk_assessment", risk_assessment_node)
    builder.add_node("corrective_action_generation", corrective_action_generation_node)
    builder.add_node("final_safety_report", final_safety_report_node)

    # Wire edges: START -> Stage 1 -> Stage 2 -> Stage 3 -> Stage 4 -> Stage 5 -> Stage 6 -> END
    builder.add_edge(START, "incident_analysis")
    builder.add_edge("incident_analysis", "visual_evidence_integration")
    builder.add_edge("visual_evidence_integration", "rag_policy_retrieval")
    builder.add_edge("rag_policy_retrieval", "risk_assessment")
    builder.add_edge("risk_assessment", "corrective_action_generation")
    builder.add_edge("corrective_action_generation", "final_safety_report")
    builder.add_edge("final_safety_report", END)

    return builder.compile()


AGENTIC_GRAPH = build_six_stage_agentic_graph()


class AgenticWorkflowService:
    @classmethod
    def execute_workflow(
        cls,
        db: Session,
        organization_id: str,
        input_text: str,
        repository_id: Optional[str] = None,
        analysis_id: Optional[str] = None,
        image_bytes: Optional[bytes] = None,
        image_filename: Optional[str] = None,
    ) -> AgenticWorkflowResponse:
        """
        Executes the LangGraph-based 6-stage agentic workflow:
        Stage 1 – Incident Analysis
        Stage 2 – Visual Evidence Integration (conditional: executed if image/analysis provided, else skipped)
        Stage 3 – RAG Policy Retrieval
        Stage 4 – Risk Assessment
        Stage 5 – Corrective Action Generation
        Stage 6 – Final Safety Report
        """
        workflow_id = f"WF-{uuid.uuid4().hex[:8].upper()}"

        initial_state: WorkflowState = {
            "input_text": input_text,
            "organization_id": organization_id,
            "repository_id": repository_id,
            "analysis_id": analysis_id,
            "image_bytes": image_bytes,
            "image_filename": image_filename,
            "db_session": db,
            "stages": [],
        }

        # Run LangGraph Graph execution
        final_state = AGENTIC_GRAPH.invoke(initial_state)

        stages_output = [
            WorkflowStage(
                stage_id=s["stage_id"],
                name=s["name"],
                status=s["status"],
                operation_performed=s["operation_performed"],
                description=s["description"],
                execution_time_ms=s.get("execution_time_ms", 0.0),
                stage_output=s.get("stage_output", {}),
            )
            for s in final_state.get("stages", [])
        ]

        report_data = final_state.get("final_report", {})
        final_report_obj = FinalSafetyReport(
            incident_summary=report_data.get("incident_summary", input_text),
            identified_hazards=report_data.get("identified_hazards", []),
            visual_analysis_findings=report_data.get("visual_analysis_findings"),
            retrieved_safety_policies=report_data.get("retrieved_safety_policies", []),
            risk_level=report_data.get("risk_level", "MEDIUM"),
            risk_explanation=report_data.get("risk_explanation", ""),
            corrective_actions=report_data.get("corrective_actions", []),
            final_safety_conclusion=report_data.get("final_safety_conclusion", ""),
        )

        return AgenticWorkflowResponse(
            workflow_id=workflow_id,
            input_text=input_text,
            hazard_category=final_state.get("safety_issue_type", "Workplace Safety"),
            severity=final_state.get("risk_level", "MEDIUM"),
            visual_evidence_used=final_state.get("visual_evidence_available", False),
            stages=stages_output,
            retrieved_policies_count=len(final_state.get("retrieved_policies", [])),
            final_report=final_report_obj,
            final_response=final_state.get("final_response_markdown", ""),
            action_plan=final_state.get("immediate_actions", []),
            recommendations=final_state.get("preventive_recommendations", []),
        )
