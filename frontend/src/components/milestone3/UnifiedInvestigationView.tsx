import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShieldAlert,
  UploadCloud,
  FileSearch,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  Play,
  Loader2,
  FileText,
  Download,
  Info,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Send,
  Camera,
  Flame,
  HardHat,
  ArrowRight,
  ExternalLink,
  Clock,
  Check,
  Trash2,
  Eye,
  PlusCircle,
  FileCheck,
  Shield,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../../services/milestone3Service';
import { documentService } from '../../services/documentService';
import {
  InvestigationDetailResponse,
  InvestigationNodeExecution,
  Milestone3QAResponse,
} from '../../types/milestone3';
import { DocumentItem } from '../../types/document';
import { getMediaUrl } from '../../utils/media';

interface PresetItem {
  title: string;
  badge: string;
  description: string;
  drawType: 'helmet' | 'hotwork' | 'compliant';
}

const PRESET_SCENARIOS: PresetItem[] = [
  {
    title: 'Worker Missing Helmet & Vest',
    badge: 'Critical Hazard',
    description:
      'Worker operating near industrial staging and moving machinery without required safety helmet and high-visibility vest.',
    drawType: 'helmet',
  },
  {
    title: 'Hot Work Sparking Near Chemicals',
    badge: 'Fire & Chemical',
    description:
      'Torch cutting and grinding operations occurring within 10ft of flammable chemical storage cabinets without fire blanket.',
    drawType: 'hotwork',
  },
  {
    title: 'Compliant Worker Shift Walkthrough',
    badge: 'Compliant Baseline',
    description:
      'Standard pre-shift inspection in fabrication workshop. Worker wearing required ANSI hardhat, high-vis vest, and safety boots.',
    drawType: 'compliant',
  },
];

