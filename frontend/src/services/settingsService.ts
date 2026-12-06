import api from './apiClient';
import { ModelHealth, SafetyRule } from '../types';

export const settingsService = {
  async getModelHealth(): Promise<ModelHealth> {
    const response = await api.get('/settings/model');
    return response.data?.data || response.data;
  },

  async getRules(): Promise<SafetyRule[]> {
    const response = await api.get('/settings/rules');
    const res = response.data?.data || response.data;
    return Array.isArray(res) ? res : [];
  },

  async updateRule(ruleId: string, data: Partial<SafetyRule>): Promise<SafetyRule> {
    const response = await api.patch(`/settings/rules/${ruleId}`, data);
    return response.data?.data || response.data;
  },

  async getSites(): Promise<any[]> {
    return [];
  },

  async createSite(_data: { name: string; location?: string }): Promise<any> {
    return {};
  },

  async updateProfile(_data: { full_name?: string; email?: string }): Promise<any> {
    return {};
  },
};
