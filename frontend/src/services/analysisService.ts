import api from './apiClient';
import { Analysis, AnalysisStatus, Detection, Finding, PaginatedResponse } from '../types';

export interface AnalysisQueryParams {
  page?: number;
  page_size?: number;
  status?: string;
  media_type?: string;
  compliance_status?: string;
  search?: string;
  site_id?: string;
  start_date?: string;
  end_date?: string;
}

export const analysisService = {
  async createAnalysis(
    formData: FormData,
    onProgress?: (progress: number) => void
  ): Promise<Analysis> {
    const response = await api.post('/analyses', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total && onProgress) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percentCompleted);
        }
      },
    });
    return response.data?.data || response.data;
  },

  async getAnalyses(params?: AnalysisQueryParams): Promise<PaginatedResponse<Analysis>> {
    const response = await api.get('/analyses', { params });
    const res = response.data;
    if (res?.data && Array.isArray(res.data)) {
      return {
        data: res.data,
        meta: {
          total: res.meta?.total ?? res.data.length,
          page: params?.page || 1,
          page_size: params?.page_size || res.data.length || 10,
          total_pages: Math.ceil((res.meta?.total ?? res.data.length) / (params?.page_size || 10)) || 1,
        },
      };
    }
    if (Array.isArray(res)) {
      return {
        data: res,
        meta: {
          total: res.length,
          page: params?.page || 1,
          page_size: params?.page_size || res.length || 10,
          total_pages: 1,
        },
      };
    }
    return res;
  },

  async getAnalysis(id: string): Promise<Analysis> {
    const response = await api.get(`/analyses/${id}`);
    return response.data?.data || response.data;
  },

  async getStatus(id: string): Promise<{
    status: AnalysisStatus;
    frames_processed: number;
    error_message?: string;
    compliance_status?: string;
  }> {
    const response = await api.get(`/analyses/${id}/status`);
    return response.data?.data || response.data;
  },

  async getDetections(id: string, frame_index?: number): Promise<Detection[]> {
    const response = await api.get(`/analyses/${id}/detections`, {
      params: frame_index !== undefined ? { frame_index } : undefined,
    });
    const res = response.data?.data || response.data;
    return Array.isArray(res) ? res : [];
  },

  async getFindings(id: string): Promise<Finding[]> {
    const response = await api.get(`/findings`, { params: { analysis_id: id } });
    const res = response.data?.data || response.data;
    return Array.isArray(res) ? res : [];
  },

  async retryAnalysis(id: string): Promise<Analysis> {
    const response = await api.post(`/analyses/${id}/retry`);
    return response.data?.data || response.data;
  },

  async deleteAnalysis(id: string): Promise<void> {
    await api.delete(`/analyses/${id}`);
  },

  getEvidenceUrl(id: string, type: 'original' | 'annotated'): string {
    const baseURL = api.defaults.baseURL || 'http://localhost:8000/api/v1';
    if (type === 'original') {
      return `${baseURL}/analyses/${id}/media/original`;
    }
    return `${baseURL}/analyses/${id}/evidence`;
  },
};
