import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { analysisService, AnalysisQueryParams } from '../services/analysisService';
import toast from 'react-hot-toast';

export const useAnalyses = (params?: AnalysisQueryParams) => {
  return useQuery({
    queryKey: ['analyses', params],
    queryFn: () => analysisService.getAnalyses(params),
  });
};

export const useAnalysis = (id: string, options?: { enablePolling?: boolean }) => {
  return useQuery({
    queryKey: ['analysis', id],
    queryFn: () => analysisService.getAnalysis(id),
    enabled: !!id,
    refetchInterval: (query) => {
      if (!options?.enablePolling) return false;
      const data = query.state.data;
      if (!data) return 2000;
      if (['pending', 'queued', 'processing'].includes(data.status)) {
        return 2000;
      }
      return false;
    },
  });
};

export const useAnalysisStatus = (id: string, enabled: boolean = true) => {
  return useQuery({
    queryKey: ['analysis-status', id],
    queryFn: () => analysisService.getStatus(id),
    enabled: !!id && enabled,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && ['completed', 'failed', 'completed_with_warnings'].includes(status)) {
        return false;
      }
      return 2000;
    },
  });
};

export const useDetections = (id: string, frameIndex?: number, isRunning?: boolean) => {
  return useQuery({
    queryKey: ['analysis-detections', id, frameIndex],
    queryFn: () => analysisService.getDetections(id, frameIndex),
    enabled: !!id,
    refetchInterval: isRunning ? 1500 : false,
  });
};

export const useAnalysisFindings = (id: string, isRunning?: boolean) => {
  return useQuery({
    queryKey: ['analysis-findings', id],
    queryFn: () => analysisService.getFindings(id),
    enabled: !!id,
    refetchInterval: isRunning ? 1500 : false,
  });
};

export const useCreateAnalysis = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      formData,
      onProgress,
    }: {
      formData: FormData;
      onProgress?: (percent: number) => void;
    }) => analysisService.createAnalysis(formData, onProgress),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analyses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Media submitted successfully for analysis');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.response?.data?.detail || 'Failed to submit analysis';
      toast.error(msg);
    },
  });
};

export const useRetryAnalysis = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => analysisService.retryAnalysis(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['analysis', id] });
      queryClient.invalidateQueries({ queryKey: ['analyses'] });
      toast.success('Analysis queued for retry');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to retry analysis');
    },
  });
};

export const useDeleteAnalysis = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => analysisService.deleteAnalysis(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analyses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Analysis deleted');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to delete analysis');
    },
  });
};
