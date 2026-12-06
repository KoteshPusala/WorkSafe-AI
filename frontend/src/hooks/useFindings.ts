import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { findingsService, FindingsQueryParams } from '../services/findingsService';
import { FindingStatus } from '../types';
import toast from 'react-hot-toast';

export const useFindings = (params?: FindingsQueryParams) => {
  return useQuery({
    queryKey: ['findings', params],
    queryFn: () => findingsService.getFindings(params),
  });
};

export const useFinding = (id: string) => {
  return useQuery({
    queryKey: ['finding', id],
    queryFn: () => findingsService.getFinding(id),
    enabled: !!id,
  });
};

export const useUpdateFindingStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: FindingStatus;
      notes?: string;
    }) => findingsService.updateFindingStatus(id, status, notes),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['findings'] });
      queryClient.invalidateQueries({ queryKey: ['finding', data.id] });
      queryClient.invalidateQueries({ queryKey: ['analysis-findings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(`Finding marked as ${data.status.replace('_', ' ')}`);
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to update finding status');
    },
  });
};

export const useAddFindingReview = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: FindingStatus;
      notes: string;
    }) => findingsService.addReview(id, { status, notes }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['findings'] });
      queryClient.invalidateQueries({ queryKey: ['finding', data.id] });
      queryClient.invalidateQueries({ queryKey: ['analysis-findings'] });
      toast.success('Review saved');
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save review');
    },
  });
};
