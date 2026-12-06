import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  UploadCloud,
  FileSearch,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  ShieldAlert,
  Loader2,
  Info,
  Sparkles,
  Camera,
  History,
  Image as ImageIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../../services/milestone3Service';
import { MultimodalVisualAuditResponse } from '../../types/milestone3';

export const VisualPolicySection: React.FC = () => {
  const [inputMode, setInputMode] = useState<'upload' | 'history'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [confidence, setConfidence] = useState<number>(0.25);

  // Fetch repositories for dropdown
  const { data: repositories } = useQuery({
    queryKey: ['milestone3-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  // Fetch recent analyses for history selection
  const { data: recentAnalyses, isLoading: loadingAnalyses } = useQuery({
    queryKey: ['milestone3-recent-analyses'],
    queryFn: () => milestone3Service.getRecentAnalyses(),
  });

  // Multimodal visual audit mutation
  const auditMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      if (inputMode === 'upload') {
        if (!selectedFile) {
          throw new Error('Please select or upload a workplace image.');
        }
        formData.append('file', selectedFile);
      } else {
        if (!selectedAnalysisId) {
          throw new Error('Please select an existing analysis record from history.');
        }
        formData.append('analysis_id', selectedAnalysisId);
      }

      if (selectedRepoId) {
        formData.append('repository_id', selectedRepoId);
      }
      formData.append('confidence_threshold', confidence.toString());
      return milestone3Service.runVisualPolicyAudit(formData);
    },
    onSuccess: () => {
      toast.success('Multimodal visual analysis & policy retrieval completed!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || err.message || 'Audit failed.');
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setSelectedAnalysisId('');
    }
  };

  const handleSelectRecentAnalysis = (analysisId: string) => {
    setSelectedAnalysisId(analysisId);
    setSelectedFile(null);
    const chosen = recentAnalyses?.find((a) => a.id === analysisId);
    if (chosen?.image_url) {
      setPreviewUrl(`http://127.0.0.1:8000${chosen.image_url}`);
    } else {
      setPreviewUrl(null);
    }
  };

  const loadSampleImage = async (type: 'helmet' | 'hotwork') => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = type === 'helmet' ? '#cbd5e1' : '#94a3b8';
        ctx.fillRect(0, 0, 640, 480);

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(260, 180, 120, 240); // Body
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(320, 140, 45, 0, Math.PI * 2); // Head without helmet
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.fillRect(100, 400, 440, 30);
        ctx.fillRect(120, 150, 20, 250);
        ctx.fillRect(500, 150, 20, 250);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px Inter, sans-serif';
        ctx.fillText(
          type === 'helmet'
            ? 'Simulated Worksite: Elevated Worker Missing Helmet'
            : 'Simulated Worksite: Hot Work Area Hazard',
          30,
          50
        );
      }

      canvas.toBlob((blob) => {
        if (blob) {
          const sampleFile = new File(
            [blob],
            type === 'helmet' ? 'workplace_missing_helmet.jpg' : 'hot_work_hazard.jpg',
            { type: 'image/jpeg' }
          );
          setSelectedFile(sampleFile);
          setSelectedAnalysisId('');
          setPreviewUrl(URL.createObjectURL(sampleFile));
          toast.success(`Loaded sample: ${sampleFile.name}`);
        }
      }, 'image/jpeg');
    } catch (err) {
      toast.error('Could not generate sample image.');
    }
  };

  const handleRunAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputMode === 'upload' && !selectedFile) {
      toast.error('Please upload an image first.');
      return;
    }
    if (inputMode === 'history' && !selectedAnalysisId) {
      toast.error('Please select an existing analysis record first.');
      return;
    }
    auditMutation.mutate();
  };

  const data: MultimodalVisualAuditResponse | undefined = auditMutation.data;

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="card bg-white border border-slate-200">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            Functionality 1
          </span>
          <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
            Multimodal Intelligence
          </span>
        </div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          Visual Intelligence with Safety Document Retrieval
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Upload a workplace scene or select a prior inspection to detect workers and PPE infractions,
          cross-referencing visual findings with safety manuals and standard operating procedures (SOPs).
        </p>

        {/* Input Mode Selector */}
        <div className="flex items-center gap-3 mt-4 border-b border-slate-100 pb-3">
          <button
            type="button"
            onClick={() => {
              setInputMode('upload');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              inputMode === 'upload'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload Workplace Image</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInputMode('history');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              inputMode === 'history'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Select Existing Analysis Record</span>
          </button>
        </div>

        {/* Input Form */}
        <form onSubmit={handleRunAudit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Input Selection Area */}
            {inputMode === 'upload' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Upload Workplace Image
                </label>
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-4 text-center bg-slate-50/50 hover:bg-blue-50/30 transition-all">
                  <input
                    type="file"
                    id="visual-file-input"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="visual-file-input"
                    className="cursor-pointer flex flex-col items-center justify-center gap-2"
                  >
                    <UploadCloud className="w-8 h-8 text-blue-600" />
                    <span className="text-sm font-medium text-slate-800">
                      {selectedFile ? selectedFile.name : 'Click to upload image'}
                    </span>
                    <span className="text-xs text-slate-500">Supports JPG, PNG, WEBP (Max 20MB)</span>
                  </label>
                </div>

                {/* Sample Preset Buttons */}
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-slate-500 font-medium">Quick Presets:</span>
                  <button
                    type="button"
                    onClick={() => loadSampleImage('helmet')}
                    className="text-xs px-2.5 py-1 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors"
                  >
                    Worker Missing Helmet
                  </button>
                  <button
                    type="button"
                    onClick={() => loadSampleImage('hotwork')}
                    className="text-xs px-2.5 py-1 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition-colors"
                  >
                    Hot Work Scene
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Select Existing Analysis Record
                </label>
                {loadingAnalyses ? (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Loading past inspection records...</span>
                  </div>
                ) : recentAnalyses && recentAnalyses.length > 0 ? (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {recentAnalyses.map((rec) => (
                      <div
                        key={rec.id}
                        onClick={() => handleSelectRecentAnalysis(rec.id)}
                        className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between ${
                          selectedAnalysisId === rec.id
                            ? 'bg-blue-50 border-blue-400 text-blue-900 shadow-xs'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ImageIcon className="w-4 h-4 text-blue-600 shrink-0" />
                          <div className="truncate">
                            <span className="font-semibold block truncate">
                              {rec.original_filename || `Analysis ${rec.id.slice(0, 8)}`}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(rec.created_at).toLocaleDateString()} • {rec.violation_count} violation(s)
                            </span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase shrink-0 ${
                            rec.violation_count > 0
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {rec.violation_count > 0 ? `${rec.violation_count} Violations` : 'Compliant'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                    No past visual analyses found. Please use the Upload mode above.
                  </div>
                )}
              </div>
            )}

            {/* Repository & Configuration */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Target Policy Repository
                </label>
                <select
                  value={selectedRepoId}
                  onChange={(e) => setSelectedRepoId(e.target.value)}
                  className="input text-sm"
                >
                  <option value="">All Repositories (Global Search)</option>
                  {repositories?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.document_count} doc{r.document_count === 1 ? '' : 's'})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Policies and rules will be retrieved from the chosen safety library.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Detection Confidence Threshold
                  </label>
                  <span className="text-xs font-mono font-bold text-blue-700">
                    {Math.round(confidence * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.10"
                  max="0.80"
                  step="0.05"
                  value={confidence}
                  onChange={(e) => setConfidence(parseFloat(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={
                    (inputMode === 'upload' && !selectedFile) ||
                    (inputMode === 'history' && !selectedAnalysisId) ||
                    auditMutation.isPending
                  }
                  className="btn-primary w-full py-2.5 shadow-sm"
                >
                  {auditMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing Visuals &amp; Retrieving Policies...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Run Multimodal Safety Audit</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Pre-run Image Preview */}
      {previewUrl && !data && (
        <div className="card bg-white border border-slate-200">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Selected Frame Preview
          </h3>
          <div className="flex justify-center bg-slate-100 rounded-lg p-2 max-h-80 overflow-hidden">
            <img
              src={previewUrl}
              alt="Workplace preview"
              className="max-h-72 object-contain rounded"
            />
          </div>
        </div>
      )}

      {/* Results Section */}
      {data && (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-blue-900">Multimodal Inspection Completed</h4>
              <p className="text-xs text-blue-800 mt-0.5 leading-relaxed">
                {data.multimodal_summary}
              </p>
            </div>
          </div>

          {/* Detections & Annotated View */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Visual Frame */}
            <div className="card bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">Computer Vision Detections</h3>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  Workers: {data.detected_workers_count}
                </span>
              </div>

              <div className="bg-slate-100 rounded-lg p-2 flex justify-center max-h-96 overflow-hidden">
                <img
                  src={
                    data.image_url
                      ? data.image_url.startsWith('http')
                        ? data.image_url
                        : `http://127.0.0.1:8000${data.image_url}`
                      : previewUrl || ''
                  }
                  alt="Annotated workplace"
                  className="max-h-88 object-contain rounded shadow-xs"
                />
              </div>

              {/* Detected Items Chips */}
              <div className="pt-2">
                <span className="text-xs font-semibold text-slate-500 block mb-2">
                  Identified Objects &amp; PPE:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {data.visual_findings.map((item, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                        item.status === 'VIOLATION'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : item.status === 'COMPLIANT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {item.status === 'VIOLATION' ? (
                        <AlertTriangle className="w-3 h-3 text-red-600" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      )}
                      <span>
                        {item.label} ({Math.round(item.confidence * 100)}%)
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Identified Violations & Mapped Rules */}
            <div className="card bg-white border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Identified Safety Violations ({data.violations_count})
                  </h3>
                </div>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                    data.compliance_score >= 80
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  Compliance: {data.compliance_score}%
                </span>
              </div>

              {data.identified_violations.length === 0 ? (
                <div className="p-6 text-center text-slate-500 bg-emerald-50/50 rounded-lg border border-emerald-200">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-emerald-900">
                    No safety violations detected!
                  </p>
                  <p className="text-xs text-emerald-700 mt-1">
                    Workers in the frame appear compliant with mandatory safety policies.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 overflow-y-auto max-h-[380px] pr-1">
                  {data.identified_violations.map((v) => (
                    <div
                      key={v.violation_id}
                      className="p-3.5 rounded-lg border border-red-200 bg-red-50/40 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-red-900">{v.title}</span>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-red-100 text-red-800">
                          {v.severity} Severity
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{v.description}</p>

                      {/* Mapped Safety Rule */}
                      {v.mapped_rule_citation && (
                        <div className="mt-2 p-2.5 rounded bg-white border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 text-blue-700 font-semibold">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>
                              Retrieved Rule: {v.mapped_rule_citation.document_name} (Page{' '}
                              {v.mapped_rule_citation.page_number})
                            </span>
                          </div>
                          <p className="text-slate-600 text-[11px] italic">
                            "{v.mapped_rule_citation.rule_text}"
                          </p>
                        </div>
                      )}

                      <div className="text-[11px] text-slate-800 pt-1 font-medium">
                        <strong className="text-slate-900">Recommended Action:</strong>{' '}
                        {v.recommended_action}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Retrieved Safety Rules from Selected Documents */}
          <div className="card bg-white border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
              <FileSearch className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">
                All Relevant Safety Rules Retrieved from Document Repository
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.retrieved_safety_rules.map((rule, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition-colors text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 truncate">
                      {rule.document_name}
                    </span>
                    <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-mono">
                      Page {rule.page_number}
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px] line-clamp-3">"{rule.rule_text}"</p>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-[10px] text-slate-500">
                    <span>{rule.repository_name}</span>
                    <span className="font-medium text-blue-600">
                      Score: {Math.round(rule.relevance_score * 100)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actionable Recommendations */}
          <div className="card bg-white border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Actionable Safety Recommendations
            </h3>
            <ul className="space-y-2">
              {data.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center shrink-0 text-[11px]">
                    {idx + 1}
                  </span>
                  <span className="pt-0.5">{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
