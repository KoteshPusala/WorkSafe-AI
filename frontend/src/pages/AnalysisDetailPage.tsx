import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Download,
  RotateCw,
  Trash2,
  Cpu,
  Layers,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Film,
  Image as ImageIcon,
  CheckCircle2,
  Sliders,
  Info,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorState } from '../components/common/ErrorState';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import {
  useAnalysis,
  useDetections,
  useAnalysisFindings,
  useRetryAnalysis,
  useDeleteAnalysis,
} from '../hooks/useAnalysis';
import { analysisService } from '../services/analysisService';
import { reportsService } from '../services/reportsService';
import toast from 'react-hot-toast';

export const AnalysisDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [activeMediaView, setActiveMediaView] = useState<'annotated' | 'original'>('annotated');
  const [currentFrameIndex, setCurrentFrameIndex] = useState<number>(0);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState<boolean>(false);
  const [mediaNaturalSize, setMediaNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const {
    data: analysis,
    isLoading: analysisLoading,
    error: analysisError,
    refetch,
  } = useAnalysis(id || '', { enablePolling: true });

  const isRunning = !!analysis && ['pending', 'queued', 'processing'].includes(analysis.status);

  const { data: detections, isLoading: detectionsLoading, refetch: refetchDetections } = useDetections(
    id || '',
    analysis?.media_type === 'video' ? currentFrameIndex : undefined,
    isRunning
  );

  const { data: findings, isLoading: findingsLoading, refetch: refetchFindings } = useAnalysisFindings(
    id || '',
    isRunning
  );

  // Sync detections and findings immediately upon inspection completion
  useEffect(() => {
    if (analysis?.status && !isRunning) {
      refetchDetections();
      refetchFindings();
    }
  }, [analysis?.status, isRunning, refetchDetections, refetchFindings]);

  const { mutate: retryAnalysis, isPending: isRetrying } = useRetryAnalysis();
  const { mutate: deleteAnalysis, isPending: isDeleting } = useDeleteAnalysis();

  if (analysisLoading) {
    return (
      <div className="py-20 flex justify-center">
        <LoadingSpinner size="lg" label="Retrieving safety analysis and vision metadata..." />
      </div>
    );
  }

  if (analysisError || !analysis) {
    return (
      <div className="py-8">
        <ErrorState
          title="Inspection Not Found"
          message="Could not find the requested analysis audit. It may have been removed or ID is invalid."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const isVideo = analysis.media_type === 'video';
  const totalFrames = analysis.frames_processed || 1;

  // Fallback demo/sample media image if not served by backend media stream
  const mediaUrl =
    activeMediaView === 'annotated'
      ? analysis.annotated_media_url || analysisService.getEvidenceUrl(analysis.id, 'annotated')
      : analysis.original_media_url || analysisService.getEvidenceUrl(analysis.id, 'original');

  const handleDownloadReport = async (type: 'pdf' | 'csv') => {
    try {
      if (type === 'pdf') {
        toast.loading('Generating safety PDF audit report...', { id: 'report' });
        await reportsService.downloadAnalysisPdf(analysis.id);
        toast.success('PDF report downloaded', { id: 'report' });
      } else {
        toast.loading('Exporting analysis CSV...', { id: 'report' });
        await reportsService.downloadAnalysisCsv(analysis.id);
        toast.success('CSV report downloaded', { id: 'report' });
      }
    } catch {
      toast.error(`Failed to export ${type.toUpperCase()}`, { id: 'report' });
    }
  };

  const handleDownloadMedia = () => {
    const link = document.createElement('a');
    link.href = mediaUrl;
    link.target = '_blank';
    link.download = `${activeMediaView}_${analysis.original_filename}`;
    link.click();
  };

  const handleDelete = () => {
    deleteAnalysis(analysis.id, {
      onSuccess: () => {
        setIsDeleteDialogOpen(false);
        navigate('/history');
      },
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/history"
              className="text-xs text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Inspection History</span>
            </Link>
            <span className="text-text-secondary text-xs">•</span>
            <span className="text-xs text-accent-cyan font-mono">ID: {analysis.id.slice(0, 8)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-text-primary">
              {analysis.original_filename}
            </h2>
            <StatusBadge status={analysis.status} size="md" />
            {analysis.compliance_status && (
              <StatusBadge status={analysis.compliance_status} size="md" />
            )}
          </div>
          <p className="text-xs text-text-secondary mt-1">
            Submitted {new Date(analysis.created_at).toLocaleString()} • Site:{' '}
            <span className="text-text-primary font-medium">{analysis.site?.name || 'Default Zone'}</span>
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {analysis.status === 'failed' && (
            <button
              onClick={() => retryAnalysis(analysis.id)}
              disabled={isRetrying}
              className="btn-secondary text-xs py-2"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              <span>Retry Analysis</span>
            </button>
          )}

          <div className="flex items-center gap-1 bg-bg-card p-1 rounded-lg border border-border">
            <button
              onClick={() => handleDownloadReport('pdf')}
              className="px-2.5 py-1.5 text-xs text-text-secondary hover:text-text-primary hover:bg-bg-elevated rounded flex items-center gap-1.5 transition-colors"
              title="Download PDF Safety Report"
            >
              <Download className="w-3.5 h-3.5 text-accent-cyan" />
              <span>PDF Audit</span>
            </button>
            <button
              onClick={() => handleDownloadReport('csv')}
              className="px-2.5 py-1.5 text-xs text-text-secondary hover:text-text-primary hover:bg-bg-elevated rounded flex items-center gap-1.5 transition-colors"
              title="Download CSV Incident Data"
            >
              <Download className="w-3.5 h-3.5 text-accent-green" />
              <span>CSV</span>
            </button>
          </div>

          <button
            onClick={() => setIsDeleteDialogOpen(true)}
            className="p-2 text-text-secondary hover:text-accent-red hover:bg-accent-red/10 border border-border rounded-lg transition-colors"
            title="Delete this analysis"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Grid: Left Evidence View (60%) + Right Panels (40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Visual Evidence Inspection */}
        <div className="lg:col-span-7 space-y-4">
          <div className="card flex flex-col overflow-hidden">
            {/* Visual View Switcher Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Evidence Viewer:
                </span>
                <div className="inline-flex bg-bg-elevated p-0.5 rounded-lg border border-border text-xs">
                  <button
                    onClick={() => setActiveMediaView('annotated')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      activeMediaView === 'annotated'
                        ? 'bg-accent-cyan text-bg-primary font-bold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    AI Annotated
                  </button>
                  <button
                    onClick={() => setActiveMediaView('original')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      activeMediaView === 'original'
                        ? 'bg-accent-cyan text-bg-primary font-bold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Original Media
                  </button>
                </div>
              </div>

              <button
                onClick={handleDownloadMedia}
                className="text-xs text-text-secondary hover:text-accent-cyan flex items-center gap-1"
                title="Download current media image"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save Media</span>
              </button>
            </div>

            {/* Media Image / Video Area */}
            <div className="relative min-h-[380px] bg-bg-sidebar rounded-lg flex flex-col items-center justify-center p-2 my-3 overflow-hidden border border-border/60">
              {isRunning ? (
                <div className="flex flex-col items-center justify-center p-8 text-center space-y-3">
                  <LoadingSpinner size="lg" />
                  <p className="text-sm font-semibold text-text-primary">
                    AI Vision Model Inference in Progress
                  </p>
                  <p className="text-xs text-text-secondary max-w-sm">
                    Detecting workers, scanning for hardhats, vests, eye protection, and evaluating OSHA
                    safety rules...
                  </p>
                </div>
              ) : isVideo && activeMediaView === 'original' ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <video
                    src={mediaUrl}
                    controls
                    className="max-h-[460px] w-auto max-w-full rounded object-contain block mx-auto shadow-md"
                  />
                </div>
              ) : (
                <div className="relative w-full h-full flex items-center justify-center">
                  <div className="relative inline-block max-h-[460px] max-w-full">
                    <img
                      src={mediaUrl}
                      alt={`${activeMediaView} safety inspection`}
                      className="max-h-[460px] w-auto max-w-full rounded object-contain block mx-auto"
                      onLoad={(e) => {
                        setMediaNaturalSize({
                          w: e.currentTarget.naturalWidth,
                          h: e.currentTarget.naturalHeight,
                        });
                      }}
                      onError={(e) => {
                        const target = e.currentTarget;
                        target.style.display = 'none';
                        const parent = target.parentElement;
                        if (parent && !parent.querySelector('.fallback-placeholder')) {
                          const div = document.createElement('div');
                          div.className =
                            'fallback-placeholder p-8 flex flex-col items-center justify-center text-center text-text-secondary';
                          div.innerHTML = `
                            <div class="w-16 h-16 rounded-2xl bg-[#10243A] border border-[#1D344A] flex items-center justify-center text-[#35C6E8] mb-3">
                              <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
                            </div>
                            <span class="text-sm font-semibold text-text-primary">Inspected Media Evidence Frame</span>
                            <span class="text-xs text-[#91A4BA] mt-1">${analysis.original_filename} • ${analysis.media_type.toUpperCase()}</span>
                          `;
                          parent.appendChild(div);
                        }
                      }}
                    />

                    {/* SVG Bounding Box Overlay for AI Annotated View */}
                    {activeMediaView === 'annotated' && mediaNaturalSize && detections && detections.length > 0 && (
                      <svg
                        className="absolute inset-0 w-full h-full pointer-events-none"
                        viewBox={`0 0 ${mediaNaturalSize.w} ${mediaNaturalSize.h}`}
                        preserveAspectRatio="xMidYMid meet"
                      >
                        {detections.map((det, idx) => {
                          const c = (det.canonical_class || det.class_name).toLowerCase();
                          const bw = Math.max(0, det.bbox_x2 - det.bbox_x1);
                          const bh = Math.max(0, det.bbox_y2 - det.bbox_y1);

                          let strokeColor = '#35C6E8';
                          let fillColor = 'rgba(53, 198, 232, 0.12)';
                          let badgeBg = '#35C6E8';
                          let labelText = `${det.canonical_class.toUpperCase()} ${Math.round(det.confidence * 100)}%`;

                          if (c === 'person') {
                            // Find findings related to this worker
                            const workerFindings = findings?.filter(
                              (f) =>
                                (f as any).associated_person_index === idx ||
                                (f as any).detection_id === det.id ||
                                (f.category && ['helmet', 'safety_vest'].includes(f.category))
                            );
                            const hasViolation = workerFindings?.some(
                              (f) => (f as any).assessment_status === 'VIOLATION' || f.severity === 'critical' || f.severity === 'high'
                            );
                            const hasReview = workerFindings?.some(
                              (f) => (f as any).assessment_status === 'REVIEW_REQUIRED'
                            );

                            if (hasViolation) {
                              strokeColor = '#F05B65';
                              fillColor = 'rgba(240, 91, 101, 0.15)';
                              badgeBg = '#F05B65';
                              const topViol = workerFindings?.find((f) => (f as any).assessment_status === 'VIOLATION') || workerFindings?.[0];
                              const catName = topViol?.category ? topViol.category.toUpperCase().replace('_', ' ') : 'PPE';
                              labelText = `NO ${catName} | VIOLATION ${Math.round(det.confidence * 100)}%`;
                            } else if (hasReview) {
                              strokeColor = '#F4B740';
                              fillColor = 'rgba(244, 183, 64, 0.15)';
                              badgeBg = '#F4B740';
                              labelText = `WORKER | REVIEW REQUIRED ${Math.round(det.confidence * 100)}%`;
                            } else {
                              strokeColor = '#25C58A';
                              fillColor = 'rgba(37, 197, 138, 0.15)';
                              badgeBg = '#25C58A';
                              labelText = `WORKER | PPE COMPLIANT ${Math.round(det.confidence * 100)}%`;
                            }
                          } else if (c.startsWith('no_')) {
                            strokeColor = '#F05B65';
                            fillColor = 'rgba(240, 91, 101, 0.18)';
                            badgeBg = '#F05B65';
                            const itemName = c.replace('no_', '').toUpperCase().replace('_', ' ');
                            labelText = `NO ${itemName} | VIOLATION ${Math.round(det.confidence * 100)}%`;
                          } else if (['helmet', 'safety_vest', 'goggles', 'gloves', 'safety_boots', 'respirator'].includes(c)) {
                            strokeColor = '#25C58A';
                            fillColor = 'rgba(37, 197, 138, 0.15)';
                            badgeBg = '#25C58A';
                            const itemName = c.toUpperCase().replace('_', ' ');
                            labelText = `${itemName} | DETECTED ${Math.round(det.confidence * 100)}%`;
                          }

                          const fontSize = Math.max(12, Math.min(22, Math.round(mediaNaturalSize.w * 0.016)));
                          const padX = Math.round(fontSize * 0.5);
                          const padY = Math.round(fontSize * 0.3);
                          const pillH = fontSize + padY * 2;
                          const pillW = labelText.length * (fontSize * 0.58) + padX * 2;
                          const pillY = Math.max(0, det.bbox_y1 - pillH);

                          return (
                            <g key={det.id || idx}>
                              {/* Bounding box outline */}
                              <rect
                                x={det.bbox_x1}
                                y={det.bbox_y1}
                                width={bw}
                                height={bh}
                                fill={fillColor}
                                stroke={strokeColor}
                                strokeWidth={Math.max(2, Math.round(mediaNaturalSize.w * 0.0032))}
                                rx={2}
                              />
                              {/* Label pill background */}
                              <rect
                                x={det.bbox_x1}
                                y={pillY}
                                width={pillW}
                                height={pillH}
                                fill={badgeBg}
                                rx={3}
                              />
                              {/* Label text */}
                              <text
                                x={det.bbox_x1 + padX}
                                y={pillY + fontSize + padY * 0.25}
                                fill="#FFFFFF"
                                fontSize={fontSize}
                                fontWeight="700"
                                fontFamily="system-ui, -apple-system, sans-serif"
                                letterSpacing="0.4px"
                              >
                                {labelText}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>
                </div>
              )}

              {/* Bounding Box Visual Legend */}
              <div className="w-full flex flex-wrap items-center justify-between gap-3 px-3 py-2 bg-bg-elevated/70 border-t border-border/70 text-xs mt-2">
                <div className="flex items-center gap-3">
                  <span className="text-text-secondary font-semibold text-[11px] uppercase tracking-wider">
                    Legend:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-accent-green inline-block border border-accent-green/80" />
                    <span className="text-text-primary font-medium text-[11px]">Compliant</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-accent-red inline-block border border-accent-red/80" />
                    <span className="text-text-primary font-medium text-[11px]">Safety Violation</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-accent-amber inline-block border border-accent-amber/80" />
                    <span className="text-text-secondary font-medium text-[11px]">Review Required</span>
                  </div>
                </div>
                <span className="text-[11px] text-text-secondary font-mono">
                  {activeMediaView === 'annotated' ? `${detections?.length || 0} localized entities` : 'Original Stream'}
                </span>
              </div>
            </div>

            {/* Video Frame Selector / Timeline Controls */}
            {isVideo && totalFrames > 1 && (
              <div className="pt-3 border-t border-border flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentFrameIndex <= 0}
                  onClick={() => setCurrentFrameIndex((prev) => Math.max(0, prev - 1))}
                  className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-bg-elevated disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center gap-3">
                  <span className="text-xs text-text-secondary shrink-0">
                    Frame {currentFrameIndex + 1} of {totalFrames}
                  </span>
                  <input
                    type="range"
                    min="0"
                    max={totalFrames - 1}
                    value={currentFrameIndex}
                    onChange={(e) => setCurrentFrameIndex(parseInt(e.target.value, 10))}
                    className="w-full accent-[#35C6E8] cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  disabled={currentFrameIndex >= totalFrames - 1}
                  onClick={() => setCurrentFrameIndex((prev) => Math.min(totalFrames - 1, prev + 1))}
                  className="p-1.5 rounded-lg border border-border text-text-secondary hover:text-text-primary hover:bg-bg-elevated disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Detections Box for Current Frame */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Layers className="w-4 h-4 text-accent-cyan" />
                <span>Object Detections in Scene</span>
              </h3>
              <span className="text-xs text-text-secondary">
                {detections ? `${detections.length} objects localized` : 'Loading detections...'}
              </span>
            </div>

            {detectionsLoading ? (
              <div className="py-4">
                <LoadingSpinner size="sm" />
              </div>
            ) : !detections || detections.length === 0 ? (
              <p className="text-xs text-text-secondary py-3 text-center">
                No individual bounding boxes detected in this frame.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {detections.map((det) => (
                  <div
                    key={det.id}
                    className="p-2.5 rounded-lg bg-bg-elevated border border-border flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-xs font-semibold text-text-primary capitalize truncate">
                        {det.canonical_class || det.class_name}
                      </span>
                      <span className="text-[10px] font-bold text-accent-cyan bg-accent-cyan/10 px-1.5 py-0.5 rounded border border-accent-cyan/20">
                        {Math.round(det.confidence * 100)}%
                      </span>
                    </div>
                    <span className="text-[10px] text-text-secondary">
                      Coords: [{Math.round(det.bbox_x1)}, {Math.round(det.bbox_y1)}]
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Stacked Safety Information Panels */}
        <div className="lg:col-span-5 space-y-4">
          {/* Panel 1: Analysis Safety Summary */}
          <div className="card space-y-3">
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2 border-b border-border pb-2">
              <ShieldCheck className="w-4 h-4 text-accent-green" />
              <span>Safety Audit Outcome</span>
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">Compliance Rate</span>
                <span className="text-lg font-bold text-accent-cyan">
                  {isRunning
                    ? 'Evaluating...'
                    : analysis.status === 'failed' || analysis.people_detection_count === 0
                    ? 'N/A'
                    : `${analysis.compliance_rate}%`}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">Violations Logged</span>
                <span
                  className={`text-lg font-bold ${
                    isRunning
                      ? 'text-text-secondary'
                      : analysis.violation_count > 0
                      ? 'text-accent-red'
                      : 'text-accent-green'
                  }`}
                >
                  {isRunning ? 'Scanning...' : analysis.status === 'failed' ? '-' : analysis.violation_count}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">Workers Tracked</span>
                <span className="text-lg font-bold text-text-primary">
                  {isRunning ? 'Detecting...' : analysis.status === 'failed' ? '-' : analysis.people_detection_count}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">Human Review Flag</span>
                <span
                  className={`text-lg font-bold ${
                    isRunning
                      ? 'text-text-secondary'
                      : analysis.review_required_count > 0
                      ? 'text-accent-amber'
                      : 'text-text-secondary'
                  }`}
                >
                  {isRunning ? '...' : analysis.status === 'failed' ? '-' : analysis.review_required_count}
                </span>
              </div>
            </div>

            {analysis.notes && (
              <div className="p-2.5 rounded-lg bg-bg-sidebar border border-border text-xs">
                <span className="font-semibold text-text-secondary uppercase tracking-wider text-[10px] block mb-1">
                  Supervisor Notes:
                </span>
                <p className="text-text-primary">{analysis.notes}</p>
              </div>
            )}
          </div>

          {/* Panel 2: Safety Findings & Recommendations */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-accent-amber" />
                <span>Safety Findings &amp; Infractions</span>
              </h3>
              <span className="text-xs font-semibold text-accent-cyan">
                {isRunning ? '...' : `${findings?.length ?? 0} items`}
              </span>
            </div>

            {isRunning ? (
              <div className="p-4 rounded-lg bg-bg-elevated border border-accent-cyan/30 text-center space-y-2">
                <LoadingSpinner size="sm" />
                <p className="text-xs font-semibold text-accent-cyan">Safety Inspection in Progress</p>
                <p className="text-[11px] text-text-secondary">
                  YOLOv8 vision inference and PPE compliance rules are actively running...
                </p>
              </div>
            ) : analysis.status === 'failed' ? (
              <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-center space-y-1">
                <AlertCircle className="w-6 h-6 text-accent-red mx-auto mb-1" />
                <p className="text-xs font-semibold text-accent-red">Inspection Failed</p>
                <p className="text-[11px] text-text-secondary">
                  {analysis.error_message || 'Vision model inference encountered an error.'}
                </p>
              </div>
            ) : findingsLoading ? (
              <div className="py-4">
                <LoadingSpinner size="sm" />
              </div>
            ) : analysis.people_detection_count === 0 ? (
              <div className="p-4 rounded-lg bg-bg-elevated border border-border text-center space-y-1">
                <Info className="w-6 h-6 text-accent-cyan mx-auto mb-1" />
                <p className="text-xs font-semibold text-text-primary">No workers detected</p>
                <p className="text-[11px] text-text-secondary">
                  Please verify the image or video quality. Ensure workers are clearly visible in the camera frame.
                </p>
              </div>
            ) : !findings || findings.length === 0 ? (
              <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-center">
                <CheckCircle2 className="w-6 h-6 text-accent-green mx-auto mb-1" />
                <p className="text-xs font-semibold text-accent-green">No Infractions Found</p>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  All detected workers satisfy required PPE safety rules.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {findings.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-lg bg-bg-elevated border border-border space-y-2 hover:border-border/80 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={f.severity} size="sm" />
                        <span className="text-xs font-semibold text-text-primary capitalize">
                          {f.category}
                        </span>
                      </div>
                      <span className="text-[10px] text-text-secondary bg-bg-card px-2 py-0.5 rounded border border-border">
                        Quality: {f.evidence_quality}
                      </span>
                    </div>

                    <p className="text-xs text-text-primary leading-relaxed">{f.description}</p>

                    {f.recommended_action && (
                      <div className="pt-2 border-t border-border/60 text-[11px] text-text-secondary">
                        <span className="font-semibold text-accent-cyan">Recommended Action: </span>
                        <span>{f.recommended_action}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Panel 3: Model & Inference Metadata */}
          <div className="card space-y-3">
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2 border-b border-border pb-2">
              <Cpu className="w-4 h-4 text-accent-cyan" />
              <span>Model Execution Metadata</span>
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-text-secondary">Model Identifier</span>
                <span className="font-mono text-text-primary font-medium">
                  {analysis.model_identifier || 'YOLOv8-SafetyVision'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-text-secondary">Confidence Setting</span>
                <span className="font-semibold text-accent-cyan">
                  {Math.round(analysis.confidence_threshold * 100)}%
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-text-secondary">Inference Duration</span>
                <span className="font-medium text-text-primary">
                  {analysis.duration_seconds ? `${analysis.duration_seconds.toFixed(2)}s` : '< 1s'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/60">
                <span className="text-text-secondary">Frames Processed</span>
                <span className="font-medium text-text-primary">{analysis.frames_processed}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-text-secondary">Submitted By</span>
                <span className="font-medium text-text-primary">
                  {analysis.submitted_by_name || 'System Operator'}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded bg-bg-sidebar border border-border text-[11px] text-text-secondary flex items-start gap-2">
              <Info className="w-4 h-4 text-accent-cyan shrink-0 mt-0.5" />
              <span>
                Safety vision detection operates as an assistive auditing tool and must be verified by
                certified site supervisors under OSHA standard operating procedures.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Dialog for Delete */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        title="Delete Inspection Record"
        message={`Are you sure you want to permanently delete the analysis for "${analysis.original_filename}"? This action removes all bounding box telemetry and findings.`}
        confirmText="Delete Record"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </div>
  );
};
