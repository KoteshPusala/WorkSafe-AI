import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  Building,
  ShieldCheck,
  ShieldAlert,
  Users,
  Activity,
  FileSpreadsheet,
  FileText,
} from 'lucide-react';
import { DateRangePicker } from '../components/common/DateRangePicker';
import { MetricCard } from '../components/common/MetricCard';
import { ComplianceTrendChart } from '../components/charts/ComplianceTrendChart';
import { ViolationsByCategoryChart } from '../components/charts/ViolationsByCategoryChart';
import { DailyVolumeChart } from '../components/charts/DailyVolumeChart';
import { CompliancePieChart } from '../components/charts/CompliancePieChart';
import {
  useDashboardSummary,
  useDashboardTrends,
  useViolationsByCategory,
} from '../hooks/useDashboard';
import { useQuery } from '@tanstack/react-query';
import { settingsService } from '../services/settingsService';
import { reportsService } from '../services/reportsService';
import toast from 'react-hot-toast';

export const ReportsPage: React.FC = () => {
  const [days, setDays] = useState<number>(30);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');

  const { data: summary, isLoading: summaryLoading } = useDashboardSummary(days);
  const { data: trends, isLoading: trendsLoading } = useDashboardTrends(days);
  const { data: violationsCategory, isLoading: violationsLoading } = useViolationsByCategory(days);

  const { data: sites } = useQuery({
    queryKey: ['settings-sites'],
    queryFn: () => settingsService.getSites(),
  });

  const handleExportCsv = async () => {
    try {
      toast.loading('Generating safety metrics CSV...', { id: 'rep-csv' });
      await reportsService.downloadViolationsCsv({
        days: days.toString(),
        site_id: selectedSiteId,
      });
      toast.success('Report CSV exported successfully', { id: 'rep-csv' });
    } catch {
      toast.error('Failed to export CSV', { id: 'rep-csv' });
    }
  };

  const handleExportPdf = async () => {
    try {
      toast.loading('Compiling Executive Safety Summary PDF...', { id: 'rep-pdf' });
      await reportsService.downloadComprehensivePdf({
        days,
        site_id: selectedSiteId || undefined,
      });
      toast.success('Executive PDF exported successfully', { id: 'rep-pdf' });
    } catch {
      toast.error('Failed to compile PDF report', { id: 'rep-pdf' });
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Safety Compliance Intelligence &amp; Reports
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Enterprise analytics, audit metrics, and compliance logs across monitored workspaces
          </p>
        </div>

        {/* Global Toolbar: Range + Site + Export Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <DateRangePicker value={days} onChange={setDays} />

          <select
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="input text-xs w-auto min-w-[160px]"
          >
            <option value="">All Worksite Zones</option>
            {sites?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportPdf}
            className="btn-primary text-xs flex items-center gap-1.5 shadow-md shadow-accent-cyan/15"
          >
            <FileText className="w-4 h-4" />
            <span>Export Executive PDF</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="btn-secondary text-xs flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-accent-green" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Overview Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          title="Audit Compliance Rate"
          value={summaryLoading ? '...' : `${summary?.compliance_rate ?? 0}%`}
          icon={<ShieldCheck className="w-5 h-5" />}
          color="cyan"
          subtitle="Overall Safety Adherence"
          loading={summaryLoading}
        />
        <MetricCard
          title="Identified Infractions"
          value={summaryLoading ? '...' : summary?.violation_count ?? 0}
          icon={<ShieldAlert className="w-5 h-5" />}
          color="red"
          subtitle="Non-compliant incidents"
          loading={summaryLoading}
        />
        <MetricCard
          title="Personnel Scanned"
          value={summaryLoading ? '...' : summary?.total_people_detected ?? 0}
          icon={<Users className="w-5 h-5" />}
          color="green"
          subtitle="Total worker instances"
          loading={summaryLoading}
        />
        <MetricCard
          title="Total Audits Logged"
          value={summaryLoading ? '...' : summary?.total_analyses ?? 0}
          icon={<Activity className="w-5 h-5" />}
          color="amber"
          subtitle="Analyzed media assets"
          loading={summaryLoading}
        />
      </div>

      {/* Analytical Charts Row 1: Compliance Over Time & Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ComplianceTrendChart data={trends || []} loading={trendsLoading} />
        <ViolationsByCategoryChart data={violationsCategory || []} loading={violationsLoading} />
      </div>

      {/* Analytical Charts Row 2: Daily Inspection Volume & Ratio Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DailyVolumeChart data={trends || []} loading={trendsLoading} />
        <CompliancePieChart summary={summary} loading={summaryLoading} />
      </div>

      {/* Executive Summary Card */}
      <div className="card space-y-3 p-5">
        <h3 className="text-base font-semibold text-text-primary flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-accent-cyan" />
          <span>Executive Compliance Summary &amp; OSHA Governance</span>
        </h3>
        <p className="text-xs text-text-secondary leading-relaxed">
          The SafetySight AI telemetry captures high-frequency computer vision assessments from
          designated work areas. Current metrics demonstrate an overall compliance rate of{' '}
          <strong className="text-accent-cyan">{summary?.compliance_rate ?? 0}%</strong> across{' '}
          {summary?.total_analyses ?? 0} recorded audits. Sites requiring supervisory focus can be
          isolated using the site filter above, and historical incident logs can be downloaded for
          insurance and workplace safety certification.
        </p>
      </div>
    </div>
  );
};
