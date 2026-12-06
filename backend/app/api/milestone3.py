import logging
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Body, Request
from sqlalchemy.orm import Session
from pathlib import Path

from app.db.session import get_db
from app.api.auth import get_current_user
from app.models.user import User
from app.models.document_repository import DocumentRepository
from app.models.document import Document
from app.models.analysis import Analysis
from app.models.investigation import Investigation
from app.schemas.milestone3_schemas import (
    MultimodalVisualAuditResponse,
    Milestone3QARequest,
    Milestone3QAResponse,
    AgenticWorkflowRequest,
    AgenticWorkflowResponse,
    PolicyRuleCitation,
    AnalysisSummaryItem,
    InvestigationDetailResponse,
    InvestigationSummaryItem,
)
from app.schemas.document_schemas import RepositoryResponse
from app.services.multimodal_service import MultimodalService
from app.services.agentic_workflow_service import AgenticWorkflowService
from app.services.investigation_service import InvestigationService
from app.services.document_service import DocumentService

logger = logging.getLogger("safevision.api.milestone3")

router = APIRouter(prefix="/milestone3", tags=["Milestone 3: Multimodal RAG & Agentic Workflows"])


@router.get("/repositories", response_model=List[RepositoryResponse])
def get_milestone3_repositories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List all available document repositories for Milestone 3 selection."""
    DocumentService.seed_default_repositories(db, current_user.organization_id)
    repos = db.query(DocumentRepository).filter(
        DocumentRepository.organization_id == current_user.organization_id
    ).order_by(DocumentRepository.created_at.desc()).all()

    res = []
    for r in repos:
        count = db.query(Document).filter(Document.repository_id == r.id).count()
        res.append(
            RepositoryResponse(
                id=r.id,
                name=r.name,
                description=r.description,
                category=r.category,
                organization_id=r.organization_id,
                document_count=count,
                created_at=r.created_at,
                updated_at=r.updated_at,
            )
        )
    return res


@router.get("/recent-analyses", response_model=List[AnalysisSummaryItem])
def get_recent_analyses_for_selection(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List existing workplace analyses from database so users can easily select
    prior inspections for Visual Policy cross-referencing and LangGraph workflow.
    """
    analyses = db.query(Analysis).filter(
        Analysis.organization_id == current_user.organization_id
    ).order_by(Analysis.created_at.desc()).limit(15).all()

    res = []
    for a in analyses:
        img_url = None
        if a.annotated_media_key:
            img_url = f"/media/{Path(a.annotated_media_key).name}"
        elif a.storage_key:
            img_url = f"/media/{Path(a.storage_key).name}"

        res.append(
            AnalysisSummaryItem(
                id=a.id,
                original_filename=a.original_filename,
                media_type=a.media_type,
                created_at=a.created_at,
                status=a.status,
                violation_count=a.violation_count or 0,
                compliance_rate=a.compliance_rate or 0.0,
                image_url=img_url,
            )
        )
    return res


# -------------------------------------------------------------------
# UNIFIED AI WORKPLACE SAFETY INVESTIGATION ENDPOINTS
# -------------------------------------------------------------------

