import api from './apiClient';
import { Finding, FindingStatus, PaginatedResponse, Severity } from '../types';

export interface FindingsQueryParams {
  page?: number;
  page_size?: number;
  severity?: Severity;
  status?: FindingStatus;
  category?: string;
  site_id?: string;
  analysis_id?: string;
  search?: string;
}

export const findingsService = {
  async getFindings(params?: FindingsQueryParams): Promise<PaginatedResponse<Finding>> {
    const response = await api.get('/findings', { params });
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

  async getFinding(id: string): Promise<Finding> {
    const response = await api.get(`/findings/${id}`);
    return response.data?.data || response.data;
  },

  async updateFindingStatus(
    id: string,
    status: FindingStatus,
    notes?: string
  ): Promise<Finding> {
    const response = await api.patch(`/findings/${id}/status`, {
      status,
      notes,
    });
    return response.data?.data || response.data;
  },

  async addReview(
    id: string,
    reviewData: { status: FindingStatus; notes: string }
  ): Promise<Finding> {
    const response = await api.post(`/findings/${id}/reviews`, reviewData);
    return response.data?.data || response.data;
  },
};
