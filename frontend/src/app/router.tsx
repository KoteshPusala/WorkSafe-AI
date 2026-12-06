import React from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AppLayout } from '../components/layout/AppLayout';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';
import { DashboardPage } from '../pages/DashboardPage';
import { AnalyzePage } from '../pages/AnalyzePage';
import { AnalysisDetailPage } from '../pages/AnalysisDetailPage';
import { HistoryPage } from '../pages/HistoryPage';
import { ViolationsPage } from '../pages/ViolationsPage';
import { ReportsPage } from '../pages/ReportsPage';
import { SettingsPage } from '../pages/SettingsPage';
import { DocumentUploadPage } from '../pages/DocumentUploadPage';
import { DocumentRepositoriesPage } from '../pages/DocumentRepositoriesPage';
import { KnowledgeBasePage } from '../pages/KnowledgeBasePage';
import { Milestone3Page } from '../pages/Milestone3Page';
import { LangGraphPage } from '../pages/LangGraphPage';
import { RagQAPage } from '../pages/RagQAPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center">
        <LoadingSpinner size="lg" label="Authenticating session credentials..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
};

const PublicOnlyRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center">
        <LoadingSpinner size="lg" label="Checking session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

export const router = createBrowserRouter([
  // Public auth routes (redirect to dashboard if already logged in)
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
    ],
  },
  // Protected application routes
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/analyze', element: <AnalyzePage /> },
          { path: '/analyses/:id', element: <AnalysisDetailPage /> },
          { path: '/history', element: <HistoryPage /> },
          { path: '/violations', element: <ViolationsPage /> },
          { path: '/reports', element: <ReportsPage /> },
          { path: '/documents/upload', element: <DocumentUploadPage /> },
          { path: '/documents/repositories', element: <DocumentRepositoriesPage /> },
          { path: '/knowledge-base', element: <KnowledgeBasePage /> },
          // Unified AI Safety Investigation (Milestone 3 main page)
          { path: '/investigation', element: <Milestone3Page /> },
          // Dedicated LangGraph page
          { path: '/milestone3/langgraph', element: <LangGraphPage /> },
          // Dedicated RAG Q&A page
          { path: '/milestone3/rag-qa', element: <RagQAPage /> },
          // Legacy milestone3 fallbacks
          { path: '/milestone3', element: <Milestone3Page /> },
          { path: '/milestone3/investigation', element: <Milestone3Page /> },
          { path: '/milestone3/visual-policy', element: <Milestone3Page /> },
          { path: '/milestone3/workflow', element: <LangGraphPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
  // 404 Fallback
  {
    path: '*',
    element: <NotFoundPage />,
  },
]);
