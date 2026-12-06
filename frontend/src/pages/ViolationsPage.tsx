import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  FileSpreadsheet,
  MessageSquare,
  ShieldAlert,
  X,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { DataTable, Column } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { useFindings, useUpdateFindingStatus } from '../hooks/useFindings';
import { reportsService } from '../services/reportsService';
import { Finding, FindingStatus, Severity } from '../types';
import toast from 'react-hot-toast';

export const ViolationsPage: React.FC = () => {
  // Query Filters State
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [search, setSearch] = useState<string>('');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [status, setStatus] = useState<FindingStatus | ''>('');
  const [category, setCategory] = useState<string>('');

  // Modal / Detail state
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');

  const { data: findingsResponse, isLoading, refetch } = useFindings({
    page,
    page_size: pageSize,
    severity: severity || undefined,
    status: status || undefined,
    category: category || undefined,
    search: search.trim() || undefined,
  });

  const { mutate: updateStatus, isPending: isUpdating } = useUpdateFindingStatus();

  const handleStatusChange = (findingId: string, newStatus: FindingStatus, notes?: string) => {
    updateStatus(
      { id: findingId, status: newStatus, notes },
      {
        onSuccess: (updated) => {
          if (selectedFinding?.id === findingId) {
            setSelectedFinding(updated);
          }
          setReviewNotes('');
        },
      }
    );
  };

  const handleExportCsv = async () => {
    try {
      toast.loading('Exporting violations registry...', { id: 'v-csv' });
      await reportsService.downloadViolationsCsv({
        severity: severity || '',
        status: status || '',
      });
      toast.success('Violations CSV exported', { id: 'v-csv' });
    } catch {
      toast.error('Failed to export CSV', { id: 'v-csv' });
    }
  };

  const clearFilters = () => {
    setSearch('');
    setSeverity('');
    setStatus('');
    setCategory('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || severity || status || category);

  const columns: Column<Finding>[] = [
    {
      header: 'Finding ID',
      accessorKey: 'id',
      cell: (row) => (
        <span className="font-mono text-xs text-accent-cyan">
          {row.id.slice(0, 8)}
        </span>
      ),
    },
    {
      header: 'Category / Rule',
      accessorKey: 'category',
      cell: (row) => (
        <div>
          <span className="text-xs font-semibold text-text-primary capitalize block">
            {row.category}
          </span>
          {row.rule_name && (
            <span className="text-[10px] text-text-secondary truncate max-w-[150px] block">
              {row.rule_name}
            </span>
          )}
        </div>
      ),
    },
    {
      header: 'Severity',
      accessorKey: 'severity',
      sortable: true,
      cell: (row) => <StatusBadge status={row.severity} />,
    },
    {
      header: 'Description',
      accessorKey: 'description',
      cell: (row) => (
        <p className="text-xs text-text-secondary truncate max-w-[280px]">
          {row.description}
        </p>
      ),
    },
    {
      header: 'Evidence Quality',
      accessorKey: 'evidence_quality',
      cell: (row) => (
        <span className="text-[11px] font-medium uppercase text-text-secondary">
          {row.evidence_quality}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: 'Logged At',
      accessorKey: 'created_at',
      sortable: true,
      cell: (row) => (
        <span className="text-xs text-text-secondary whitespace-nowrap">
          {new Date(row.created_at).toLocaleDateString()}
        </span>
      ),
    },
    {
      header: 'Inspection',
      className: 'text-center',
      cell: (row) => (
        <Link
          to={`/analyses/${row.analysis_id}`}
          onClick={(e) => e.stopPropagation()}
          className="p-1.5 rounded text-accent-cyan hover:bg-bg-elevated inline-flex items-center gap-1 text-xs"
          title="Open Source Analysis"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">View</span>
        </Link>
      ),
    },
    {
      header: 'Workflow Actions',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {row.status !== 'confirmed' && (
            <button
              onClick={() => handleStatusChange(row.id, 'confirmed')}
              disabled={isUpdating}
              className="p-1 text-text-secondary hover:text-accent-red hover:bg-accent-red/10 rounded transition-colors text-xs"
              title="Confirm as Valid Infraction"
            >
              <CheckCircle className="w-4 h-4 text-accent-red" />
            </button>
          )}

          {row.status !== 'dismissed' && (
            <button
              onClick={() => handleStatusChange(row.id, 'dismissed')}
              disabled={isUpdating}
              className="p-1 text-text-secondary hover:text-slate-300 hover:bg-bg-elevated rounded transition-colors text-xs"
              title="Dismiss / False Positive"
            >
              <XCircle className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {row.status !== 'resolved' && (
            <button
              onClick={() => handleStatusChange(row.id, 'resolved')}
              disabled={isUpdating}
              className="p-1 text-text-secondary hover:text-accent-green hover:bg-accent-green/10 rounded transition-colors text-xs"
              title="Mark Corrective Action Resolved"
            >
              <CheckCircle className="w-4 h-4 text-accent-green" />
            </button>
          )}

          <button
            onClick={() => setSelectedFinding(row)}
            className="p-1 text-text-secondary hover:text-accent-cyan hover:bg-bg-elevated rounded transition-colors"
            title="Inspect Details & Notes"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Safety Infractions &amp; Violations
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Manage detected PPE violations, triage flagged reviews, and log safety resolutions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="btn-secondary text-xs sm:text-sm flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-accent-green" />
            <span>Export Violations CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search description or rule..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input pl-9 text-xs"
            />
          </div>

          <div>
            <select
              value={severity}
              onChange={(e) => {
                setSeverity(e.target.value as Severity);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as FindingStatus);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All Finding Statuses</option>
              <option value="open">Open</option>
              <option value="under_review">Under Review</option>
              <option value="confirmed">Confirmed</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>

          <div>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="input text-xs"
            >
              <option value="">All PPE Categories</option>
              <option value="hard_hat">Hard Hat / Helmet</option>
              <option value="safety_vest">High-Vis Vest</option>
              <option value="mask">Face Mask / Respirator</option>
              <option value="safety_glasses">Safety Glasses</option>
              <option value="gloves">Protective Gloves</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-border/80 text-xs">
            <span className="text-text-secondary flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-accent-cyan" />
              Filter criteria applied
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
        data={findingsResponse?.data || []}
        loading={isLoading}
        onRowClick={(row) => setSelectedFinding(row)}
        pagination={{
          page,
          pageSize,
          total: findingsResponse?.meta?.total || 0,
          onPageChange: (newPage) => setPage(newPage),
          onPageSizeChange: (newSize) => {
            setPageSize(newSize);
            setPage(1);
          },
        }}
        emptyState={
          <EmptyState
            title="No violations recorded"
            description={
              hasActiveFilters
                ? 'No infractions match current filter criteria.'
                : 'All analyzed media comply with workplace safety rules.'
            }
            action={
              hasActiveFilters ? (
                <button onClick={clearFilters} className="btn-secondary text-xs">
                  Clear Filters
                </button>
              ) : undefined
            }
          />
        }
      />

      {/* Finding Detail / Audit Trail Modal */}
      {selectedFinding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="card-elevated w-full max-w-xl max-h-[90vh] overflow-y-auto border border-border shadow-2xl relative space-y-4">
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs text-accent-cyan">
                    ID: {selectedFinding.id}
                  </span>
                  <StatusBadge status={selectedFinding.severity} size="sm" />
                  <StatusBadge status={selectedFinding.status} size="sm" />
                </div>
                <h3 className="text-lg font-bold text-text-primary capitalize">
                  {selectedFinding.category.replace('_', ' ')} Infraction
                </h3>
              </div>
              <button
                onClick={() => setSelectedFinding(null)}
                className="p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-bg-card"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Description & Action */}
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-bg-card border border-border">
                <span className="font-semibold text-text-secondary uppercase tracking-wider block mb-1">
                  Incident Description:
                </span>
                <p className="text-sm text-text-primary leading-relaxed">
                  {selectedFinding.description}
                </p>
              </div>

              {selectedFinding.recommended_action && (
                <div className="p-3 rounded-lg bg-accent-cyan/10 border border-accent-cyan/20">
                  <span className="font-semibold text-accent-cyan uppercase tracking-wider block mb-1">
                    OSHA / Supervisor Recommended Action:
                  </span>
                  <p className="text-xs text-text-primary leading-relaxed">
                    {selectedFinding.recommended_action}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-2.5 rounded bg-bg-card border border-border">
                  <span className="text-text-secondary block">Evidence Quality</span>
                  <span className="font-bold text-text-primary capitalize">
                    {selectedFinding.evidence_quality}
                  </span>
                </div>
                <div className="p-2.5 rounded bg-bg-card border border-border">
                  <span className="text-text-secondary block">Reported Timestamp</span>
                  <span className="font-medium text-text-primary">
                    {new Date(selectedFinding.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Status Workflow Action Buttons */}
            <div className="space-y-2 pt-2 border-t border-border">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Update Status &amp; Add Supervisor Notes
              </label>

              <textarea
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Add audit justification or corrective action verification note..."
                rows={2}
                className="input text-xs resize-none"
              />

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    handleStatusChange(selectedFinding.id, 'confirmed', reviewNotes)
                  }
                  className="btn-danger text-xs py-1.5"
                >
                  Confirm Infraction
                </button>

                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    handleStatusChange(selectedFinding.id, 'resolved', reviewNotes)
                  }
                  className="btn-primary text-xs py-1.5"
                >
                  Mark Resolved
                </button>

                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    handleStatusChange(selectedFinding.id, 'dismissed', reviewNotes)
                  }
                  className="btn-secondary text-xs py-1.5 text-text-secondary hover:text-text-primary"
                >
                  Dismiss
                </button>

                <Link
                  to={`/analyses/${selectedFinding.analysis_id}`}
                  className="ml-auto text-xs text-accent-cyan hover:underline inline-flex items-center gap-1 font-semibold"
                >
                  <span>Open Full Analysis</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
