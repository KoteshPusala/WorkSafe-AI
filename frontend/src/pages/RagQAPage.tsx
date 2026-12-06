import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  Send,
  Loader2,
  BookOpen,
  FileText,
  CheckCircle2,
  Upload,
  Trash2,
  Eye,
  PlusCircle,
  Info,
  AlertCircle,
  Search,
  ChevronDown,
  ChevronUp,
  Sparkles,
  FileSearch,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../services/milestone3Service';
import { documentService } from '../services/documentService';
import { Milestone3QAResponse } from '../types/milestone3';
import { DocumentItem } from '../types/document';

export const RagQAPage: React.FC = () => {
  const queryClient = useQueryClient();

  // Repository & doc state
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [uploadDocFile, setUploadDocFile] = useState<File | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);

  // Q&A state
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<{ q: string; res: Milestone3QAResponse }[]>([]);
  const [isAsking, setIsAsking] = useState(false);

  // Repositories
  const { data: repositories } = useQuery({
    queryKey: ['rag-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  const activeRepoId = selectedRepoId || (repositories?.[0]?.id ?? '');

  // Documents in active repo
  const { data: documents, refetch: refetchDocuments } = useQuery({
    queryKey: ['rag-documents', activeRepoId],
    queryFn: () => documentService.getDocuments(activeRepoId || undefined),
    enabled: !!activeRepoId,
  });

  const handleUploadDoc = async () => {
    if (!uploadDocFile || !activeRepoId) {
      toast.error('Select a repository and choose a document file.');
      return;
    }
    setIsUploadingDoc(true);
    try {
      await milestone3Service.uploadDocument(uploadDocFile, activeRepoId);
      toast.success(`"${uploadDocFile.name}" indexed into vector store!`);
      setUploadDocFile(null);
      refetchDocuments();
    } catch {
      toast.error('Document upload failed. Try again.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDeleteDoc = async (doc: DocumentItem) => {
    if (!confirm(`Delete "${doc.original_filename}"? This will remove its embeddings.`)) return;
    try {
      await documentService.deleteDocument(doc.id);
      toast.success('Document removed from knowledge base.');
      refetchDocuments();
    } catch {
      toast.error('Failed to delete document.');
    }
  };

  const handleAskQuestion = async () => {
    if (!question.trim()) return;
    const q = question.trim();
    setIsAsking(true);
    setQuestion('');
    try {
      const res = await milestone3Service.askRagQA(
        q,
        activeRepoId || undefined,
      );
      setQaHistory((prev) => [{ q, res }, ...prev]);
    } catch {
      toast.error('Query failed. Please try again.');
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-6 px-4">
      {/* Header */}
      <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
          <Sparkles className="w-6 h-6 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">RAG Safety Policy Assistant</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload safety policy documents · Build a semantic vector index · Ask questions grounded in your policies
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ── Left Panel: Document Repository ──── */}
        <div className="lg:col-span-2 space-y-4">

          {/* Repository Selector */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-800">Safety Document Repository</h2>
            </div>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              value={selectedRepoId}
              onChange={(e) => setSelectedRepoId(e.target.value)}
            >
              {repositories?.map((r: { id: string; name: string; description?: string }) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            {repositories && (
              <p className="text-[11px] text-slate-400">{repositories.find(r => r.id === activeRepoId)?.description || 'Select a repository to view documents'}</p>
            )}
          </div>

          {/* Upload Document */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-800">Upload Policy Document</h2>
            </div>
            <div
              className="border-2 border-dashed border-slate-200 rounded-lg p-4 text-center cursor-pointer hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
              onClick={() => document.getElementById('rag-doc-input')?.click()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) setUploadDocFile(f);
              }}
              onDragOver={(e) => e.preventDefault()}
            >
              <input
                id="rag-doc-input"
                type="file"
                accept=".pdf,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setUploadDocFile(f);
                }}
              />
              {uploadDocFile ? (
                <div className="space-y-1">
                  <FileText className="w-6 h-6 mx-auto text-emerald-500" />
                  <p className="text-xs font-medium text-slate-700">{uploadDocFile.name}</p>
                  <p className="text-[11px] text-slate-400">{(uploadDocFile.size / 1024).toFixed(0)} KB</p>
                </div>
              ) : (
                <div className="text-slate-400 space-y-1">
                  <Upload className="w-6 h-6 mx-auto" />
                  <p className="text-xs">Drop a document or click to browse</p>
                  <p className="text-[11px]">PDF · DOCX · TXT</p>
                </div>
              )}
            </div>
            <button
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              onClick={handleUploadDoc}
              disabled={!uploadDocFile || !activeRepoId || isUploadingDoc}
            >
              {isUploadingDoc ? <><Loader2 className="w-4 h-4 animate-spin" />Indexing…</> : <><PlusCircle className="w-4 h-4" />Index Document</>}
            </button>
            <p className="text-[11px] text-slate-400 text-center">Documents are chunked, embedded, and stored in the vector database for semantic retrieval.</p>
          </div>

          {/* Document List */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-semibold text-slate-800">Indexed Documents</h2>
              </div>
              <span className="text-[11px] text-slate-400 font-mono bg-slate-100 px-2 py-0.5 rounded-full">{documents?.length ?? 0}</span>
            </div>
            {(!documents || documents.length === 0) ? (
              <div className="text-center py-6 text-slate-400 space-y-1">
                <BookOpen className="w-7 h-7 mx-auto opacity-30" />
                <p className="text-xs">No documents indexed yet.</p>
                <p className="text-[11px]">Upload a safety policy PDF to get started.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {documents.map((doc: DocumentItem) => (
                  <div key={doc.id} className="border border-slate-100 rounded-lg overflow-hidden">
                    <div className="flex items-center gap-2 p-2.5">
                      <div className="w-7 h-7 rounded bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5 text-blue-500" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-700 truncate">{doc.original_filename}</p>
                        <p className="text-[11px] text-slate-400">{doc.chunk_count} chunks indexed</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded"
                          onClick={() => setExpandedDocId(expandedDocId === doc.id ? null : doc.id)}
                          title="View details"
                        ><Eye className="w-3.5 h-3.5" /></button>
                        <button
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                          onClick={() => handleDeleteDoc(doc)}
                          title="Delete document"
                        ><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    {expandedDocId === doc.id && (
                      <div className="bg-slate-50 border-t border-slate-100 px-3 py-2 space-y-1">
                        <p className="text-[11px] text-slate-500"><span className="font-medium">ID:</span> {doc.id}</p>
                        <p className="text-[11px] text-slate-500"><span className="font-medium">Chunks:</span> {doc.chunk_count}</p>
                        <div className="flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                          <span className="text-[11px] text-green-700 font-medium">Vector indexed</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Right Panel: Q&A Interface ──────── */}
        <div className="lg:col-span-3 space-y-4">

          {/* Q&A Input */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-800">Ask Your Safety Documents</h2>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400 placeholder-slate-400"
                placeholder="e.g. What are the mandatory PPE requirements for welding operations?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !isAsking) handleAskQuestion(); }}
              />
              <button
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                onClick={handleAskQuestion}
                disabled={isAsking || !question.trim()}
              >
                {isAsking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Ask
              </button>
            </div>
            <div className="bg-slate-50 rounded-lg p-2.5 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Answers are generated exclusively from indexed safety documents using semantic search. If no relevant content is found, the system will tell you explicitly instead of fabricating an answer.
              </p>
            </div>
          </div>

          {/* Loading */}
          {isAsking && (
            <div className="bg-white rounded-xl border border-emerald-200 p-6 text-center space-y-2">
              <Loader2 className="w-6 h-6 mx-auto animate-spin text-emerald-500" />
              <p className="text-sm text-emerald-700 font-medium">Searching knowledge base…</p>
              <p className="text-xs text-slate-400">Semantic retrieval + answer synthesis in progress</p>
            </div>
          )}

          {/* Q&A History */}
          {qaHistory.length === 0 && !isAsking && (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 space-y-3">
              <Search className="w-9 h-9 mx-auto opacity-30" />
              <p className="text-sm">Ask a question about your safety policies above</p>
              <p className="text-xs">Answers will appear here with source citations from your documents</p>
            </div>
          )}

          <div className="space-y-4">
            {qaHistory.map(({ q, res }, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Question */}
                <div className="bg-emerald-50 border-b border-emerald-100 px-4 py-3 flex items-start gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  <p className="text-sm font-semibold text-emerald-900">{q}</p>
                </div>

                {/* Answer */}
                <div className="px-4 py-3 space-y-3">
                  {res.status === 'no_information_found' ? (
                    <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
                      <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-amber-800">No information found</p>
                        <p className="text-xs text-amber-700 mt-0.5">{res.answer}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{res.answer}</div>
                  )}

                  {/* Sources */}
                  {res.sources.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Sources ({res.sources.length})</p>
                      <div className="space-y-1.5">
                        {res.sources.map((s, si) => (
                          <div key={si} className="bg-slate-50 border border-slate-100 rounded-lg p-2.5 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-blue-700">{s.document_name}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-slate-400">p.{s.page_number}</span>
                                <span className="text-[11px] bg-green-100 text-green-700 font-medium px-1.5 py-0.5 rounded">
                                  {Math.round(s.relevance_score * 100)}% match
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 italic leading-relaxed">"{s.rule_text.slice(0, 200)}{s.rule_text.length > 200 ? '…' : ''}"</p>
                            <p className="text-[11px] text-slate-400">{s.repository_name}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Meta */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1.5">
                      {res.grounded ? (
                        <><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /><span className="text-[11px] text-green-700 font-medium">Grounded answer</span></>
                      ) : (
                        <><XCircle className="w-3.5 h-3.5 text-amber-500" /><span className="text-[11px] text-amber-600 font-medium">Not grounded</span></>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400">{res.searched_chunks_count} chunks searched · {res.engine_used}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
