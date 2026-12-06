import React from 'react';

interface SkeletonCardProps {
  lines?: number;
  className?: string;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({ lines = 3, className = '' }) => {
  return (
    <div className={`card animate-pulse space-y-3 ${className}`}>
      <div className="h-5 bg-bg-elevated rounded w-1/3"></div>
      <div className="space-y-2">
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className="h-3 bg-bg-elevated rounded"
            style={{ width: `${100 - i * 15}%` }}
          ></div>
        ))}
      </div>
    </div>
  );
};
