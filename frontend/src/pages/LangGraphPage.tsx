import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Bot,
  Play,
  Loader2,
  Upload,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Camera,
  HardHat,
  ShieldAlert,
  Layers,
  BarChart3,
  Wrench,
  FileCheck,
  ArrowRight,
  Info,
  User,
  XCircle,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../services/milestone3Service';
import { AgenticWorkflowResponse, WorkflowStage } from '../types/milestone3';
import { getMediaUrl } from '../utils/media';

// ── Helpers ──────────────────────────────────────────────────────────────────

const riskColor = (level?: string) => {
  switch (level?.toUpperCase()) {
    case 'CRITICAL': return 'text-red-700 bg-red-50 border-red-200';
    case 'HIGH':     return 'text-orange-700 bg-orange-50 border-orange-200';
    case 'MEDIUM':   return 'text-yellow-700 bg-yellow-50 border-yellow-200';
    default:         return 'text-green-700 bg-green-50 border-green-200';
  }
};

const stageIcon = (stageId: string) => {
  if (stageId.includes('incident'))  return <FileText className="w-4 h-4" />;
  if (stageId.includes('visual'))    return <Camera className="w-4 h-4" />;
  if (stageId.includes('policy') || stageId.includes('retrieval')) return <FileCheck className="w-4 h-4" />;
  if (stageId.includes('risk'))      return <BarChart3 className="w-4 h-4" />;
  if (stageId.includes('corrective') || stageId.includes('action')) return <Wrench className="w-4 h-4" />;
  if (stageId.includes('final') || stageId.includes('report')) return <ShieldAlert className="w-4 h-4" />;
  return <Layers className="w-4 h-4" />;
};

const statusBadge = (status: WorkflowStage['status']) => {
  if (status === 'completed') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-100 text-green-700"><CheckCircle2 className="w-3 h-3" />Done</span>;
  if (status === 'running')   return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700"><Loader2 className="w-3 h-3 animate-spin" />Running</span>;
  if (status === 'skipped')   return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">Skipped</span>;
  if (status === 'failed')    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-700"><XCircle className="w-3 h-3" />Failed</span>;
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-400">Pending</span>;
};

// ── Component ─────────────────────────────────────────────────────────────────

