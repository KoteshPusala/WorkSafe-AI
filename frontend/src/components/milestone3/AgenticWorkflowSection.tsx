import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  Layers,
  HelpCircle,
  FileText,
  FileSearch,
  Camera,
  ShieldCheck,
  Sparkles,
  Loader2,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Paperclip,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../../services/milestone3Service';
import {
  AgenticWorkflowResponse,
  WorkflowStage,
  AnalysisSummaryItem,
} from '../../types/milestone3';

const PRESET_INCIDENTS = [
  {
    title: 'Elevated Scaffold Grinding (Text Only)',
    text: 'A worker is grinding structural steel on elevated scaffolding at 15ft height without safety harness, eye protection, or tie-off lanyard.',
  },
  {
    title: 'Confined Tank Entry Alarm',
    text: 'Maintenance crew entered an underground chemical vessel without calibrated atmospheric gas testing or certified standby rescue attendant.',
  },
  {
    title: 'Forklift Near Flammables',
    text: 'Forklift operator transporting double-stacked pallets with obstructed vision directly in front of flammable chemical solvent storage racks.',
  },
];

const STAGE_METADATA = [
  {
    id: 'stage_1_incident_analysis',
    stepNumber: '1',
    name: 'Stage 1 – Incident Analysis',
    defaultDesc: 'Analyzes incident semantics, identifies safety issue type, and extracts hazards.',
    icon: HelpCircle,
  },
  {
    id: 'stage_2_visual_evidence',
    stepNumber: '2',
    name: 'Stage 2 – Visual Evidence Integration',
    defaultDesc: 'Conditionally integrates computer vision detections if image/analysis is attached (otherwise skipped).',
    icon: Camera,
    isConditional: true,
  },
  {
    id: 'stage_3_rag_retrieval',
    stepNumber: '3',
    name: 'Stage 3 – RAG Policy Retrieval',
    defaultDesc: 'Queries shared knowledge base for relevant OSHA standards and SOP policy clauses.',
    icon: FileSearch,
  },
  {
    id: 'stage_4_risk_assessment',
    stepNumber: '4',
    name: 'Stage 4 – Risk Assessment',
    defaultDesc: 'Evaluates multi-factor risk (Low, Medium, High, Critical) and computes risk justification.',
    icon: AlertTriangle,
  },
  {
    id: 'stage_5_corrective_actions',
    stepNumber: '5',
    name: 'Stage 5 – Corrective Action Generation',
    defaultDesc: 'Synthesizes immediate containment steps and proactive safety protocols.',
    icon: ShieldCheck,
  },
  {
    id: 'stage_6_final_report',
    stepNumber: '6',
    name: 'Stage 6 – Final Safety Report',
    defaultDesc: 'Compiles structured final safety audit dossier and compliance recommendations.',
    icon: FileText,
  },
];

