import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '../services/dashboardService';

export const useDashboardSummary = (days: number = 30) => {
  return useQuery({
    queryKey: ['dashboard', 'summary', days],
    queryFn: () => dashboardService.getSummary(days),
    staleTime: 30000,
  });
};

export const useDashboardTrends = (days: number = 30) => {
  return useQuery({
    queryKey: ['dashboard', 'trends', days],
    queryFn: () => dashboardService.getTrends(days),
    staleTime: 30000,
  });
};

export const useViolationsByCategory = (days: number = 30) => {
  return useQuery({
    queryKey: ['dashboard', 'violations-category', days],
    queryFn: () => dashboardService.getViolationsByCategory(days),
    staleTime: 30000,
  });
};

export const useRecentActivity = (limit: number = 10) => {
  return useQuery({
    queryKey: ['dashboard', 'recent-activity', limit],
    queryFn: () => dashboardService.getRecentActivity(limit),
    staleTime: 15000,
  });
};