export const LangGraphPage: React.FC = () => {
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [expandedStage, setExpandedStage] = useState<string | null>(null);
  const [result, setResult] = useState<AgenticWorkflowResponse | null>(null);

  const { data: repositories } = useQuery({
    queryKey: ['langgraph-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  const { data: recentAnalyses } = useQuery({
    queryKey: ['langgraph-analyses'],
    queryFn: () => milestone3Service.getRecentAnalyses(),
  });

  const workflowMutation = useMutation({
    mutationFn: async () => {
      if (!inputText.trim()) throw new Error('Provide an incident description to investigate.');
      return milestone3Service.runAgenticWorkflow(
        inputText.trim(),
        selectedRepoId || undefined,
        undefined,
        selectedFile || undefined,
      );
    },
    onSuccess: (data) => {
      setResult(data);
      toast.success('LangGraph workflow completed!');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Workflow execution failed.');
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setSelectedFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f && f.type.startsWith('image/')) {
      setSelectedFile(f);
      setPreviewUrl(URL.createObjectURL(f));
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-6 px-4">
      {/* Header */}
      <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
        <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200">
          <Bot className="w-6 h-6 text-purple-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">LangGraph AI Safety Investigation</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Multi-agent workflow pipeline — Incident Analysis → Visual Evidence → Policy Retrieval → Risk Assessment → Corrective Actions → Report
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ── Left Panel: Inputs ─────────────────────────── */}
        <div className="lg:col-span-2 space-y-4">

          {/* Incident Description */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-800">Incident Description</h2>
              <span className="text-[11px] text-red-500 font-medium">Required</span>
            </div>
            <textarea
              className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-700 resize-none focus:outline-none focus:ring-2 focus:ring-purple-400 focus:border-transparent placeholder-slate-400"
              rows={5}
              placeholder="Describe the safety incident, hazard, or workplace condition you want investigated…&#10;&#10;Example: Worker on scaffolding without fall harness or helmet near live electrical panel."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
            <p className="text-[11px] text-slate-400">{inputText.length} chars — be specific for best results</p>
          </div>

          {/* Optional Image */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-800">Visual Evidence <span className="text-[11px] text-slate-400 font-normal">(Optional)</span></h2>
            </div>
            <div
              className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center cursor-pointer hover:border-purple-300 hover:bg-purple-50/30 transition-colors"
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => document.getElementById('lg-file-input')?.click()}
            >
              <input
                id="lg-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              {previewUrl ? (
                <div className="space-y-2">
                  <img src={previewUrl} alt="Evidence" className="max-h-32 mx-auto rounded object-contain" />
                  <p className="text-xs text-slate-500">{selectedFile?.name}</p>
                  <button
                    className="text-xs text-red-500 hover:underline"
                    onClick={(e) => { e.stopPropagation(); setSelectedFile(null); setPreviewUrl(null); }}
                  >Remove</button>
                </div>
              ) : (
                <div className="text-slate-400 space-y-1">
                  <Upload className="w-6 h-6 mx-auto" />
                  <p className="text-xs">Drop image or click to upload</p>
                  <p className="text-[11px]">JPG, PNG, WEBP · max 20MB</p>
                </div>
              )}
            </div>
          </div>

          {/* Repository */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-800">Policy Repository <span className="text-[11px] text-slate-400 font-normal">(Optional)</span></h2>
            </div>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-400"
              value={selectedRepoId}
              onChange={(e) => setSelectedRepoId(e.target.value)}
            >
              <option value="">All repositories</option>
              {repositories?.map((r: { id: string; name: string }) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          {/* Run Button */}
          <button
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            disabled={workflowMutation.isPending || !inputText.trim()}
            onClick={() => workflowMutation.mutate()}
          >
            {workflowMutation.isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" />Running Workflow…</>
            ) : (
              <><Play className="w-4 h-4" />Run AI Investigation</>
            )}
          </button>

          {/* Model info */}
          <div className="bg-slate-50 rounded-lg border border-slate-200 p-3 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
            <p className="text-[11px] text-slate-500 leading-relaxed">
              The LangGraph pipeline runs 6 AI agents in sequence. Each agent passes its output to the next — findings are grounded in actual detection results and uploaded policy documents.
            </p>
          </div>
        </div>

        {/* ── Right Panel: Results ──────────────────────── */}
        <div className="lg:col-span-3 space-y-4">
          {!result && !workflowMutation.isPending && (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 space-y-3">
              <Bot className="w-10 h-10 mx-auto opacity-30" />
              <p className="text-sm">Enter an incident description and click <strong>Run AI Investigation</strong></p>
              <p className="text-xs">The 6-node LangGraph pipeline will execute and show results here.</p>
            </div>
          )}

          {workflowMutation.isPending && (
            <div className="bg-white rounded-xl border border-purple-200 p-10 text-center space-y-3">
              <Loader2 className="w-8 h-8 mx-auto animate-spin text-purple-500" />
              <p className="text-sm font-medium text-purple-700">LangGraph agents executing…</p>
              <p className="text-xs text-slate-400">Running 6 nodes: Incident Analysis → Visual Evidence → Policy Retrieval → Risk Assessment → Actions → Report</p>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {/* Visual Inspection Results (if visual evidence was processed) */}
              {(result.final_report?.visual_analysis_findings?.annotated_image_url || previewUrl) && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Camera className="w-5 h-5 text-purple-600" />
                      <h2 className="text-sm font-bold text-slate-900">Visual Inspection Results</h2>
                    </div>
                    {/* Visual Legend */}
                    <div className="flex items-center gap-3 text-xs bg-slate-50 px-3 py-1 rounded-lg border border-slate-200">
                      <span className="font-semibold text-slate-600">Legend:</span>
                      <span className="flex items-center gap-1 font-bold text-green-700">
                        <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
                        Green = Compliant
                      </span>
                      <span className="flex items-center gap-1 font-bold text-red-700">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                        Red = Safety Violation
                      </span>
                      <span className="flex items-center gap-1 font-bold text-yellow-700">
                        <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 inline-block" />
                        Yellow = Uncertain
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* A. Original Uploaded Image */}
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded bg-blue-100 text-blue-700 text-[10px] flex items-center justify-center font-bold">A</span>
                        Original Uploaded Image
                      </span>
                      <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center min-h-[260px] max-h-[480px]">
                        {previewUrl ? (
                          <img src={previewUrl} alt="Original Uploaded Image" className="max-h-[480px] w-full object-contain" />
                        ) : (
                          <span className="text-xs text-slate-400">Original image preview</span>
                        )}
                      </div>
                    </div>

                    {/* B. YOLO Annotated Image */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded bg-purple-100 text-purple-700 text-[10px] flex items-center justify-center font-bold">B</span>
                          YOLO Annotated Image
                        </span>
                        {result.final_report?.visual_analysis_findings?.detected_workers && (
                          <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                            {result.final_report.visual_analysis_findings.detected_workers} Worker(s) Detected
                          </span>
                        )}
                      </div>
                      <div className="border-2 border-purple-300 rounded-lg overflow-hidden bg-slate-950 flex items-center justify-center min-h-[260px] max-h-[480px] relative group shadow-inner">
                        <img
                          src={getMediaUrl(result.final_report?.visual_analysis_findings?.annotated_image_url) || previewUrl || ''}
                          alt="YOLO Annotated Image"
                          className="max-h-[480px] w-full object-contain"
                        />
                        {result.final_report?.visual_analysis_findings?.annotated_image_url && (
                          <a
                            href={getMediaUrl(result.final_report.visual_analysis_findings.annotated_image_url)}
                            target="_blank"
                            rel="noreferrer"
                            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-bold backdrop-blur-sm shadow-md flex items-center gap-1.5 transition-all opacity-90 hover:opacity-100"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View Full Resolution</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Worker PPE Assessment Breakdown */}
                  {result.final_report?.visual_analysis_findings?.violations_detected && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                        Visual Findings & Violations Breakdown:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {result.final_report.visual_analysis_findings.violations_detected.map((v: string, idx: number) => (
                          <div key={idx} className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                            <span className="w-2 h-2 rounded-full bg-red-500" />
                            <span>{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Agent Execution Timeline */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-500" />
                  Agent Execution Timeline
                </h2>
                <div className="space-y-2">
                  {result.stages.map((stage: WorkflowStage, i: number) => (
                    <div key={stage.stage_id} className="border border-slate-100 rounded-lg overflow-hidden">
                      <button
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 text-left transition-colors"
                        onClick={() => setExpandedStage(expandedStage === stage.stage_id ? null : stage.stage_id)}
                      >
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 ${stage.status === 'completed' ? 'bg-green-500' : stage.status === 'skipped' ? 'bg-slate-300' : stage.status === 'failed' ? 'bg-red-500' : 'bg-purple-500'}`}>
                          {i + 1}
                        </div>
                        <div className="flex items-center gap-2 text-slate-500 shrink-0">
                          {stageIcon(stage.stage_id)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-700 truncate">{stage.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{stage.description}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {statusBadge(stage.status)}
                          <span className="text-[11px] text-slate-400 font-mono">{stage.execution_time_ms.toFixed(0)}ms</span>
                          {expandedStage === stage.stage_id ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
                        </div>
                      </button>
                      {expandedStage === stage.stage_id && stage.stage_output && (
                        <div className="bg-slate-50 border-t border-slate-100 px-4 py-3">
                          <pre className="text-[11px] text-slate-600 whitespace-pre-wrap font-mono leading-relaxed overflow-auto max-h-48">
                            {JSON.stringify(stage.stage_output, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Identified Hazards */}
              {result.final_report?.identified_hazards?.length ? (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-500" />
                    Identified Hazards
                  </h2>
                  <ul className="space-y-1.5">
                    {result.final_report.identified_hazards.map((h: string, i: number) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                        <span className="text-orange-500 mt-0.5 shrink-0">•</span>
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Corrective Actions */}
              {result.action_plan?.length ? (
                <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-blue-500" />
                    Corrective Actions
                  </h2>
                  <ol className="space-y-2">
                    {result.action_plan.map((a: string, i: number) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                        <span className="text-sm text-slate-700">{a}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}

              {/* Final Safety Conclusion */}
              {result.final_report?.final_safety_conclusion && (
                <div className="bg-blue-50 rounded-xl border border-blue-200 p-4 space-y-2">
                  <h2 className="text-sm font-bold text-blue-800 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    Official Safety Conclusion
                  </h2>
                  <p className="text-sm text-blue-900 leading-relaxed">{result.final_report.final_safety_conclusion}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
