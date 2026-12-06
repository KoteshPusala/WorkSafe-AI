import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Home } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center p-6 text-center">
      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-accent-red mb-4">
        <ShieldAlert className="w-12 h-12" />
      </div>
      <h1 className="text-3xl font-extrabold text-text-primary tracking-tight">404 - Page Not Found</h1>
      <p className="mt-2 text-sm text-text-secondary max-w-sm">
        The requested workplace safety route does not exist or has been relocated.
      </p>
      <Link to="/dashboard" className="btn-primary mt-6 inline-flex items-center gap-2 text-xs">
        <Home className="w-4 h-4" />
        <span>Return to Dashboard</span>
      </Link>
    </div>
  );
};