@router.post("/investigate", response_model=InvestigationDetailResponse)
async def start_safety_investigation(
    file: UploadFile = File(...),
    incident_description: Optional[str] = Form(None),
    repository_id: Optional[str] = Form(None),
    confidence_threshold: Optional[float] = Form(0.25),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    ONE CONNECTED AI-POWERED WORKPLACE SAFETY INVESTIGATION PIPELINE:
    IMAGE UPLOAD → VISUAL DETECTION → RAG-BASED POLICY RETRIEVAL → LANGGRAPH RISK ASSESSMENT → CORRECTIVE ACTIONS → FINAL SAFETY REPORT.
    """
    if not file or not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workplace image is required.")

    ext = file.filename.split(".")[-1].lower()
    if ext not in ["jpg", "jpeg", "png", "webp"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported image format: .{ext}. Allowed formats: JPG, JPEG, PNG, WEBP."
        )

    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty.")
    if len(file_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image file exceeds 20MB limit.")

    DocumentService.seed_default_repositories(db, current_user.organization_id)

    try:
        investigation = InvestigationService.execute_complete_investigation(
            db=db,
            organization_id=current_user.organization_id,
            user_id=current_user.id,
            image_bytes=file_bytes,
            original_filename=file.filename,
            incident_description=incident_description,
            repository_id=repository_id if repository_id and repository_id.strip() else None,
            confidence_threshold=confidence_threshold or 0.25,
        )
        return investigation
    except Exception as e:
        logger.exception(f"Complete safety investigation failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Safety investigation failed: {str(e)}"
        )


@router.get("/investigations", response_model=List[InvestigationSummaryItem])
def list_safety_investigations(
    limit: int = 15,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List recent safety investigations conducted by organization."""
    return InvestigationService.list_investigations(
        db=db,
        organization_id=current_user.organization_id,
        limit=limit,
    )


@router.get("/investigation/{investigation_id}", response_model=InvestigationDetailResponse)
def get_safety_investigation(
    investigation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get complete details and dossier for an investigation."""
    return InvestigationService.get_investigation(
        db=db,
        investigation_id=investigation_id,
        organization_id=current_user.organization_id,
    )


@router.get("/investigation/{investigation_id}/pdf")
def download_investigation_pdf(
    investigation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Download official inspection PDF dossier for an investigation."""
    return InvestigationService.generate_investigation_pdf(
        db=db,
        investigation_id=investigation_id,
        organization_id=current_user.organization_id,
    )


# -------------------------------------------------------------------
# VISUAL POLICY AUDIT ENDPOINT
# -------------------------------------------------------------------

@router.post("/visual-policy-audit", response_model=MultimodalVisualAuditResponse)
async def visual_policy_audit(
    file: Optional[UploadFile] = File(None),
    analysis_id: Optional[str] = Form(None),
    repository_id: Optional[str] = Form(None),
    document_id: Optional[str] = Form(None),
    confidence_threshold: Optional[float] = Form(0.25),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Milestone 3 - Functionality 1:
    Integrate Visual Intelligence with Document Retrieval.
    Accepts an uploaded image OR an existing analysis_id.
    Cross-references actual detected hazards and PPE violations with safety documents.
    """
    if not file and not analysis_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a workplace image or select an existing analysis record."
        )

    file_bytes = None
    filename = None
    if file and file.filename:
        ext = file.filename.split(".")[-1].lower()
        if ext not in ["jpg", "jpeg", "png", "webp"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported image format: .{ext}. Allowed formats: JPG, JPEG, PNG, WEBP."
            )
        file_bytes = await file.read()
        filename = file.filename
        if len(file_bytes) == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
        if len(file_bytes) > 20 * 1024 * 1024:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image file exceeds 20MB limit.")

    DocumentService.seed_default_repositories(db, current_user.organization_id)

    try:
        response = MultimodalService.audit_image_with_policies(
            db=db,
            organization_id=current_user.organization_id,
            image_bytes=file_bytes,
            original_filename=filename,
            analysis_id=analysis_id if analysis_id and analysis_id.strip() else None,
            repository_id=repository_id if repository_id and repository_id.strip() else None,
            document_id=document_id if document_id and document_id.strip() else None,
            confidence_threshold=confidence_threshold or 0.25,
        )
        return response
    except Exception as e:
        logger.exception(f"Multimodal visual-policy audit failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Visual policy audit failed: {str(e)}"
        )


# -------------------------------------------------------------------
# RAG-BASED QUESTION ANSWERING (CONNECTED TO KNOWLEDGE BASE & INVESTIGATIONS)
# -------------------------------------------------------------------

@router.post("/rag-qa", response_model=Milestone3QAResponse)
def rag_question_answering(
    qa_req: Milestone3QARequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Milestone 3 - Functionality 2:
    RAG-Based Safety Question Answering.
    Answers general safety policy questions OR follow-up questions linked to a specific investigation.
    """
    DocumentService.seed_default_repositories(db, current_user.organization_id)

    # Branch A: Follow-up question on a specific investigation
    if qa_req.investigation_id and qa_req.investigation_id.strip():
        inv = db.query(Investigation).filter(
            Investigation.id == qa_req.investigation_id.strip(),
            Investigation.organization_id == current_user.organization_id,
        ).first()

        if inv:
            data = inv.data or {}
            violations = data.get("identified_violations", [])
            policies = data.get("retrieved_policies", [])
            actions = data.get("corrective_actions", [])
            dossier = data.get("final_dossier", {})
            q_lower = qa_req.question.lower()

            answer_bullets = [
                f"**Investigation Context ({inv.id}):** File '{inv.original_filename}', Risk Level: **[{inv.risk_level}]** (Score: {inv.risk_score}/100, Compliance: {inv.compliance_score:.1f}%)."
            ]

            if any(w in q_lower for w in ["why", "risk", "high", "critical", "classification", "severity"]):
                answer_bullets.append(
                    f"\n• **Risk Assessment Rationale**: {dossier.get('risk_assessment_summary', f'Assigned [{inv.risk_level}] based on {len(violations)} detected visual violation(s).')}"
                )
                if violations:
                    answer_bullets.append("• **Contributing Hazards**:")
                    for v in violations:
                        answer_bullets.append(f"  - {v.get('title')}: {v.get('description')}")

            elif any(w in q_lower for w in ["action", "corrective", "recommend", "remedy", "what to do", "prevent"]):
                answer_bullets.append("\n• **Mandatory Corrective Actions**:")
                for a in actions:
                    answer_bullets.append(f"  - [{a.get('priority')}] **{a.get('title')}**: {a.get('action_text')}")

            elif any(w in q_lower for w in ["policy", "rule", "standard", "osha", "sop", "document", "helmet"]):
                answer_bullets.append("\n• **Governing Policies Retrieved for This Incident**:")
                for p in policies[:3]:
                    answer_bullets.append(f"  - **{p.get('document_name')}** (Page {p.get('page_number')}): \"{p.get('rule_text')}\"")

            else:
                # General query regarding this investigation
                answer_bullets.append(f"\n• **Findings Summary**: {dossier.get('visual_detection_summary', '')}")
                answer_bullets.append(f"• **Official Conclusion**: {dossier.get('final_safety_conclusion', '')}")

            sources = [
                PolicyRuleCitation(
                    document_id=p["document_id"],
                    document_name=p["document_name"],
                    repository_name=p["repository_name"],
                    page_number=p["page_number"],
                    rule_category=p.get("rule_category", "SOP"),
                    rule_text=p["rule_text"],
                    relevance_score=p["relevance_score"],
                )
                for p in policies[:5]
            ]

            return Milestone3QAResponse(
                question=qa_req.question,
                answer="\n".join(answer_bullets),
                grounded=True,
                status="success",
                sources=sources,
                searched_chunks_count=len(policies),
                engine_used="VigilantAI Investigation-Grounded Reasoning Engine",
                investigation_id=inv.id,
            )

    # Branch B: Standard Knowledge Base QA
    qa_result = DocumentService.answer_question(
        db=db,
        organization_id=current_user.organization_id,
        question=qa_req.question,
        repository_id=qa_req.repository_id if qa_req.repository_id and qa_req.repository_id.strip() else None,
        document_id=qa_req.document_id if qa_req.document_id and qa_req.document_id.strip() else None,
        max_citations=qa_req.max_citations,
    )

    sources = [
        PolicyRuleCitation(
            document_id=c.document_id,
            document_name=c.filename,
            repository_name=c.repository_name or "Knowledge Base",
            page_number=c.page_number,
            rule_category="Standard Operating Procedure",
            rule_text=c.excerpt,
            relevance_score=round(c.score, 3),
        )
        for c in qa_result.citations
    ]

    engine_name = "VigilantAI Grounded Hybrid Retrieval Engine (Extractive RAG)"

    return Milestone3QAResponse(
        question=qa_result.question,
        answer=qa_result.synthesized_answer,
        grounded=qa_result.grounded,
        status="success" if qa_result.grounded else "no_information_found",
        sources=sources,
        searched_chunks_count=qa_result.searched_chunks_count,
        engine_used=engine_name,
        investigation_id=None,
    )


# -------------------------------------------------------------------
# AGENTIC WORKFLOW ENDPOINTS (PRESERVED FOR DIRECT WORKFLOW USE)
# -------------------------------------------------------------------

@router.post("/agentic-workflow", response_model=AgenticWorkflowResponse)
async def execute_agentic_workflow(
    request: Request,
    input_text: Optional[str] = Form(None),
    repository_id: Optional[str] = Form(None),
    analysis_id: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Milestone 3 - Functionality 3:
    LangGraph-Based Agentic Safety Workflow with 6 visible stages and conditional visual integration.
    Seamlessly accepts either multipart/form-data or application/json.
    """
    content_type = request.headers.get("content-type", "")
    if "application/json" in content_type:
        try:
            body = await request.json()
            input_text = body.get("input_text")
            repository_id = body.get("repository_id")
            analysis_id = body.get("analysis_id")
        except Exception:
            pass

    if not input_text or not input_text.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incident description or safety question is required."
        )

    file_bytes = None
    filename = None
    if file and file.filename:
        file_bytes = await file.read()
        filename = file.filename

    DocumentService.seed_default_repositories(db, current_user.organization_id)

    try:
        response = AgenticWorkflowService.execute_workflow(
            db=db,
            organization_id=current_user.organization_id,
            input_text=input_text.strip(),
            repository_id=repository_id if repository_id and repository_id.strip() else None,
            analysis_id=analysis_id if analysis_id and analysis_id.strip() else None,
            image_bytes=file_bytes,
            image_filename=filename,
        )
        return response
    except Exception as e:
        logger.exception(f"LangGraph Agentic Workflow failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Agentic workflow execution error: {str(e)}"
        )


@router.post("/agentic-workflow/json", response_model=AgenticWorkflowResponse)
def execute_agentic_workflow_json(
    wf_req: AgenticWorkflowRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """JSON-based endpoint for LangGraph Agentic Safety Workflow."""
    DocumentService.seed_default_repositories(db, current_user.organization_id)

    try:
        response = AgenticWorkflowService.execute_workflow(
            db=db,
            organization_id=current_user.organization_id,
            input_text=wf_req.input_text.strip(),
            repository_id=wf_req.repository_id if wf_req.repository_id and wf_req.repository_id.strip() else None,
            analysis_id=wf_req.analysis_id if wf_req.analysis_id and wf_req.analysis_id.strip() else None,
        )
        return response
    except Exception as e:
        logger.exception(f"LangGraph Agentic Workflow failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Agentic workflow execution error: {str(e)}"
        )
