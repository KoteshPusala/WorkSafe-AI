import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Filter,
  Download,
  RotateCw,
  Trash2,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Video,
  X,
} from 'lucide-react';
import { DataTable, Column } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { useAnalyses, useDeleteAnalysis, useRetryAnalysis } from '../hooks/useAnalysis';
import { reportsService } from '../services/reportsService';
import { Analysis } from '../types';
import toast from 'react-hot-toast';

export const HistoryPage: React.FC = () => {
  const navigate = useNavigate();

  // Filters & Pagination State
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [search, setSearch] = useState<string>('');
  const [mediaType, setMediaType] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [complianceStatus, setComplianceStatus] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<Analysis | null>(null);

  const { data: analysesResponse, isLoading, refetch } = useAnalyses({
    page,
    page_size: pageSize,
    search: search.trim() || undefined,
    media_type: mediaType || undefined,
    status: status || undefined,
    compliance_status: complianceStatus || undefined,
  });

  const { mutate: deleteAnalysis, isPending: isDeleting } = useDeleteAnalysis();
  const { mutate: retryAnalysis, isPending: isRetrying } = useRetryAnalysis();

  const handleDownloadReport = async (analysisId: string, type: 'pdf' | 'csv') => {
    try {
      if (type === 'pdf') {
        toast.loading('Generating PDF report...', { id: 'rep' });
        await reportsService.downloadAnalysisPdf(analysisId);
        toast.success('PDF report downloaded', { id: 'rep' });
      } else {
        toast.loading('Exporting CSV...', { id: 'rep' });
        await reportsService.downloadAnalysisCsv(analysisId);
        toast.success('CSV downloaded', { id: 'rep' });
      }
    } catch {
      toast.error('Download failed', { id: 'rep' });
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteAnalysis(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
      },
    });
  };

  const clearFilters = () => {
    setSearch('');
    setMediaType('');
    setStatus('');
    setComplianceStatus('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || mediaType || status || complianceStatus);

  const columns: Column<Analysis>[] = [
    {
      header: 'File Name',
      accessorKey: 'original_filename',
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-bg-elevated border border-border flex items-center justify-center shrink-0">
            {row.media_type === 'video' ? (
              <Video className="w-4 h-4 text-accent-cyan" />
            ) : (
              <ImageIcon className="w-4 h-4 text-accent-green" />
            )}
          </div>
          <div className="min-w-0">
            <span className="font-semibold text-text-primary block truncate max-w-[200px]">
              {row.original_filename}
            </span>
            <span className="text-[10px] text-text-secondary font-mono">
              ID: {row.id.slice(0, 8)}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Type',
      accessorKey: 'media_type',
      cell: (row) => (
        <span className="capitalize text-xs font-medium text-text-secondary">
          {row.media_type}
        </span>
      ),
    },
    {
      header: 'Operator',
      accessorKey: 'submitted_by_name',
      cell: (row) => (
        <span className="text-xs text-text-primary truncate max-w-[120px] block">
          {row.submitted_by_name || 'System'}
        </span>
      ),
    },
    {
      header: 'Inspection Date',
      accessorKey: 'created_at',
      sortable: true,
      cell: (row) => (
        <span className="text-xs text-text-secondary whitespace-nowrap">
          {new Date(row.created_at).toLocaleDateString()} {new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: 'Workers',
      accessorKey: 'people_detection_count',
      className: 'text-center',
      cell: (row) => (
        <span className="text-xs font-semibold">{row.people_detection_count ?? 0}</span>
      ),
    },
    {
      header: 'Violations',
      accessorKey: 'violation_count',
      className: 'text-center',
      cell: (row) => (
        <span
          className={`text-xs font-bold ${
            row.violation_count > 0 ? 'text-accent-red' : 'text-text-secondary'
          }`}
        >
          {row.violation_count ?? 0}
        </span>
      ),
    },
    {
      header: 'Compliance',
      accessorKey: 'compliance_status',
      cell: (row) =>
        row.compliance_status ? (
          <StatusBadge status={row.compliance_status} />
        ) : (
          <span className="text-xs text-text-secondary">-</span>
        ),
    },
    {
      header: 'Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/analyses/${row.id}`)}
            className="p-1.5 text-text-secondary hover:text-accent-cyan hover:bg-bg-elevated rounded transition-colors"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleDownloadReport(row.id, 'pdf')}
            className="p-1.5 text-text-secondary hover:text-accent-cyan hover:bg-bg-elevated rounded transition-colors"
            title="Download PDF Report"
          >
            <FileText className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleDownloadReport(row.id, 'csv')}
            className="p-1.5 text-text-secondary hover:text-accent-green hover:bg-bg-elevated rounded transition-colors"
            title="Download CSV"
          >
            <FileSpreadsheet className="w-4 h-4" />
          </button>

          {row.status === 'failed' && (
            <button
              onClick={() => retryAnalysis(row.id)}
              disabled={isRetrying}
              className="p-1.5 text-text-secondary hover:text-accent-amber hover:bg-bg-elevated rounded transition-colors"
              title="Retry Failed Inspection"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setDeleteTarget(row)}
            className="p-1.5 text-text-secondary hover:text-accent-red hover:bg-bg-elevated rounded transition-colors"
            title="Delete Inspection"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Inspection History &amp; Audits
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Search, filter, and review historical workplace safety inference audits
          </p>
        </div>
        <button
          onClick={() => navigate('/analyze')}
          className="btn-primary text-xs sm:text-sm self-start sm:self-auto"
        >
          New Inspection
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search filename..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input pl-9 text-xs"
            />
          </div>

          {/* Media Type */}
          <div>
            <select
              value={mediaType}
              onChange={(e) => {
                setMediaType(e.target.value);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All Media Types</option>
              <option value="image">Images Only</option>
              <option value="video">Videos Only</option>
            </select>
          </div>

          {/* Analysis Status */}
          <div>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All Execution Statuses</option>
              <option value="completed">Completed</option>
              <option value="processing">Processing</option>
              <option value="queued">Queued</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          {/* Compliance Status */}
          <div>
            <select
              value={complianceStatus}
              onChange={(e) => {
                setComplianceStatus(e.target.value);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All Compliance States</option>
              <option value="compliant">Compliant</option>
              <option value="violation">Violation</option>
              <option value="review_required">Review Required</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-border/80 text-xs">
            <span className="text-text-secondary flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-accent-cyan" />
              Active filter criteria applied
            </span>
            <button
              onClick={clearFilters}
              className="text-accent-cyan hover:underline flex items-center gap-1 font-medium"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Table */}
      <DataTable
        columns={columns}
        data={analysesResponse?.data || []}
        loading={isLoading}
        onRowClick={(row) => navigate(`/analyses/${row.id}`)}
        pagination={{
          page,
          pageSize,
          total: analysesResponse?.meta?.total || 0,
          onPageChange: (newPage) => setPage(newPage),
          onPageSizeChange: (newSize) => {
            setPageSize(newSize);
            setPage(1);
          },
        }}
        emptyState={
          <EmptyState
            title="No inspection records found"
            description={
              hasActiveFilters
                ? 'Try modifying your search criteria or clearing filters.'
                : 'No inspections have been uploaded yet.'
            }
            action={
              hasActiveFilters ? (
                <button onClick={clearFilters} className="btn-secondary text-xs">
                  Clear Filters
                </button>
              ) : (
                <button onClick={() => navigate('/analyze')} className="btn-primary text-xs">
                  Upload First Media
                </button>
              )
            }
          />
        }
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Inspection"
        message={`Are you sure you want to delete "${deleteTarget?.original_filename}"? This action cannot be undone.`}
        confirmText="Delete"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
