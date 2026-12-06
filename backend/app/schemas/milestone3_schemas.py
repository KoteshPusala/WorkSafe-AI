from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime


class PolicyRuleCitation(BaseModel):
    document_id: str
    document_name: str
    repository_name: str
    page_number: int
    rule_category: str
    rule_text: str
    relevance_score: float


class VisualDetectionItem(BaseModel):
    label: str
    category: str
    confidence: float
    bbox: List[float]
    status: str  # "COMPLIANT", "VIOLATION", "REVIEW_REQUIRED"


class IdentifiedViolation(BaseModel):
    violation_id: str
    category: str
    severity: str
    title: str
    description: str
    visual_evidence: str
    mapped_rule_citation: Optional[PolicyRuleCitation] = None
    recommended_action: str


class MultimodalVisualAuditResponse(BaseModel):
    image_url: str
    original_filename: str
    analysis_id: Optional[str] = None
    detected_workers_count: int
    violations_count: int
    compliance_score: float
    visual_findings: List[VisualDetectionItem]
    identified_violations: List[IdentifiedViolation]
    retrieved_safety_rules: List[PolicyRuleCitation]
    recommendations: List[str]
    multimodal_summary: str


class AnalysisSummaryItem(BaseModel):
    id: str
    original_filename: str
    media_type: str
    created_at: datetime
    status: str
    violation_count: int
    compliance_rate: float
    image_url: Optional[str] = None


class Milestone3QARequest(BaseModel):
    question: str = Field(..., min_length=2)
    repository_id: Optional[str] = None
    document_id: Optional[str] = None
    investigation_id: Optional[str] = None
    max_citations: int = Field(5, ge=1, le=10)


class Milestone3QAResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    question: str
    answer: str
    grounded: bool
    status: str  # "success", "no_information_found"
    sources: List[PolicyRuleCitation]
    searched_chunks_count: int
    engine_used: str
    investigation_id: Optional[str] = None


class WorkflowStage(BaseModel):
    stage_id: str
    name: str
    status: str  # "completed", "running", "failed", "skipped"
    operation_performed: str
    description: str
    execution_time_ms: float
    stage_output: Dict[str, Any] = Field(default_factory=dict)


class AgenticWorkflowRequest(BaseModel):
    input_text: str = Field(..., min_length=3)
    repository_id: Optional[str] = None
    analysis_id: Optional[str] = None


class FinalSafetyReport(BaseModel):
    incident_summary: str
    identified_hazards: List[str]
    visual_analysis_findings: Optional[Dict[str, Any]] = None
    retrieved_safety_policies: List[PolicyRuleCitation]
    risk_level: str  # "LOW", "MEDIUM", "HIGH", "CRITICAL"
    risk_explanation: str
    corrective_actions: List[str]
    final_safety_conclusion: str


class AgenticWorkflowResponse(BaseModel):
    workflow_id: str
    input_text: str
    hazard_category: str
    severity: str
    visual_evidence_used: bool
    stages: List[WorkflowStage]
    retrieved_policies_count: int
    final_report: FinalSafetyReport
    final_response: str
    action_plan: List[str]
    recommendations: List[str]


# -------------------------------------------------------------------
# UNIFIED WORKPLACE SAFETY INVESTIGATION SYSTEM SCHEMAS
# -------------------------------------------------------------------

class InvestigationNodeExecution(BaseModel):
    node_id: str
    name: str
    status: str  # "waiting", "running", "completed", "failed", "skipped"
    processing_description: str
    input_data: Dict[str, Any] = Field(default_factory=dict)
    output_data: Dict[str, Any] = Field(default_factory=dict)
    execution_time_ms: float = 0.0


class ComplianceEvaluationItem(BaseModel):
    violation_category: str
    detected_condition: str
    policy_requirement: str
    source_document: str
    page_number: int
    compliance_status: str  # "NON_COMPLIANT", "VIOLATION", "REVIEW_REQUIRED", "COMPLIANT"
    explanation: str


class HazardRiskItem(BaseModel):
    hazard_name: str
    severity: str  # "LOW", "MEDIUM", "HIGH", "CRITICAL"
    potential_consequence: str
    risk_contribution: str


class PrioritizedCorrectiveAction(BaseModel):
    action_id: str
    violation_category: str
    title: str
    action_text: str
    priority: str  # "IMMEDIATE", "HIGH", "MEDIUM", "LOW"
    control_type: str  # "PPE_ENFORCEMENT", "ENGINEERING_CONTROL", "ADMINISTRATIVE_CONTROL"


class InvestigationFinalDossier(BaseModel):
    incident_summary: str
    visual_detection_summary: str
    policy_compliance_findings: str
    risk_assessment_summary: str
    corrective_actions_summary: str
    final_safety_conclusion: str


class InvestigationDetailResponse(BaseModel):
    investigation_id: str
    original_filename: str
    original_image_url: str
    annotated_image_url: Optional[str] = None
    incident_description: Optional[str] = None
    status: str = "completed"
    risk_level: str  # "LOW", "MEDIUM", "HIGH", "CRITICAL"
    risk_score: int
    compliance_score: float
    detected_workers_count: int
    violations_count: int

    # Core Investigation Elements
    visual_findings: List[VisualDetectionItem]
    compliant_detections: List[VisualDetectionItem]
    identified_violations: List[IdentifiedViolation]
    retrieved_policies: List[PolicyRuleCitation]
    compliance_evaluations: List[ComplianceEvaluationItem]
    risk_explanation: str
    hazard_breakdown: List[HazardRiskItem]
    corrective_actions: List[PrioritizedCorrectiveAction]
    final_dossier: InvestigationFinalDossier
    execution_timeline: List[InvestigationNodeExecution]
    created_at: datetime


class InvestigationSummaryItem(BaseModel):
    id: str
    original_filename: str
    created_at: datetime
    risk_level: str
    violations_count: int
    compliance_score: float
    annotated_image_url: Optional[str] = None
