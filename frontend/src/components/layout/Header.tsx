import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Menu, ShieldCheck, ChevronRight, Activity } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { settingsService } from '../../services/settingsService';
import { useAuth } from '../../hooks/useAuth';

interface HeaderProps {
  onToggleSidebar: () => void;
}

const routeTitles: Record<string, string> = {
  '/dashboard': 'Dashboard Overview',
  '/analyze': 'Safety Inspection & Analysis',
  '/history': 'Inspection History',
  '/violations': 'Safety Violations & Incidents',
  '/reports': 'Safety & Compliance Reports',
  '/documents/upload': 'Document Ingestion & Validation Pipeline',
  '/documents/repositories': 'Enterprise Document Repositories',
  '/knowledge-base': 'Searchable Knowledge Base & Safety Q&A',
  '/settings': 'System & Safety Rules Configuration',
  '/milestone3': 'Milestone 3: Multimodal RAG & Agentic Workflows',
  '/milestone3/visual-policy': 'Visual Intelligence + Document Retrieval',
  '/milestone3/rag-qa': 'RAG-Based Question Answering',
  '/milestone3/workflow': 'LangGraph-Based Agentic Safety Workflow',
};

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const location = useLocation();
  const { user } = useAuth();

  const { data: modelHealth } = useQuery({
    queryKey: ['model-health'],
    queryFn: () => settingsService.getModelHealth(),
    staleTime: 60000,
    retry: 1,
  });

  const getBreadcrumbs = () => {
    const segments = location.pathname.split('/').filter(Boolean);
    if (segments.length === 0) return [{ label: 'Dashboard', path: '/dashboard' }];

    return segments.map((seg, idx) => {
      const path = '/' + segments.slice(0, idx + 1).join('/');
      let label = seg.charAt(0).toUpperCase() + seg.slice(1);
      if (seg === 'analyses') label = 'Analysis Detail';
      if (seg === 'milestone3') label = 'Milestone 3';
      if (seg === 'visual-policy') label = 'Visual Retrieval';
      if (seg === 'rag-qa') label = 'RAG Safety Q&A';
      if (seg === 'workflow') label = 'LangGraph Workflow';
      return { label, path };
    });
  };

  const breadcrumbs = getBreadcrumbs();
  const currentTitle = routeTitles[location.pathname] || breadcrumbs[breadcrumbs.length - 1]?.label || 'VigilantAI';

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-white/95 px-4 md:px-6 backdrop-blur shadow-xs">
      {/* Left side: Hamburger + Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 lg:hidden"
          aria-label="Toggle navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex flex-col">
          <nav className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/dashboard" className="hover:text-blue-600 transition-colors">
              VigilantAI Safety
            </Link>
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.path}>
                <ChevronRight className="w-3 h-3 text-slate-400" />
                <span
                  className={
                    idx === breadcrumbs.length - 1
                      ? 'text-blue-700 font-semibold'
                      : 'hover:text-slate-800 transition-colors'
                  }
                >
                  {crumb.label}
                </span>
              </React.Fragment>
            ))}
          </nav>
          <h1 className="text-base font-bold text-slate-900 truncate">
            {currentTitle}
          </h1>
        </div>
      </div>

      {/* Right side: Model status + Notifications + Org badge */}
      <div className="flex items-center gap-3">
        {/* Model Health / AI Engine Indicator */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 text-xs">
          <div className="relative flex h-2 w-2">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                modelHealth?.status === 'available'
                  ? 'bg-emerald-500'
                  : modelHealth?.status === 'demo_mode'
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                modelHealth?.status === 'available'
                  ? 'bg-emerald-600'
                  : modelHealth?.status === 'demo_mode'
                  ? 'bg-amber-600'
                  : 'bg-red-600'
              }`}
            />
          </div>
          <span className="text-slate-600 font-medium">
            AI Engine:{' '}
            <strong className="text-slate-800">
              {modelHealth?.status === 'available' ? 'YOLOv8 Active' : 'Online'}
            </strong>
          </span>
        </div>

        {/* User Org badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 font-medium">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <span className="hidden sm:inline">Protected Environment</span>
        </div>
      </div>
    </header>
  );
};