export const UnifiedInvestigationView: React.FC = () => {
  const queryClient = useQueryClient();

  // Investigation input state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [incidentDescription, setIncidentDescription] = useState<string>('');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [confidence, setConfidence] = useState<number>(0.25);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);

  // Document repository section state
  const [isRepoSectionOpen, setIsRepoSectionOpen] = useState<boolean>(true);
  const [uploadDocFile, setUploadDocFile] = useState<File | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState<boolean>(false);

  // Policy Q&A state
  const [qaQuestion, setQaQuestion] = useState<string>('');
  const [qaResponse, setQaResponse] = useState<Milestone3QAResponse | null>(null);
  const [isAskingQa, setIsAskingQa] = useState<boolean>(false);

  // Fetch repositories
  const { data: repositories } = useQuery({
    queryKey: ['investigation-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  // Automatically select first repo if none selected
  const activeRepoId = selectedRepoId || (repositories && repositories.length > 0 ? repositories[0].id : '');

  // Fetch documents for the active repository
  const { data: repoDocuments, refetch: refetchDocuments } = useQuery({
    queryKey: ['repo-documents', activeRepoId],
    queryFn: () => documentService.getDocuments(activeRepoId || undefined),
    enabled: !!activeRepoId,
  });

  // Start Safety Investigation Mutation
  const investigationMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) {
        throw new Error('Please select or upload a workplace image.');
      }
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (incidentDescription.trim()) {
        formData.append('incident_description', incidentDescription.trim());
      }
      if (activeRepoId) {
        formData.append('repository_id', activeRepoId);
      }
      formData.append('confidence_threshold', String(confidence));

      return await milestone3Service.startSafetyInvestigation(formData);
    },
    onSuccess: (data) => {
      toast.success(`Investigation completed: ${data.investigation_id}`);
      queryClient.invalidateQueries({ queryKey: ['recent-investigations'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.detail || err?.message || 'Investigation pipeline failed.';
      toast.error(msg);
    },
  });

  const investigation = investigationMutation.data;

  // File handler for workplace image
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const handleClearImage = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  // Preset Scenario generator
  const handleSelectPreset = (preset: PresetItem) => {
    setIncidentDescription(preset.description);

    // Create a real mock canvas test image matching preset
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (preset.drawType === 'helmet') {
        ctx.fillStyle = '#64748B';
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(160, 100, 320, 300);
        ctx.fillStyle = '#1E293B';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('INDUSTRIAL WORKPLACE TEST IMAGE', 140, 60);
        ctx.fillStyle = '#DC2626';
        ctx.font = '16px sans-serif';
        ctx.fillText('Missing Helmet & High-Vis Vest Demonstration', 150, 430);
      } else if (preset.drawType === 'hotwork') {
        ctx.fillStyle = '#7C2D12';
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = '#F59E0B';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('HOT WORK OPERATION & CHEMICAL RISK', 120, 80);
      } else {
        ctx.fillStyle = '#1E3A8A';
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = '#10B981';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('COMPLIANT OPERATIONAL SHIFT WALKTHROUGH', 90, 80);
      }

      canvas.toBlob((blob) => {
        if (blob) {
          const file = new File([blob], `${preset.drawType}_scenario.jpg`, {
            type: 'image/jpeg',
          });
          setSelectedFile(file);
          setPreviewUrl(URL.createObjectURL(file));
          toast.success(`Loaded preset scenario: ${preset.title}`);
        }
      }, 'image/jpeg');
    }
  };

  // Upload Document to active repository
  const handleUploadDocument = async () => {
    if (!uploadDocFile) {
      toast.error('Please choose a PDF, DOCX, or TXT file to upload.');
      return;
    }
    if (!activeRepoId) {
      toast.error('Please select an active repository first.');
      return;
    }

    setIsUploadingDoc(true);
    try {
      await documentService.uploadDocument(uploadDocFile, activeRepoId);
      toast.success(`Uploaded and indexed ${uploadDocFile.name} successfully!`);
      setUploadDocFile(null);
      refetchDocuments();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to upload document.';
      toast.error(msg);
    } finally {
      setIsUploadingDoc(false);
    }
  };

  // Delete Document
  const handleDeleteDocument = async (docId: string, docName: string) => {
    if (!window.confirm(`Are you sure you want to delete "${docName}" from the repository?`)) {
      return;
    }
    try {
      await documentService.deleteDocument(docId);
      toast.success(`Document deleted: ${docName}`);
      refetchDocuments();
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Failed to delete document.';
      toast.error(msg);
    }
  };

  // Ask Safety Document Question (Policy Q&A)
  const handleAskQuestion = async (qText?: string) => {
    const question = qText || qaQuestion;
    if (!question.trim()) {
      toast.error('Please enter a question to query safety documents.');
      return;
    }

    setIsAskingQa(true);
    try {
      const res = await milestone3Service.askRagQA(
        question.trim(),
        activeRepoId || undefined,
        undefined,
        investigation?.investigation_id
      );
      setQaResponse(res);
      toast.success('Generated response grounded in safety documents.');
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || 'Q&A request failed.';
      toast.error(msg);
    } finally {
      setIsAskingQa(false);
    }
  };

  // Helper colors
  const getRiskColor = (level: string) => {
    switch (level?.toUpperCase()) {
      case 'CRITICAL':
        return 'text-red-700 bg-red-50 border-red-200';
      case 'HIGH':
        return 'text-orange-700 bg-orange-50 border-orange-200';
      case 'MEDIUM':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      default:
        return 'text-green-700 bg-green-50 border-green-200';
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-600 text-white shadow-xs flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>Safety Intelligence</span>
            </span>
            <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
              Unified Multimodal Investigation
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            AI Workplace Safety Investigation System
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            One connected safety investigation pipeline: Workplace Image Upload → Computer Vision PPE Detection → RAG Regulatory Policy Retrieval → LangGraph Risk Assessment → Corrective Actions → Official Safety Dossier.
          </p>
        </div>

        <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
            <span>End-to-End Safety Investigation</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Grounded Policy Cross-Reference</span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
            <span>LangGraph Agentic Orchestration</span>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SECTION A: SAFETY DOCUMENT REPOSITORY */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div
          onClick={() => setIsRepoSectionOpen(!isRepoSectionOpen)}
          className="p-5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between cursor-pointer hover:bg-slate-100/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Section A: Safety Document Repository</h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                  {repoDocuments ? `${repoDocuments.length} Documents` : 'Knowledge Base'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload and manage statutory safety manuals, OSHA standards, and facility SOPs (PDF, DOCX, TXT) used for RAG policy retrieval.
              </p>
            </div>
          </div>
          <button className="text-slate-500 hover:text-slate-800 p-1">
            {isRepoSectionOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
        </div>

        {isRepoSectionOpen && (
          <div className="p-6 space-y-6">
            {/* Repository Select & Upload Form */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Repository Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Target Safety Repository
                </label>
                <select
                  value={activeRepoId}
                  onChange={(e) => setSelectedRepoId(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  {repositories?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.document_count ?? 0} docs)
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 leading-normal">
                  RAG retrieval queries will search vectorized text chunks indexed under this repository.
                </p>
              </div>

              {/* Upload Document Box */}
              <div className="lg:col-span-2 space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Upload Safety Document (PDF, DOCX, TXT)
                </label>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative flex-1 w-full">
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt"
                      onChange={(e) => setUploadDocFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer border border-slate-200 rounded-xl p-1 bg-slate-50"
                    />
                  </div>
                  <button
                    onClick={handleUploadDocument}
                    disabled={!uploadDocFile || isUploadingDoc}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-xs shrink-0"
                  >
                    {isUploadingDoc ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Indexing &amp; Embedding...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-4 h-4" />
                        <span>Upload &amp; Index</span>
                      </>
                    )}
                  </button>
                </div>
                {uploadDocFile && (
                  <p className="text-[11px] text-blue-600 font-medium">
                    Ready to upload: <b>{uploadDocFile.name}</b> ({(uploadDocFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>
            </div>

            {/* Document List Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Indexed Safety Documents</span>
                <span className="text-[11px] text-slate-500">{repoDocuments?.length || 0} active document(s)</span>
              </div>
              {repoDocuments && repoDocuments.length > 0 ? (
                <div className="divide-y divide-slate-100 overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50/50 text-slate-500 uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="px-4 py-2">Document Name</th>
                        <th className="px-4 py-2">Size</th>
                        <th className="px-4 py-2">Chunks</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2">Uploaded</th>
                        <th className="px-4 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {repoDocuments.map((doc: DocumentItem) => (
                        <tr key={doc.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-2.5 font-semibold text-slate-800 flex items-center gap-2">
                            <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="truncate max-w-xs">{doc.original_filename}</span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">
                            {doc.file_size_bytes ? `${(doc.file_size_bytes / 1024).toFixed(1)} KB` : 'N/A'}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                              {doc.chunk_count ?? 1} chunks
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-[10px] font-bold flex items-center gap-1 w-fit">
                              <Check className="w-3 h-3" />
                              <span>Vectorized</span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">
                            {new Date(doc.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              onClick={() => handleDeleteDocument(doc.id, doc.original_filename)}
                              className="text-red-500 hover:text-red-700 p-1 rounded-md hover:bg-red-50 transition-colors"
                              title="Delete Document"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 space-y-1">
                  <FileText className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600">No documents uploaded yet in this repository.</p>
                  <p className="text-[11px] text-slate-400">
                    Upload a safety manual above, or statutory baseline OSHA standards will be utilized during investigation.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SECTION B: IMAGE-BASED SAFETY INVESTIGATION SETUP */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Section B: Image-Based Safety Investigation</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a workplace evidence image. The complete pipeline will detect actual PPE violations, retrieve matching policies, and run the LangGraph risk assessment.
            </p>
          </div>
        </div>

        {/* Preset Scenarios Buttons */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Quick Test Scenarios (Optional)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PRESET_SCENARIOS.map((preset) => (
              <button
                key={preset.title}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 transition-all flex flex-col justify-between space-y-2 group"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-bold text-slate-800 group-hover:text-blue-700">
                    {preset.title}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white border border-slate-200 text-slate-600">
                    {preset.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Image Upload Dropzone & Incident Description */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Upload Box */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Workplace Image Evidence *
            </label>
            <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-4 bg-slate-50/50 flex flex-col items-center justify-center text-center transition-colors min-h-[190px]">
              {previewUrl ? (
                <div className="relative w-full flex flex-col items-center">
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="max-h-40 rounded-lg object-contain shadow-xs border border-slate-200"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-600 font-medium truncate max-w-[200px]">
                      {selectedFile?.name}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="text-red-500 hover:text-red-700 text-xs font-bold p-1 rounded-md hover:bg-red-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer flex flex-col items-center space-y-2 w-full h-full justify-center">
                  <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-blue-600 hover:underline">
                      Click to upload workplace image
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">Supports JPG, PNG, WEBP</p>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Context & Description Input */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Optional Incident Context
              </label>
              <textarea
                rows={4}
                value={incidentDescription}
                onChange={(e) => setIncidentDescription(e.target.value)}
                placeholder="Enter any additional observations (e.g. operational zone, task performed, weather conditions)..."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-800 resize-none"
              />
            </div>

            {/* Confidence Slider */}
            <div>
              <div className="flex justify-between items-center mb-1 text-xs">
                <span className="font-bold text-slate-700">Detection Confidence Threshold</span>
                <span className="font-bold text-blue-600">{Math.round(confidence * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.15"
                max="0.85"
                step="0.05"
                value={confidence}
                onChange={(e) => setConfidence(parseFloat(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Start Investigation CTA */}
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={() => investigationMutation.mutate()}
            disabled={!selectedFile || investigationMutation.isPending}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all"
          >
            {investigationMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Running Full LangGraph Investigation Pipeline...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>Start Automated Safety Investigation</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* INVESTIGATION RESULTS SECTION (WHEN COMPLETE) */}
      {/* ------------------------------------------------------------- */}
      {investigation && (
        <div className="space-y-8 animate-in fade-in duration-300">
          {/* Executive Overview Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200">
                  {investigation.investigation_id}
                </span>
                <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${getRiskColor(investigation.risk_level)}`}>
                  {investigation.risk_level} RISK ({investigation.risk_score}/100)
                </span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {investigation.compliance_score}% Compliance
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Official Safety Investigation Report
              </h2>
              <p className="text-xs text-slate-500 max-w-xl">
                {investigation.final_dossier.incident_summary}
              </p>
            </div>

            {/* Download PDF Button */}
            <div className="shrink-0">
              <a
                href={milestone3Service.getInvestigationPdfUrl(investigation.investigation_id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Official Dossier (PDF)</span>
              </a>
            </div>
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 1: VISUAL INSPECTION RESULTS (ORIGINAL VS YOLO ANNOTATED) */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Visual Inspection Results</h3>
              </div>
              
              {/* Mandatory Visual Legend */}
              <div className="flex items-center gap-3 text-xs bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                <span className="font-semibold text-slate-700">Legend:</span>
                <span className="flex items-center gap-1.5 font-bold text-green-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block shadow-xs" />
                  Green = Compliant
                </span>
                <span className="flex items-center gap-1.5 font-bold text-red-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block shadow-xs" />
                  Red = Safety Violation
                </span>
                <span className="flex items-center gap-1.5 font-bold text-yellow-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 inline-block shadow-xs" />
                  Yellow = Uncertain
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
              {/* A. Original Uploaded Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-blue-100 text-blue-700 text-xs flex items-center justify-center font-extrabold">A</span>
                    Original Uploaded Image
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {investigation.original_filename}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center min-h-[300px] max-h-[460px] shadow-inner">
                  <img
                    src={getMediaUrl(investigation.original_image_url)}
                    alt="Original Uploaded Image"
                    className="max-h-[460px] w-full object-contain"
                  />
                </div>
              </div>

              {/* B. YOLO Annotated Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-purple-100 text-purple-700 text-xs flex items-center justify-center font-extrabold">B</span>
                    YOLO Annotated Image
                  </span>
                  <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                    {investigation.detected_workers_count} Worker(s) · {investigation.violations_count} Violation(s)
                  </span>
                </div>
                <div className="border-2 border-slate-300 rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center min-h-[300px] max-h-[460px] shadow-inner relative group">
                  <img
                    src={getMediaUrl(investigation.annotated_image_url || investigation.original_image_url)}
                    alt="YOLO Annotated Image"
                    className="max-h-[460px] w-full object-contain"
                  />
                  <a
                    href={getMediaUrl(investigation.annotated_image_url || investigation.original_image_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-bold backdrop-blur-sm shadow-md flex items-center gap-1.5 transition-all opacity-90 hover:opacity-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Full Resolution</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Individual Worker Status Row */}
            <div className="pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Worker PPE Assessment Breakdown:
              </span>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: investigation.detected_workers_count || 1 }).map((_, wIdx) => {
                  const workerNum = wIdx + 1;
                  const workerViolations = investigation.identified_violations.filter(
                    (v) => v.title.toLowerCase().includes(`worker #${workerNum}`) ||
                           v.title.toLowerCase().includes(`worker ${workerNum}`) ||
                           v.title.toLowerCase().includes(`worker-00${workerNum}`)
                  );
                  const isCompliant = workerViolations.length === 0;

                  return (
                    <div
                      key={workerNum}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold ${
                        isCompliant
                          ? 'bg-green-50 text-green-800 border-green-200'
                          : 'bg-red-50 text-red-800 border-red-200'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          isCompliant ? 'bg-green-500' : 'bg-red-500 animate-pulse'
                        }`}
                      />
                      <span>
                        Worker {workerNum} –{' '}
                        {isCompliant
                          ? 'COMPLIANT (All PPE Worn)'
                          : workerViolations.map((v) => v.category.replace('_', ' ').toUpperCase()).join(', ') + ' MISSING'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 2: DETECTED SAFETY VIOLATIONS */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-orange-600" />
              <h3 className="text-base font-bold text-slate-900">Section 2: Detected Safety Infractions</h3>
            </div>

            {investigation.identified_violations && investigation.identified_violations.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {investigation.identified_violations.map((viol) => (
                  <div
                    key={viol.violation_id}
                    className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-red-800">{viol.title}</span>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-red-100 text-red-700 uppercase">
                          {viol.severity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{viol.description}</p>
                    </div>
                    <div className="pt-2 border-t border-red-100 text-[11px] text-slate-500 space-y-1">
                      <div><b>Evidence:</b> {viol.visual_evidence}</div>
                      <div><b>Immediate Action:</b> {viol.recommended_action}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-green-50 border border-green-200 text-center space-y-1">
                <CheckCircle2 className="w-8 h-8 text-green-600 mx-auto" />
                <h4 className="text-xs font-bold text-green-800">Clean Compliance — Zero PPE Violations</h4>
                <p className="text-xs text-green-700">
                  The computer vision model verified that all observed personnel adhere to safety gear standards.
                </p>
              </div>
            )}
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 3: RELEVANT SAFETY POLICIES (RAG RETRIEVAL) */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileSearch className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900">Section 3: Relevant Governing Safety Policies</h3>
            </div>
            <p className="text-xs text-slate-500">
              Statutory regulations and standard operating procedures retrieved dynamically using the detected violations as search queries.
            </p>

            {investigation.retrieved_policies && investigation.retrieved_policies.length > 0 ? (
              <div className="space-y-3">
                {investigation.retrieved_policies.map((pol, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800">{pol.document_name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">
                          Page {pol.page_number}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-500">
                        Match Score: {Math.round(pol.relevance_score * 100)}%
                      </span>
                    </div>
                    <blockquote className="text-xs text-slate-700 italic border-l-2 border-blue-500 pl-3 leading-relaxed">
                      "{pol.rule_text}"
                    </blockquote>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl">
                No relevant policy found in the uploaded documents.
              </div>
            )}
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 4: RISK ASSESSMENT */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <h3 className="text-base font-bold text-slate-900">Section 4: Multi-Factor Risk Assessment</h3>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center gap-3">
                <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${getRiskColor(investigation.risk_level)}`}>
                  {investigation.risk_level} SEVERITY
                </span>
                <span className="text-xs font-bold text-slate-700">
                  Calculated Risk Score: {investigation.risk_score} / 100
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {investigation.risk_explanation}
              </p>
            </div>

            {/* Hazard Breakdown Table */}
            {investigation.hazard_breakdown && investigation.hazard_breakdown.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Identified Hazard</th>
                      <th className="px-4 py-2.5">Severity</th>
                      <th className="px-4 py-2.5">Potential Consequence</th>
                      <th className="px-4 py-2.5">Risk Contribution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {investigation.hazard_breakdown.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="px-4 py-2.5 font-bold text-slate-800">{item.hazard_name}</td>
                        <td className="px-4 py-2.5 font-bold text-slate-700">{item.severity}</td>
                        <td className="px-4 py-2.5 text-slate-600">{item.potential_consequence}</td>
                        <td className="px-4 py-2.5 text-slate-500">{item.risk_contribution}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 5: PRECAUTIONS AND CORRECTIVE ACTIONS */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900">Section 5: Precautions &amp; Prioritized Actions</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {investigation.corrective_actions?.map((action) => (
                <div
                  key={action.action_id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{action.title}</span>
                      <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        action.priority === 'IMMEDIATE'
                          ? 'bg-red-100 text-red-700'
                          : action.priority === 'HIGH'
                          ? 'bg-orange-100 text-orange-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>
                        {action.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{action.action_text}</p>
                  </div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pt-2 border-t border-slate-200">
                    Control: {action.control_type.replace('_', ' ')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ----------------------------------------------------------- */}
          {/* SECTION 6: LANGGRAPH ORCHESTRATION TIMELINE */}
          {/* ----------------------------------------------------------- */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Section 6: LangGraph Investigation Pipeline</h3>
              </div>
              <span className="text-xs font-medium text-slate-500">
                6-Node StateGraph Execution
              </span>
            </div>

            <div className="space-y-2">
              {investigation.execution_timeline?.map((node: InvestigationNodeExecution, index: number) => {
                const isExpanded = expandedNodeId === node.node_id;
                return (
                  <div
                    key={node.node_id}
                    className="border border-slate-200 rounded-xl overflow-hidden transition-all"
                  >
                    <div
                      onClick={() => setExpandedNodeId(isExpanded ? null : node.node_id)}
                      className="px-4 py-3 bg-slate-50/80 flex items-center justify-between cursor-pointer hover:bg-slate-100/60"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-green-100 text-green-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <div>
                          <span className="text-xs font-bold text-slate-900">{node.name}</span>
                          <p className="text-[11px] text-slate-500 mt-0.5">{node.processing_description}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] text-slate-400 font-mono">{node.execution_time_ms} ms</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                          {node.status.toUpperCase()}
                        </span>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 bg-white border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div>
                          <span className="font-bold text-slate-700 block mb-1">Node Inputs:</span>
                          <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] overflow-x-auto max-h-48 font-mono">
                            {JSON.stringify(node.input_data, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <span className="font-bold text-slate-700 block mb-1">Node Outputs:</span>
                          <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] overflow-x-auto max-h-48 font-mono">
                            {JSON.stringify(node.output_data, null, 2)}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* SECTION G: RAG QUESTION ANSWERING ("ASK SAFETY DOCUMENTS") */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Ask Safety Documents (Policy Q&amp;A)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ask questions grounded directly in your uploaded safety policy repository. Responses cite exact sources and page references.
            </p>
          </div>
        </div>

        {/* Quick Suggestion Chips */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Suggested Safety Questions
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              'What are the mandatory PPE requirements?',
              'What precautions are required when operating heavy machinery?',
              'What are the safety requirements for working at heights?',
              'What should workers do during a chemical spill?',
            ].map((suggestedQ) => (
              <button
                key={suggestedQ}
                type="button"
                onClick={() => {
                  setQaQuestion(suggestedQ);
                  handleAskQuestion(suggestedQ);
                }}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-slate-600 transition-colors"
              >
                {suggestedQ}
              </button>
            ))}
          </div>
        </div>

        {/* Question Input */}
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={qaQuestion}
            onChange={(e) => setQaQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAskQuestion()}
            placeholder="Ask any question about safety rules, PPE protocols, or emergency standards..."
            className="flex-1 text-xs px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-slate-800"
          />
          <button
            onClick={() => handleAskQuestion()}
            disabled={!qaQuestion.trim() || isAskingQa}
            className="px-6 py-3 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-xs shrink-0"
          >
            {isAskingQa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Ask Policy</span>
          </button>
        </div>

        {/* Q&A Answer Card */}
        {qaResponse && (
          <div className="p-5 rounded-xl border border-blue-200 bg-blue-50/30 space-y-3 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>AI Grounded Answer:</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                {qaResponse.searched_chunks_count} Chunks Evaluated
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {qaResponse.answer}
            </p>

            {qaResponse.sources && qaResponse.sources.length > 0 && (
              <div className="pt-3 border-t border-blue-100 space-y-2">
                <span className="text-[11px] font-bold text-slate-600">Retrieved Policy References:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {qaResponse.sources.map((s, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] space-y-1">
                      <div className="font-bold text-slate-800 flex items-center justify-between">
                        <span>{s.document_name}</span>
                        <span className="text-slate-400">Page {s.page_number}</span>
                      </div>
                      <p className="text-slate-500 line-clamp-2 italic">"{s.rule_text}"</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