export const AgenticWorkflowSection: React.FC = () => {
  const [inputText, setInputText] = useState<string>(PRESET_INCIDENTS[0].text);
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [showAttachOptions, setShowAttachOptions] = useState<boolean>(false);

  // Fetch repositories
  const { data: repositories } = useQuery({
    queryKey: ['milestone3-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  // Fetch recent analyses
  const { data: recentAnalyses } = useQuery({
    queryKey: ['milestone3-recent-analyses'],
    queryFn: () => milestone3Service.getRecentAnalyses(),
  });

  // LangGraph workflow mutation
  const workflowMutation = useMutation({
    mutationFn: () =>
      milestone3Service.runAgenticWorkflow(
        inputText.trim(),
        selectedRepoId || undefined,
        selectedAnalysisId || undefined,
        attachedFile
      ),
    onSuccess: (res) => {
      toast.success(`LangGraph 6-stage workflow completed successfully! [${res.severity} Risk]`);
      // Auto-expand the first stage or final report
      setExpandedStageId('stage_6_final_report');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Agentic workflow execution failed.');
    },
  });

  const handleExecute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) {
      toast.error('Please enter an incident description or safety question.');
      return;
    }
    workflowMutation.mutate();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setAttachedFile(e.target.files[0]);
      setSelectedAnalysisId('');
    }
  };

  const clearAttachment = () => {
    setAttachedFile(null);
    setSelectedAnalysisId('');
  };

  const toggleExpand = (stageId: string) => {
    setExpandedStageId((prev) => (prev === stageId ? null : stageId));
  };

  const data: AgenticWorkflowResponse | undefined = workflowMutation.data;
  const isRunning = workflowMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header and Input Form */}
      <div className="card bg-white border border-slate-200">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            Functionality 3
          </span>
          <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
            LangGraph StateGraph
          </span>
        </div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          LangGraph-Based Agentic Safety Workflow
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Autonomous 6-stage safety evaluation pipeline orchestrated with LangGraph: Incident Analysis → Visual Evidence Integration (Conditional) → RAG Policy Retrieval → Risk Assessment → Corrective Action Generation → Final Safety Report.
        </p>

        {/* Input Form */}
        <form onSubmit={handleExecute} className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
              <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Workplace Safety Question or Incident Description
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">Presets:</span>
                {PRESET_INCIDENTS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setInputText(preset.text)}
                    className="text-xs px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors"
                  >
                    {preset.title.split(' (')[0]}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={3}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Describe a workplace observation, incident, or safety protocol question..."
              className="input text-xs sm:text-sm resize-none"
            />
          </div>

          {/* Conditional Visual Evidence Attachment Bar */}
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-semibold text-slate-800">
                  Visual Evidence (Optional for Stage 2)
                </span>
                <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-medium">
                  Conditional Node
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowAttachOptions(!showAttachOptions)}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>{showAttachOptions ? 'Hide Attachment Options' : 'Attach Image / Past Inspection'}</span>
              </button>
            </div>

            {/* Active Attachment Banner */}
            {(attachedFile || selectedAnalysisId) && (
              <div className="flex items-center justify-between p-2 rounded bg-blue-50 border border-blue-200 text-xs">
                <div className="flex items-center gap-2 text-blue-900 truncate">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-medium truncate">
                    {attachedFile
                      ? `Attached Image: ${attachedFile.name}`
                      : `Selected Past Inspection ID: ${selectedAnalysisId}`}
                  </span>
                  <span className="text-[10px] text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded font-mono">
                    Stage 2 will execute
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearAttachment}
                  className="text-red-600 hover:text-red-800 p-1 transition-colors"
                  title="Remove attachment"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!attachedFile && !selectedAnalysisId && !showAttachOptions && (
              <p className="text-[11px] text-slate-500">
                No visual evidence attached. Stage 2 will be cleanly <strong className="text-slate-700">skipped</strong> during LangGraph execution.
              </p>
            )}

            {/* Collapsible Attachment Controls */}
            {showAttachOptions && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Upload Workplace Image:
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="block w-full text-xs text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Or Select Prior Analysis Record:
                  </label>
                  <select
                    value={selectedAnalysisId}
                    onChange={(e) => {
                      setSelectedAnalysisId(e.target.value);
                      setAttachedFile(null);
                    }}
                    className="input text-xs py-1.5"
                  >
                    <option value="">None (Text-only evaluation)</option>
                    {recentAnalyses?.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.original_filename || `Record ${a.id.slice(0, 8)}`} ({a.violation_count} violations)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Form Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Policy Knowledge Base:</span>
              <select
                value={selectedRepoId}
                onChange={(e) => setSelectedRepoId(e.target.value)}
                className="input text-xs max-w-xs py-1.5"
              >
                <option value="">All Document Repositories (Unified)</option>
                {repositories?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={isRunning || !inputText.trim()}
              className="btn-primary px-6 py-2.5 text-xs sm:text-sm font-semibold shrink-0 shadow-sm"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Executing 6-Stage Graph...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Execute LangGraph Workflow</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Visual Workflow Execution Pipeline */}
      <div className="card bg-white border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              LangGraph StateGraph Execution Pipeline
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse inline-block" /> Blue = Running
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Green = Completed
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block" /> Gray = Skipped
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" /> Red = Failed
            </span>
          </div>
        </div>

        {/* 6 Connected Stages Visualization Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {STAGE_METADATA.map((stageDef) => {
            const actualStage: WorkflowStage | undefined = data?.stages.find(
              (s) => s.stage_id === stageDef.id
            );

            // Determine status
            let status: 'completed' | 'running' | 'failed' | 'skipped' | 'pending' = 'pending';
            if (isRunning) {
              status = 'running';
            } else if (actualStage) {
              status = actualStage.status as any;
            }

            const Icon = stageDef.icon;
            const isExpanded = expandedStageId === stageDef.id;

            // Border and background colors based on strict instructions:
            // Blue for running, Green for completed, Red for failed, Gray for skipped
            let containerClass = 'bg-slate-50 border-slate-200';
            let badgeClass = 'bg-slate-100 text-slate-500 border-slate-200';
            let iconClass = 'bg-slate-200 text-slate-600';
            let statusLabel = 'Pending Trigger';

            if (status === 'running') {
              containerClass = 'bg-blue-50/70 border-blue-300 animate-pulse';
              badgeClass = 'bg-blue-100 text-blue-800 border-blue-300';
              iconClass = 'bg-blue-600 text-white';
              statusLabel = 'Executing Node...';
            } else if (status === 'completed') {
              containerClass = 'bg-emerald-50/40 border-emerald-300 shadow-xs';
              badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
              iconClass = 'bg-emerald-600 text-white';
              statusLabel = `Completed (${actualStage?.execution_time_ms}ms)`;
            } else if (status === 'skipped') {
              containerClass = 'bg-slate-100/70 border-slate-300';
              badgeClass = 'bg-slate-200 text-slate-600 border-slate-300';
              iconClass = 'bg-slate-400 text-white';
              statusLabel = 'Skipped (No Image)';
            } else if (status === 'failed') {
              containerClass = 'bg-red-50 border-red-300';
              badgeClass = 'bg-red-100 text-red-800 border-red-300';
              iconClass = 'bg-red-600 text-white';
              statusLabel = 'Failed';
            }

            return (
              <div
                key={stageDef.id}
                className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between ${containerClass}`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconClass}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase">
                        Stage {stageDef.stepNumber}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}`}
                    >
                      {status === 'completed' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                      {status === 'running' && <Loader2 className="w-3 h-3 animate-spin text-blue-600" />}
                      {status === 'skipped' && <MinusCircle className="w-3 h-3 text-slate-500" />}
                      {status === 'failed' && <XCircle className="w-3 h-3 text-red-600" />}
                      <span>{statusLabel}</span>
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-slate-900">{stageDef.name}</h4>

                  {/* Operation Performed */}
                  <div className="mt-2 text-[11px] text-slate-700 bg-white/70 p-2 rounded border border-slate-200/80">
                    <strong className="text-slate-900 block text-[10px] uppercase tracking-wider mb-0.5">
                      Operation Performed:
                    </strong>
                    <p className="line-clamp-2 leading-relaxed">
                      {actualStage?.operation_performed || stageDef.defaultDesc}
                    </p>
                  </div>
                </div>

                {/* Stage Output Accordion */}
                {actualStage && actualStage.stage_output && (
                  <div className="mt-3 pt-2 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => toggleExpand(stageDef.id)}
                      className="w-full flex items-center justify-between text-[11px] font-semibold text-blue-700 hover:text-blue-900"
                    >
                      <span>Stage Output Data</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 p-2.5 rounded bg-slate-900 text-slate-100 font-mono text-[10px] overflow-x-auto max-h-48 whitespace-pre-wrap">
                        {JSON.stringify(actualStage.stage_output, null, 2)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Structured Final Safety Report */}
      {data && (
        <div className="space-y-6">
          {/* Classification Banner */}
          <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-blue-400 block mb-0.5">
                LangGraph StateGraph Execution Dossier
              </span>
              <h3 className="text-lg font-bold">{data.hazard_category}</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Workflow ID: <code className="text-blue-300 font-mono">{data.workflow_id}</code> • Cross-referenced{' '}
                {data.retrieved_policies_count} policy standard(s) •{' '}
                {data.visual_evidence_used ? 'Visual Evidence Attached' : 'Text-Only Pipeline'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  data.severity === 'CRITICAL'
                    ? 'bg-red-500 text-white'
                    : data.severity === 'HIGH'
                    ? 'bg-amber-500 text-slate-950'
                    : data.severity === 'MEDIUM'
                    ? 'bg-blue-500 text-white'
                    : 'bg-emerald-500 text-white'
                }`}
              >
                Risk Level: {data.severity}
              </span>
            </div>
          </div>

          {/* Report Sections Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Identified Hazards & Risk Rationale */}
            <div className="card bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Stage 1 &amp; 4: Identified Hazards &amp; Risk Rationale
                  </h3>
                </div>
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  {data.severity} RISK
                </span>
              </div>

              {/* Rationale box */}
              {data.final_report?.risk_explanation && (
                <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-200 text-xs text-amber-900 leading-relaxed font-medium">
                  <strong className="block text-[10px] uppercase font-bold text-amber-800 mb-1">
                    Risk Assessment Rationale:
                  </strong>
                  {data.final_report.risk_explanation}
                </div>
              )}

              {/* Extracted Hazards List */}
              <div className="space-y-1.5 pt-1">
                <span className="text-xs font-semibold text-slate-700 block">
                  Identified Hazard Factors:
                </span>
                {data.final_report?.identified_hazards.map((h, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-800 flex items-start gap-2"
                  >
                    <span className="w-4 h-4 rounded-full bg-red-100 text-red-700 font-bold flex items-center justify-center shrink-0 text-[10px] mt-0.5">
                      !
                    </span>
                    <span>{h}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Visual Evidence (Stage 2) & Policy Retrieval (Stage 3) */}
            <div className="card bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <FileSearch className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Stage 2 &amp; 3: Visual &amp; Policy Evidence
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-medium">
                  {data.visual_evidence_used ? 'Visual + Policy' : 'Policy Grounded'}
                </span>
              </div>

              {/* Visual Evidence Findings if available */}
              {data.final_report?.visual_analysis_findings ? (
                <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-blue-900 font-bold text-xs">
                    <span className="flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      Visual Inspection Detections
                    </span>
                    <span>
                      Workers: {data.final_report.visual_analysis_findings.detected_workers || 0}
                    </span>
                  </div>
                  {data.final_report.visual_analysis_findings.violations_detected && (
                    <div className="text-[11px] text-blue-800">
                      <strong>Violations Detected: </strong>
                      {data.final_report.visual_analysis_findings.violations_detected.join(', ') ||
                        'None (Compliant)'}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500 italic">
                  Stage 2 bypassed (Text-only scenario: no workplace image attached).
                </div>
              )}

              {/* Retrieved Policies List */}
              <div className="space-y-2 pt-1">
                <span className="text-xs font-semibold text-slate-700 block">
                  Retrieved Regulatory Standards:
                </span>
                {data.final_report?.retrieved_safety_policies.map((p, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span className="truncate">{p.document_name}</span>
                      <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-mono">
                        Page {p.page_number}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] line-clamp-2">"{p.rule_text}"</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Corrective Action Protocol (Stage 5) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card bg-white border border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Stage 5: Mandatory Immediate Corrective Actions
              </h3>
              <div className="space-y-2">
                {data.action_plan.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-800 leading-relaxed font-medium flex items-start gap-2"
                  >
                    <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Preventive Recommendations */}
            <div className="card bg-white border border-slate-200 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Stage 5: Long-Term Preventive Measures
              </h3>
              <ul className="space-y-2.5">
                {data.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                    <span className="w-5 h-5 rounded-full bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-[11px] mt-0.5">
                      ✓
                    </span>
                    <span className="leading-relaxed">{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Stage 6: Final Safety Conclusion & Dossier */}
          <div className="card bg-white border border-slate-200 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Stage 6: Final Safety Conclusion &amp; Markdown Report
                </h3>
              </div>
              <span className="text-xs text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Evaluation Concluded
              </span>
            </div>

            {data.final_report?.final_safety_conclusion && (
              <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 text-xs text-blue-950 leading-relaxed font-medium">
                <strong className="block text-[10px] uppercase font-bold text-blue-800 mb-1">
                  Official Safety Conclusion:
                </strong>
                {data.final_report.final_safety_conclusion}
              </div>
            )}

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs leading-relaxed text-slate-800 font-mono whitespace-pre-wrap">
              {data.final_response}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
