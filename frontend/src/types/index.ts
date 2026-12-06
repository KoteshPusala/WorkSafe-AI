export interface User {
  id: string;
  full_name: string;
  email: string;
  role: 'admin' | 'supervisor';
  organization_id: string;
  is_active: boolean;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
}

export interface Site {
  id: string;
  name: string;
  location?: string;
}

export type AnalysisStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'completed_with_warnings';

export type MediaType = 'image' | 'video';
export type ComplianceStatus = 'compliant' | 'violation' | 'review_required' | 'not_applicable' | 'pending';
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type FindingStatus = 'open' | 'under_review' | 'confirmed' | 'dismissed' | 'resolved';

export interface Analysis {
  id: string;
  original_filename: string;
  media_type: MediaType;
  status: AnalysisStatus;
  compliance_status?: ComplianceStatus;
  model_identifier: string;
  confidence_threshold: number;
  frames_processed: number;
  duration_seconds?: number;
  people_detection_count: number;
  violation_count: number;
  review_required_count: number;
  compliant_assessment_count: number;
  compliance_rate?: number;
  error_message?: string;
  notes?: string;
  site?: Site;
  submitted_by_name?: string;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  annotated_media_url?: string;
  original_media_url?: string;
}

export interface Detection {
  id: string;
  frame_index: number;
  timestamp_seconds?: number;
  class_name: string;
  canonical_class: string;
  confidence: number;
  bbox_x1: number;
  bbox_y1: number;
  bbox_x2: number;
  bbox_y2: number;
}

export interface Finding {
  id: string;
  analysis_id: string;
  category: string;
  severity: Severity;
  status: FindingStatus;
  evidence_quality: 'high' | 'medium' | 'low' | 'insufficient';
  description: string;
  recommended_action: string;
  frame_index?: number;
  timestamp_seconds?: number;
  rule_name?: string;
  rule_key?: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardSummary {
  total_analyses: number;
  images_analyzed: number;
  videos_analyzed: number;
  total_people_detected: number;
  compliant_assessments: number;
  violation_count: number;
  review_required_count: number;
  compliance_rate: number;
  analyses_requiring_review: number;
}

export interface TrendPoint {
  date: string;
  analyses: number;
  compliance_rate: number;
  violations: number;
}

export interface ViolationByCategory {
  category: string;
  count: number;
  percentage: number;
}

export interface SafetyRule {
  id: string;
  rule_key: string;
  name: string;
  description: string;
  ppe_category: string;
  enabled: boolean;
  minimum_confidence: number;
  severity: Severity;
  created_at: string;
}

export interface ModelHealth {
  status: 'available' | 'demo_mode' | 'unavailable';
  model_name: string;
  model_path: string;
  class_names: string[];
  supports_ppe: boolean;
  demo_mode: boolean;
  device: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface AuthResponse {
  access_token: string;
  token_type?: string;
  user: User;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface SignupRequest {
  full_name: string;
  email: string;
  password: string;
  organization_name?: string;
}

export interface CreateAnalysisPayload {
  file: File;
  confidence_threshold?: number;
  site_id?: string;
  notes?: string;
  frame_interval?: number;
  enabled_classes?: string[];
}
