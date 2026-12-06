import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: number;
  trend?: 'up' | 'down' | 'neutral';
  icon: React.ReactNode;
  color?: 'cyan' | 'green' | 'amber' | 'red' | 'blue';
  subtitle?: string;
  loading?: boolean;
}

const colorMap = {
  cyan: {
    border: 'border-t-sky-500',
    iconBg: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  green: {
    border: 'border-t-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  amber: {
    border: 'border-t-amber-500',
    iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  red: {
    border: 'border-t-red-500',
    iconBg: 'bg-red-50 text-red-700 border border-red-200',
  },
  blue: {
    border: 'border-t-blue-500',
    iconBg: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  change,
  trend,
  icon,
  color = 'cyan',
  subtitle,
  loading = false,
}) => {
  const scheme = colorMap[color] || colorMap.cyan;

  if (loading) {
    return (
      <div className="card border-t-[3px] border-t-transparent animate-pulse flex flex-col justify-between h-[124px]">
        <div className="flex items-center justify-between">
          <div className="h-4 w-24 bg-slate-200 rounded"></div>
          <div className="h-9 w-9 bg-slate-200 rounded-lg"></div>
        </div>
        <div className="h-8 w-24 bg-slate-200 rounded mt-2"></div>
        <div className="h-3 w-16 bg-slate-200 rounded mt-2"></div>
      </div>
    );
  }

  return (
    <div
      className={`card border-t-[3px] ${scheme.border} relative overflow-hidden transition-all duration-300 hover:border-slate-300 hover:-translate-y-0.5 hover:shadow-md`}
    >
      <div className="flex items-start justify-between">
        <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          {title}
        </div>
        <div className={`p-2 rounded-lg ${scheme.iconBg}`}>
          {icon}
        </div>
      </div>

      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-mono">
          {value}
        </span>
      </div>

      {(change !== undefined || subtitle) && (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          {change !== undefined && (
            <span
              className={`inline-flex items-center font-medium ${
                change > 0
                  ? trend === 'down'
                    ? 'text-red-600'
                    : 'text-emerald-600'
                  : change < 0
                  ? trend === 'down'
                    ? 'text-emerald-600'
                    : 'text-red-600'
                  : 'text-text-secondary'
              }`}
            >
              {change > 0 ? (
                <TrendingUp className="w-3.5 h-3.5 mr-0.5" />
              ) : change < 0 ? (
                <TrendingDown className="w-3.5 h-3.5 mr-0.5" />
              ) : (
                <Minus className="w-3.5 h-3.5 mr-0.5" />
              )}
              {change > 0 ? `+${change}%` : `${change}%`}
            </span>
          )}
          {subtitle && <span className="text-text-secondary truncate">{subtitle}</span>}
        </div>
      )}
    </div>
  );
};
