import React from 'react';
import {
  CheckCircle,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Loader2,
  XCircle,
  HelpCircle,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';

export type AnyStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'completed_with_warnings'
  | 'compliant'
  | 'violation'
  | 'review_required'
  | 'not_applicable'
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'info'
  | 'open'
  | 'under_review'
  | 'confirmed'
  | 'dismissed'
  | 'resolved'
  | string;

interface StatusBadgeProps {
  status: AnyStatus;
  size?: 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm', className = '' }) => {
  const normalized = (status || '').toLowerCase().replace(/\s+/g, '_');
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm font-medium';

  switch (normalized) {
    case 'compliant':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-emerald-500/10 text-[#10B981] border border-[#10B981]/30 ${sizeClasses} ${className}`}>
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Compliant</span>
        </span>
      );

    case 'violation':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-rose-500/10 text-[#EF4444] border border-[#EF4444]/30 ${sizeClasses} ${className}`}>
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Violation</span>
        </span>
      );

    case 'review_required':
    case 'under_review':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-amber-500/10 text-[#F59E0B] border border-[#F59E0B]/30 ${sizeClasses} ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{normalized === 'under_review' ? 'Under Review' : 'Review Required'}</span>
        </span>
      );

    case 'completed':
    case 'resolved':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-emerald-500/10 text-[#10B981] border border-[#10B981]/30 ${sizeClasses} ${className}`}>
          <CheckCircle className="w-3.5 h-3.5" />
          <span className="capitalize">{normalized}</span>
        </span>
      );

    case 'completed_with_warnings':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-amber-500/10 text-[#F59E0B] border border-[#F59E0B]/30 ${sizeClasses} ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Warnings</span>
        </span>
      );

    case 'processing':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-cyan-500/10 text-[#00E5FF] border border-[#00E5FF]/30 ${sizeClasses} ${className}`}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Processing</span>
        </span>
      );

    case 'queued':
    case 'pending':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-slate-500/10 text-[#91A4BA] border border-[#91A4BA]/30 ${sizeClasses} ${className}`}>
          <Clock className="w-3.5 h-3.5" />
          <span className="capitalize">{normalized}</span>
        </span>
      );

    case 'failed':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-rose-500/10 text-[#EF4444] border border-[#EF4444]/30 ${sizeClasses} ${className}`}>
          <XCircle className="w-3.5 h-3.5" />
          <span>Failed</span>
        </span>
      );

    case 'critical':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold bg-rose-950/60 text-red-400 border border-red-500/50 uppercase tracking-wider text-[10px] ${sizeClasses} ${className}`}>
          <AlertOctagon className="w-3.5 h-3.5" />
          <span>Critical</span>
        </span>
      );

    case 'high':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-rose-500/10 text-[#EF4444] border border-[#EF4444]/30 ${sizeClasses} ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>High</span>
        </span>
      );

    case 'medium':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-amber-500/10 text-[#F59E0B] border border-[#F59E0B]/30 ${sizeClasses} ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Medium</span>
        </span>
      );

    case 'low':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-blue-500/10 text-blue-400 border border-blue-400/30 ${sizeClasses} ${className}`}>
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Low</span>
        </span>
      );

    case 'info':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-slate-500/10 text-slate-300 border border-slate-500/30 ${sizeClasses} ${className}`}>
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Info</span>
        </span>
      );

    case 'open':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-rose-500/10 text-[#EF4444] border border-[#EF4444]/30 ${sizeClasses} ${className}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Open</span>
        </span>
      );

    case 'confirmed':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-red-500/20 text-red-300 border border-red-400/30 ${sizeClasses} ${className}`}>
          <CheckCircle className="w-3.5 h-3.5" />
          <span>Confirmed</span>
        </span>
      );

    case 'dismissed':
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-slate-700/30 text-slate-400 border border-slate-600/30 ${sizeClasses} ${className}`}>
          <XCircle className="w-3.5 h-3.5" />
          <span>Dismissed</span>
        </span>
      );

    default:
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-full font-medium bg-slate-500/10 text-[#91A4BA] border border-[#1D344A] ${sizeClasses} ${className}`}>
          <span className="capitalize">{status ? status.replace(/_/g, ' ') : 'Unknown'}</span>
        </span>
      );
  }
};
