import React from 'react';
import { Calendar } from 'lucide-react';

interface DateRangePickerProps {
  value: number;
  onChange: (days: number) => void;
  className?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const options = [
    { label: 'Last 7 Days', days: 7 },
    { label: 'Last 30 Days', days: 30 },
    { label: 'Last 90 Days', days: 90 },
  ];

  return (
    <div className={`inline-flex items-center gap-1 bg-bg-elevated p-1 rounded-lg border border-border ${className}`}>
      <div className="flex items-center px-2 py-1 text-xs text-text-secondary border-r border-border mr-1">
        <Calendar className="w-3.5 h-3.5 mr-1.5 text-accent-cyan" />
        <span>Range</span>
      </div>
      {options.map((opt) => (
        <button
          key={opt.days}
          type="button"
          onClick={() => onChange(opt.days)}
          className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors ${
            value === opt.days
              ? 'bg-accent-cyan text-bg-primary shadow-sm font-semibold'
              : 'text-text-secondary hover:text-text-primary hover:bg-bg-card'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};
