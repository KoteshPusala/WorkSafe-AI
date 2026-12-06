import api from './apiClient';
import { Analysis, DashboardSummary, TrendPoint, ViolationByCategory } from '../types';

export const dashboardService = {
  async getSummary(days: number = 30): Promise<DashboardSummary> {
    const response = await api.get('/dashboard/summary', {
      params: { days },
    });
    const data = response.data?.data || response.data;
    return {
      total_analyses: data.total_analyses ?? data.total_inspections ?? 0,
      images_analyzed: data.images_analyzed ?? 0,
      videos_analyzed: data.videos_analyzed ?? 0,
      total_people_detected: data.total_people_detected ?? data.people_screened ?? 0,
      compliant_assessments: data.compliant_assessments ?? 0,
      violation_count: data.violation_count ?? data.total_violations ?? 0,
      review_required_count: data.review_required_count ?? 0,
      compliance_rate: data.compliance_rate ?? data.avg_compliance_rate ?? 100.0,
      analyses_requiring_review: data.analyses_requiring_review ?? 0,
    };
  },

  async getTrends(days: number = 30): Promise<TrendPoint[]> {
    const response = await api.get('/dashboard/trends', {
      params: { days },
    });
    const raw = response.data?.data?.trends || response.data?.trends || response.data?.data || response.data;
    if (Array.isArray(raw)) {
      return raw.map((item: any) => ({
        date: item.date || '',
        analyses: item.analyses ?? item.inspections_count ?? 0,
        violations: item.violations ?? item.violations_count ?? 0,
        compliance_rate: item.compliance_rate ?? 100.0,
      }));
    }
    return [];
  },

  async getViolationsByCategory(days: number = 30): Promise<ViolationByCategory[]> {
    const response = await api.get('/dashboard/violations-by-category', {
      params: { days },
    });
    const raw = response.data?.data?.categories || response.data?.categories || response.data?.data || response.data;
    if (Array.isArray(raw)) {
      return raw;
    }
    if (raw && typeof raw === 'object') {
      const entries = Object.entries(raw);
      const total = entries.reduce((acc, [_, count]) => acc + (Number(count) || 0), 0);
      return entries.map(([category, count]) => {
        const numCount = Number(count) || 0;
        return {
          category: category.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          count: numCount,
          percentage: total > 0 ? Math.round((numCount / total) * 100) : 0,
        };
      });
    }
    return [];
  },

  async getRecentActivity(limit: number = 10): Promise<Analysis[]> {
    const response = await api.get('/dashboard/recent-activity', {
      params: { limit },
    });
    const raw = response.data?.data?.activities || response.data?.activities || response.data?.data || response.data;
    if (Array.isArray(raw)) {
      return raw.map((item: any) => ({
        id: item.id,
        original_filename: item.title?.replace('Inspection: ', '') || 'Analysis',
        media_type: item.title?.toLowerCase().includes('video') ? 'video' : 'image',
        status: item.status || 'completed',
        model_identifier: 'yolov8n-safety',
        confidence_threshold: 0.25,
        frames_processed: 1,
        people_detection_count: 0,
        violation_count: 0,
        review_required_count: 0,
        compliant_assessment_count: 0,
        compliance_rate: 100,
        created_at: item.timestamp || new Date().toISOString(),
      }));
    }
    return [];
  },
};
