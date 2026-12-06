export interface PolicyRuleCitation {
  document_id: string;
  document_name: string;
  repository_name: string;
  page_number: number;
  rule_category: string;
  rule_text: string;
  relevance_score: number;
}

export interface VisualDetectionItem {
  label: string;
  category: string;
  confidence: number;
  bbox: number[];
  status: 'COMPLIANT' | 'VIOLATION' | 'REVIEW_REQUIRED';
}

export interface IdentifiedViolation {
  violation_id: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  visual_evidence: string;
  mapped_rule_citation?: PolicyRuleCitation;
  recommended_action: string;
}

export interface MultimodalVisualAuditResponse {
  image_url: string;
  original_filename: string;
  analysis_id?: string;
  detected_workers_count: number;
  violations_count: number;
  compliance_score: number;
  visual_findings: VisualDetectionItem[];
  identified_violations: IdentifiedViolation[];
  retrieved_safety_rules: PolicyRuleCitation[];
  recommendations: string[];
  multimodal_summary: string;
}

export interface AnalysisSummaryItem {
  id: string;
  original_filename: string;
  media_type: string;
  created_at: string;
  status: string;
  violation_count: number;
  compliance_rate: number;
  image_url?: string;
}

export interface Milestone3QAResponse {
  question: string;
  answer: string;
  grounded: boolean;
  status: 'success' | 'no_information_found';
  sources: PolicyRuleCitation[];
  searched_chunks_count: number;
  engine_used: string;
  investigation_id?: string | null;
}

export interface WorkflowStage {
  stage_id: string;
  name: string;
  status: 'completed' | 'running' | 'failed' | 'pending' | 'skipped';
  operation_performed?: string;
  description: string;
  execution_time_ms: number;
  stage_output?: Record<string, any>;
  data?: Record<string, any>;
}

export interface FinalSafetyReport {
  incident_summary: string;
  identified_hazards: string[];
  visual_analysis_findings?: {
    detected_workers?: number;
    violations_detected?: string[];
    annotated_image_url?: string;
  } | null;
  retrieved_safety_policies: PolicyRuleCitation[];
  risk_level: string;
  risk_explanation: string;
  corrective_actions: string[];
  final_safety_conclusion: string;
}

export interface AgenticWorkflowResponse {
  workflow_id: string;
  input_text: string;
  hazard_category: string;
  severity: string;
  visual_evidence_used?: boolean;
  stages: WorkflowStage[];
  retrieved_policies_count: number;
  final_report?: FinalSafetyReport;
  final_response: string;
  action_plan: string[];
  recommendations: string[];
}

// -------------------------------------------------------------------
// UNIFIED INVESTIGATION SYSTEM TYPES
// -------------------------------------------------------------------

export interface InvestigationNodeExecution {
  node_id: string;
  name: string;
  status: 'waiting' | 'running' | 'completed' | 'failed' | 'skipped';
  processing_description: string;
  input_data: Record<string, any>;
  output_data: Record<string, any>;
  execution_time_ms: number;
}

export interface ComplianceEvaluationItem {
  violation_category: string;
  detected_condition: string;
  policy_requirement: string;
  source_document: string;
  page_number: number;
  compliance_status: 'NON_COMPLIANT' | 'VIOLATION' | 'REVIEW_REQUIRED' | 'COMPLIANT';
  explanation: string;
}

export interface HazardRiskItem {
  hazard_name: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  potential_consequence: string;
  risk_contribution: string;
}

export interface PrioritizedCorrectiveAction {
  action_id: string;
  violation_category: string;
  title: string;
  action_text: string;
  priority: 'IMMEDIATE' | 'HIGH' | 'MEDIUM' | 'LOW';
  control_type: 'PPE_ENFORCEMENT' | 'ENGINEERING_CONTROL' | 'ADMINISTRATIVE_CONTROL';
}

export interface InvestigationFinalDossier {
  incident_summary: string;
  visual_detection_summary: string;
  policy_compliance_findings: string;
  risk_assessment_summary: string;
  corrective_actions_summary: string;
  final_safety_conclusion: string;
}

export interface InvestigationDetailResponse {
  investigation_id: string;
  original_filename: string;
  original_image_url: string;
  annotated_image_url?: string;
  incident_description?: string;
  status: string;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  risk_score: number;
  compliance_score: number;
  detected_workers_count: number;
  violations_count: number;

  visual_findings: VisualDetectionItem[];
  compliant_detections: VisualDetectionItem[];
  identified_violations: IdentifiedViolation[];
  retrieved_policies: PolicyRuleCitation[];
  compliance_evaluations: ComplianceEvaluationItem[];
  risk_explanation: string;
  hazard_breakdown: HazardRiskItem[];
  corrective_actions: PrioritizedCorrectiveAction[];
  final_dossier: InvestigationFinalDossier;
  execution_timeline: InvestigationNodeExecution[];
  created_at: string;
}

export interface InvestigationSummaryItem {
  id: string;
  original_filename: string;
  created_at: string;
  risk_level: string;
  violations_count: number;
  compliance_score: number;
  annotated_image_url?: string;
}
