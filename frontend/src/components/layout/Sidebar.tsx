import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Camera,
  History,
  AlertTriangle,
  BarChart3,
  Settings,
  Shield,
  LogOut,
  User as UserIcon,
  X,
  UploadCloud,
  Folder,
  Sparkles,
  Bot,
  Layers,
  FileSearch,
  ShieldAlert,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const coreNavItems = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Analyze', path: '/analyze', icon: Camera },
    { label: 'History', path: '/history', icon: History },
    { label: 'Violations', path: '/violations', icon: AlertTriangle },
    { label: 'Reports', path: '/reports', icon: BarChart3 },
    { label: 'Doc Upload', path: '/documents/upload', icon: UploadCloud },
    { label: 'Repositories', path: '/documents/repositories', icon: Folder },
    { label: 'Knowledge Base', path: '/knowledge-base', icon: Sparkles },
    { label: 'Settings', path: '/settings', icon: Settings },
  ];

  const aiNavItems = [
    { label: 'AI Safety Investigation', path: '/investigation', icon: ShieldAlert, color: 'text-blue-600' },
    { label: 'LangGraph Workflow', path: '/milestone3/langgraph', icon: Bot, color: 'text-purple-600' },
    { label: 'RAG Policy Assistant', path: '/milestone3/rag-qa', icon: MessageSquare, color: 'text-emerald-600' },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-bg-sidebar shadow-sm transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo / Brand Header */}
        <div className="flex h-16 items-center justify-between px-5 border-b border-border bg-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600 border border-blue-200 shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                Vigilant<span className="text-blue-600 ml-0.5">AI</span>
              </span>
              <p className="text-[10px] font-medium tracking-wide text-slate-500">
                Workplace Safety
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-5 px-3 py-4 overflow-y-auto">

          {/* AI Safety Intelligence Section */}
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                AI Safety
              </span>
              <span className="text-[10px] text-slate-400 font-medium">Intelligence</span>
            </div>
            <div className="space-y-1">
              {aiNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => onClose()}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 font-semibold border-l-4 border-blue-600 shadow-xs'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${item.color}`} />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>

          {/* Core Navigation Items */}
          <div>
            <div className="px-3 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Platform Navigation
              </span>
            </div>
            <div className="space-y-1">
              {coreNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => onClose()}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all duration-150 ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 font-semibold border-l-4 border-blue-600 shadow-xs'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0 text-slate-400" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </nav>

        {/* User Info & Logout Footer */}
        <div className="p-3 border-t border-border bg-slate-50">
          <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-border shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                <UserIcon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {user?.full_name || 'Safety Supervisor'}
                </p>
                <p className="text-[10px] text-slate-500 capitalize truncate">
                  {user?.role || 'Safety Manager'}
                </p>
              </div>
            </div>

            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
              aria-label="Log out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
