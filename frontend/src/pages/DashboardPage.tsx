import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Users,
  FileCheck,
  Image as ImageIcon,
  Video,
  Activity,
  Lightbulb,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { MetricCard } from '../components/common/MetricCard';
import { DateRangePicker } from '../components/common/DateRangePicker';
import { StatusBadge } from '../components/common/StatusBadge';
import { DataTable, Column } from '../components/common/DataTable';
import { ComplianceTrendChart } from '../components/charts/ComplianceTrendChart';
import { ViolationsByCategoryChart } from '../components/charts/ViolationsByCategoryChart';
import { DailyVolumeChart } from '../components/charts/DailyVolumeChart';
import { CompliancePieChart } from '../components/charts/CompliancePieChart';
import { ErrorState } from '../components/common/ErrorState';
import {
  useDashboardSummary,
  useDashboardTrends,
  useViolationsByCategory,
  useRecentActivity,
} from '../hooks/useDashboard';
import { Analysis } from '../types';

export const DashboardPage: React.FC = () => {
  const [days, setDays] = useState<number>(30);
  const navigate = useNavigate();

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useDashboardSummary(days);

  const {
    data: trends,
    isLoading: trendsLoading,
    error: trendsError,
  } = useDashboardTrends(days);

  const {
    data: violationsCategory,
    isLoading: violationsLoading,
    error: violationsError,
  } = useViolationsByCategory(days);

  const {
    data: recentActivity,
    isLoading: activityLoading,
    error: activityError,
    refetch: refetchActivity,
  } = useRecentActivity(10);

  const columns: Column<Analysis>[] = [
    {
      header: 'File Name',
      accessorKey: 'original_filename',
      cell: (row) => (
        <div className="flex items-center gap-2">
          {row.media_type === 'video' ? (
            <Video className="w-4 h-4 text-accent-cyan shrink-0" />
          ) : (
            <ImageIcon className="w-4 h-4 text-accent-green shrink-0" />
          )}
          <span className="font-medium text-text-primary truncate max-w-[180px]">
            {row.original_filename}
          </span>
        </div>
      ),
    },
    {
      header: 'Media Type',
      accessorKey: 'media_type',
      cell: (row) => (
        <span className="capitalize text-xs text-text-secondary">{row.media_type}</span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: 'People',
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
      header: 'Date & Time',
      accessorKey: 'created_at',
      cell: (row) => (
        <span className="text-xs text-text-secondary">
          {row.created_at ? new Date(row.created_at).toLocaleString() : '-'}
        </span>
      ),
    },
  ];

  if (summaryError && !summary) {
    return (
      <div className="py-8">
        <ErrorState
          title="Unable to load dashboard data"
          message="Could not connect to SafetySight AI telemetry API. Ensure the backend server is running."
          onRetry={() => {
            refetchSummary();
            refetchActivity();
          }}
        />
      </div>
    );
  }

  // Derive automated safety insights
  const complianceRate = summary?.compliance_rate ?? 0;
  const violationCount = summary?.violation_count ?? 0;
  const topCategory = violationsCategory && violationsCategory.length > 0 ? violationsCategory[0] : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header: Title + Range Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Safety Monitoring Intelligence
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Continuous PPE compliance audit telemetry across industrial camera feeds and uploads
          </p>
        </div>
        <div className="flex items-center gap-3">
          <DateRangePicker value={days} onChange={setDays} />
          <button
            onClick={() => navigate('/analyze')}
            className="btn-primary text-xs sm:text-sm px-3.5 py-2 shrink-0 shadow-md shadow-accent-cyan/10"
          >
            <span>New Analysis</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>
        </div>
      </div>

      {/* KPI Cards Row (8 Metrics) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          title="Compliance Rate"
          value={summaryLoading ? '...' : `${complianceRate}%`}
          change={complianceRate >= 80 ? 4.2 : -2.5}
          trend={complianceRate >= 80 ? 'up' : 'down'}
          icon={<ShieldCheck className="w-5 h-5" />}
          color={complianceRate >= 85 ? 'green' : complianceRate >= 70 ? 'amber' : 'red'}
          subtitle="Overall Safety Adherence"
          loading={summaryLoading}
        />
        <MetricCard
          title="Violations Detected"
          value={summaryLoading ? '...' : summary?.violation_count ?? 0}
          icon={<ShieldAlert className="w-5 h-5" />}
          color="red"
          subtitle="Non-compliant incidents"
          loading={summaryLoading}
        />
        <MetricCard
          title="Requiring Review"
          value={summaryLoading ? '...' : summary?.analyses_requiring_review ?? summary?.review_required_count ?? 0}
          icon={<AlertTriangle className="w-5 h-5" />}
          color="amber"
          subtitle="Human review flagged"
          loading={summaryLoading}
        />
        <MetricCard
          title="Workers Detected"
          value={summaryLoading ? '...' : summary?.total_people_detected ?? 0}
          icon={<Users className="w-5 h-5" />}
          color="cyan"
          subtitle="Total human detections"
          loading={summaryLoading}
        />
        <MetricCard
          title="Total Inspections"
          value={summaryLoading ? '...' : summary?.total_analyses ?? 0}
          icon={<Activity className="w-5 h-5" />}
          color="blue"
          subtitle="Total media ingested"
          loading={summaryLoading}
        />
        <MetricCard
          title="Compliant Cases"
          value={summaryLoading ? '...' : summary?.compliant_assessments ?? 0}
          icon={<FileCheck className="w-5 h-5" />}
          color="green"
          subtitle="Zero-infraction audits"
          loading={summaryLoading}
        />
        <MetricCard
          title="Images Analyzed"
          value={summaryLoading ? '...' : summary?.images_analyzed ?? 0}
          icon={<ImageIcon className="w-5 h-5" />}
          color="cyan"
          subtitle="Snapshot frames"
          loading={summaryLoading}
        />
        <MetricCard
          title="Videos Analyzed"
          value={summaryLoading ? '...' : summary?.videos_analyzed ?? 0}
          icon={<Video className="w-5 h-5" />}
          color="amber"
          subtitle="Stream recordings"
          loading={summaryLoading}
        />
      </div>

      {/* Milestone 3 Quick Access Banner */}
      <div className="card bg-gradient-to-r from-blue-50 via-white to-slate-50 border border-blue-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-600 text-white">
              Milestone 3 Active
            </span>
            <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
              Multimodal RAG &amp; Agentic Workflows
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Workplace Safety Multimodal Intelligence &amp; LangGraph
          </h3>
          <p className="text-xs text-slate-600">
            Audit workplace images against policy documents, run grounded RAG Q&amp;A, and trigger LangGraph agentic incident workflows.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => navigate('/milestone3/visual-policy')}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            Visual + Policy
          </button>
          <button
            onClick={() => navigate('/milestone3/rag-qa')}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            RAG Q&amp;A
          </button>
          <button
            onClick={() => navigate('/milestone3/workflow')}
            className="btn-primary text-xs px-3.5 py-1.5"
          >
            LangGraph Workflow
          </button>
        </div>
      </div>

      {/* Safety Insights Alert Card (Conditionally shown) */}
      {(violationCount > 0 || topCategory) && (
        <div className="card-elevated border-l-4 border-l-accent-amber p-4 flex items-start gap-3 bg-gradient-to-r from-bg-elevated via-bg-card to-bg-card">
          <div className="p-2 rounded-lg bg-accent-amber/15 text-accent-amber shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-text-primary">
              Automated Safety Advisory &amp; Action Plan
            </h4>
            <p className="mt-1 text-xs text-text-secondary leading-relaxed">
              {topCategory
                ? `The highest frequency of safety infractions involves "${topCategory.category}" (${topCategory.count} violations, ${topCategory.percentage}% of all detected infractions). Consider scheduling a targeted safety briefing for affected work zones.`
                : 'Safety audits indicate steady adherence. Maintain daily checks on high-risk zones.'}
            </p>
          </div>
        </div>
      )}

      {/* Charts Row 1: Compliance Over Time & Violations by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ComplianceTrendChart data={trends || []} loading={trendsLoading} />
        <ViolationsByCategoryChart data={violationsCategory || []} loading={violationsLoading} />
      </div>

      {/* Charts Row 2: Daily Volume & Compliance Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DailyVolumeChart data={trends || []} loading={trendsLoading} />
        <CompliancePieChart summary={summary} loading={summaryLoading} />
      </div>

      {/* Recent Activity Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-text-primary">
              Recent Inspection Activity
            </h3>
            <p className="text-xs text-text-secondary">
              Latest media processed by the vision detection pipeline
            </p>
          </div>
          <button
            onClick={() => navigate('/history')}
            className="text-xs font-semibold text-accent-cyan hover:underline inline-flex items-center gap-1"
          >
            <span>View Full History</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <DataTable
          columns={columns}
          data={recentActivity || []}
          loading={activityLoading}
          onRowClick={(row) => navigate(`/analyses/${row.id}`)}
          emptyState={
            <div className="py-8 text-center text-text-secondary">
              <p className="text-sm">No inspection records found in the system yet.</p>
              <button
                onClick={() => navigate('/analyze')}
                className="btn-primary text-xs mt-3 px-3 py-1.5"
              >
                Upload First Media
              </button>
            </div>
          }
        />
      </div>
    </div>
  );
};
