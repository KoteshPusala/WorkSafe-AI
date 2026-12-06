import apiClient from './apiClient';
import {
  MultimodalVisualAuditResponse,
  Milestone3QAResponse,
  AgenticWorkflowResponse,
  AnalysisSummaryItem,
  InvestigationDetailResponse,
  InvestigationSummaryItem,
} from '../types/milestone3';
import { DocumentRepository, DocumentItem } from '../types/document';

export const milestone3Service = {
  /**
   * Fetch repositories for dropdown selection
   */
  async getRepositories(): Promise<DocumentRepository[]> {
    const res = await apiClient.get<DocumentRepository[]>('/milestone3/repositories');
    return res.data;
  },

  /**
   * Fetch recent analyses for dropdown selection
   */
  async getRecentAnalyses(): Promise<AnalysisSummaryItem[]> {
    const res = await apiClient.get<AnalysisSummaryItem[]>('/milestone3/recent-analyses');
    return res.data;
  },

  // -----------------------------------------------------------------
  // UNIFIED WORKPLACE SAFETY INVESTIGATION SYSTEM
  // -----------------------------------------------------------------

  /**
   * Main Pipeline:
   * IMAGE UPLOAD → VISUAL DETECTION → RAG POLICY RETRIEVAL → LANGGRAPH RISK ASSESSMENT → CORRECTIVE ACTIONS → FINAL SAFETY REPORT
   */
  async startSafetyInvestigation(formData: FormData): Promise<InvestigationDetailResponse> {
    const res = await apiClient.post<InvestigationDetailResponse>(
      '/milestone3/investigate',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return res.data;
  },

  /**
   * Fetch specific investigation by ID
   */
  async getInvestigation(id: string): Promise<InvestigationDetailResponse> {
    const res = await apiClient.get<InvestigationDetailResponse>(`/milestone3/investigation/${id}`);
    return res.data;
  },

  /**
   * List recent investigations
   */
  async listInvestigations(): Promise<InvestigationSummaryItem[]> {
    const res = await apiClient.get<InvestigationSummaryItem[]>('/milestone3/investigations');
    return res.data;
  },

  /**
   * Get Download URL for investigation PDF
   */
  getInvestigationPdfUrl(id: string): string {
    const baseURL = apiClient.defaults.baseURL || '/api/v1';
    return `${baseURL}/milestone3/investigation/${id}/pdf`;
  },

  // -----------------------------------------------------------------
  // RAG-BASED QUESTION ANSWERING (CONNECTED)
  // -----------------------------------------------------------------

  async askRagQA(
    question: string,
    repositoryId?: string,
    documentId?: string,
    investigationIdOrMaxCitations?: string | number,
    maxCitations: number = 5
  ): Promise<Milestone3QAResponse> {
    let investigationId: string | undefined = undefined;
    let actualMaxCitations = maxCitations;

    if (typeof investigationIdOrMaxCitations === 'number') {
      actualMaxCitations = investigationIdOrMaxCitations;
    } else if (typeof investigationIdOrMaxCitations === 'string') {
      investigationId = investigationIdOrMaxCitations;
    }

    const res = await apiClient.post<Milestone3QAResponse>('/milestone3/rag-qa', {
      question,
      repository_id: repositoryId || null,
      document_id: documentId || null,
      investigation_id: investigationId || null,
      max_citations: actualMaxCitations,
    });
    return res.data;
  },

  // -----------------------------------------------------------------
  // DIRECT / RETRO-COMPATIBLE UTILITIES
  // -----------------------------------------------------------------

  async runVisualPolicyAudit(formData: FormData): Promise<MultimodalVisualAuditResponse> {
    const res = await apiClient.post<MultimodalVisualAuditResponse>(
      '/milestone3/visual-policy-audit',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return res.data;
  },

  async runAgenticWorkflow(
    inputText: string,
    repositoryId?: string,
    analysisId?: string,
    file?: File | null
  ): Promise<AgenticWorkflowResponse> {
    const formData = new FormData();
    formData.append('input_text', inputText);
    if (repositoryId) formData.append('repository_id', repositoryId);
    if (analysisId) formData.append('analysis_id', analysisId);
    if (file) formData.append('file', file);

    const res = await apiClient.post<AgenticWorkflowResponse>('/milestone3/agentic-workflow', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },

  async uploadDocument(file: File, repositoryId: string): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('repository_id', repositoryId);

    const res = await apiClient.post<DocumentItem>('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
};
