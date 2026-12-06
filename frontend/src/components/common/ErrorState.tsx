import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Failed to load data',
  message = 'An unexpected error occurred while communicating with the SafetySight AI service.',
  onRetry,
  className = '',
}) => {
  return (
    <div className={`card bg-rose-950/20 border-rose-500/30 flex flex-col items-center justify-center p-8 text-center ${className}`}>
      <div className="p-3 bg-rose-500/10 rounded-full text-accent-red mb-3">
        <AlertCircle className="w-8 h-8" />
      </div>
      <h3 className="text-base font-semibold text-text-primary mb-1">{title}</h3>
      <p className="text-sm text-text-secondary max-w-md mb-4">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="btn-secondary text-sm flex items-center gap-2 hover:border-accent-red/50 hover:text-accent-red"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry Request</span>
        </button>
      )}
    </div>
  );
};
