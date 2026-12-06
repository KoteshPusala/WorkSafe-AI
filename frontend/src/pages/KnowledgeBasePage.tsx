import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Search,
  MessageSquare,
  Sparkles,
  BookOpen,
  FileText,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Folder,
  ChevronRight,
  ExternalLink,
  Loader2,
  Bookmark,
  Share2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentService } from '../services/documentService';
import { CitationItem, QAResponse, SearchResultResponse } from '../types/document';

const SAMPLE_QUERIES = [
  'What PPE is required for welding?',
  'What are the hardhat requirements on construction sites?',
  'What is the procedure for confined space entry?',
  'What safety precautions are mentioned in the uploaded inspection reports?',
  'List all required fall protection protocols',
];

export const KnowledgeBasePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'qa' | 'search'>('qa');
  const [queryInput, setQueryInput] = useState<string>('');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [searchMode, setSearchMode] = useState<'hybrid' | 'semantic' | 'keyword'>('hybrid');
  const [selectedCitationDetail, setSelectedCitationDetail] = useState<CitationItem | null>(null);

  // Repositories for filter dropdown
  const { data: repositories } = useQuery({
    queryKey: ['document-repositories'],
    queryFn: () => documentService.getRepositories(),
  });

  // QA Mutation
  const qaMutation = useMutation({
    mutationFn: (question: string) =>
      documentService.askKnowledgeBase(question, selectedRepoId || undefined, undefined, 5),
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to synthesize answer from Knowledge Base.');
    },
  });

  // Search Mutation
  const searchMutation = useMutation({
    mutationFn: (q: string) =>
      documentService.searchKnowledgeBase(q, selectedRepoId || undefined, undefined, 8, searchMode),
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Search query failed.');
    },
  });

  const handleExecute = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = queryInput.trim();
    if (!clean) {
      toast.error('Please enter a query or question.');
      return;
    }

    if (activeTab === 'qa') {
      qaMutation.mutate(clean);
    } else {
      searchMutation.mutate(clean);
    }
  };

  const handleSampleClick = (sample: string) => {
    setQueryInput(sample);
    if (activeTab === 'qa') {
      qaMutation.mutate(sample);
    } else {
      searchMutation.mutate(sample);
    }
  };

  const isPending = qaMutation.isPending || searchMutation.isPending;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
            AI Knowledge Engine
          </span>
          <span className="text-xs uppercase tracking-wider text-text-secondary">
            Strict Grounded Intelligence
          </span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">
          Searchable Document Knowledge Base &amp; Safety Q&amp;A
        </h2>
        <p className="text-xs sm:text-sm text-text-secondary">
          Perform semantic retrieval and ask questions grounded strictly in your organization's uploaded SOPs, policies, and inspection dossiers
        </p>
      </div>

      {/* Tabs & Controls Header */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border">
          {/* Tab Switcher */}
          <div className="flex items-center gap-2 bg-bg-elevated p-1 rounded-lg border border-border self-start">
            <button
              onClick={() => setActiveTab('qa')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'qa'
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask Knowledge Base (Q&amp;A)</span>
            </button>
            <button
              onClick={() => setActiveTab('search')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'search'
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Document Search</span>
            </button>
          </div>

          {/* Filters: Repository & Mode */}
          <div className="flex items-center gap-2">
            <select
              value={selectedRepoId}
              onChange={(e) => setSelectedRepoId(e.target.value)}
              className="bg-bg-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none"
            >
              <option value="">All Repositories</option>
              {repositories?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            {activeTab === 'search' && (
              <select
                value={searchMode}
                onChange={(e) => setSearchMode(e.target.value as any)}
                className="bg-bg-elevated border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none"
              >
                <option value="hybrid">Hybrid (Semantic + Keyword)</option>
                <option value="semantic">Semantic Vector Search</option>
                <option value="keyword">Keyword Exact Match</option>
              </select>
            )}
          </div>
        </div>

        {/* Search / Question Bar */}
        <form onSubmit={handleExecute} className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder={
                activeTab === 'qa'
                  ? 'Ask a safety question (e.g. "What PPE is required for welding?")...'
                  : 'Search keywords, equipment, procedures across documents...'
              }
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              className="input pl-4 pr-10 py-3 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="btn-primary px-6 text-sm font-bold flex items-center gap-2 shadow-lg shadow-accent-cyan/15 shrink-0"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Searching...</span>
              </>
            ) : activeTab === 'qa' ? (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Ask AI</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Search</span>
              </>
            )}
          </button>
        </form>

        {/* Sample Queries Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1">
            <BookOpen className="w-3 h-3 text-accent-cyan" />
            <span>Sample Queries:</span>
          </span>
          {SAMPLE_QUERIES.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSampleClick(sample)}
              className="text-xs px-2.5 py-1 rounded-full bg-bg-elevated hover:bg-accent-cyan/10 text-text-secondary hover:text-accent-cyan border border-border hover:border-accent-cyan/30 transition-all text-left"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* Result Section: Q&A Tab */}
      {activeTab === 'qa' && (
        <div className="space-y-4">
          {qaMutation.data ? (
            <div className="space-y-4">
              {/* Synthesized Answer Box */}
              <div
                className={`card-elevated border-l-4 p-5 space-y-3 ${
                  qaMutation.data.grounded
                    ? 'border-l-accent-cyan bg-gradient-to-r from-bg-elevated via-bg-card to-bg-card'
                    : 'border-l-accent-amber bg-bg-card'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-accent-cyan" />
                    <h3 className="text-base font-bold text-white">Synthesized Safety Answer</h3>
                  </div>
                  {qaMutation.data.grounded ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Strictly Grounded in Verified Citations</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Context Not Documented</span>
                    </span>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-bg-primary/80 border border-border/80">
                  <p className="text-sm text-text-primary whitespace-pre-wrap leading-relaxed font-sans">
                    {qaMutation.data.synthesized_answer}
                  </p>
                </div>
              </div>

              {/* Document Citations Grid */}
              {qaMutation.data.citations.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-accent-cyan" />
                    <span>Verbatim Document Citations ({qaMutation.data.citations.length})</span>
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {qaMutation.data.citations.map((cit, idx) => (
                      <div
                        key={idx}
                        onClick={() => setSelectedCitationDetail(cit)}
                        className="card p-3.5 border border-border hover:border-accent-cyan/50 hover:bg-bg-elevated/50 cursor-pointer transition-all space-y-2 group"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-accent-cyan shrink-0" />
                            <span className="text-xs font-bold text-white truncate max-w-[170px]">
                              {cit.filename}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
                            Page {cit.page_number}
                          </span>
                        </div>

                        <p className="text-xs text-text-secondary line-clamp-3 italic">
                          "{cit.excerpt}"
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-border/60 text-[10px] text-text-secondary">
                          <span>Relevance Score: {(cit.score * 100).toFixed(1)}%</span>
                          <span className="text-accent-cyan group-hover:underline flex items-center gap-1">
                            Inspect Excerpt <ChevronRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="card py-16 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-bg-elevated border border-border flex items-center justify-center text-text-secondary">
                <MessageSquare className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-text-primary">
                Ask any question regarding safety protocols, SOPs, or inspection logs
              </p>
              <p className="text-xs text-text-secondary max-w-md mx-auto">
                Responses are generated with zero hallucinations, grounded solely on verified excerpts from your uploaded documentation.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Result Section: Search Tab */}
      {activeTab === 'search' && (
        <div className="space-y-4">
          {searchMutation.data ? (
            <div className="card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-border text-xs text-text-secondary">
                <span>
                  Found <strong className="text-white">{searchMutation.data.total_results}</strong> relevant excerpt(s) for "{searchMutation.data.query}"
                </span>
                <span className="uppercase text-[10px] font-semibold text-accent-cyan">
                  Mode: {searchMutation.data.mode}
                </span>
              </div>

              {searchMutation.data.results.length === 0 ? (
                <div className="py-12 text-center text-text-secondary text-sm">
                  No matching excerpts found for this query in the selected repositories.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {searchMutation.data.results.map((res, i) => (
                    <div
                      key={i}
                      onClick={() => setSelectedCitationDetail(res)}
                      className="py-3.5 hover:bg-bg-elevated/40 px-2 rounded-lg cursor-pointer transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-accent-cyan" />
                          <span className="font-bold text-white">{res.filename}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-bg-elevated text-text-secondary border border-border">
                            Page {res.page_number}
                          </span>
                        </div>
                        <span className="text-emerald-400 font-semibold text-xs">
                          Match: {(res.score * 100).toFixed(1)}%
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary leading-relaxed">
                        {res.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="card py-16 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-bg-elevated border border-border flex items-center justify-center text-text-secondary">
                <Search className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-text-primary">
                Perform hybrid semantic + keyword document search
              </p>
              <p className="text-xs text-text-secondary max-w-md mx-auto">
                Indexed chunks are retrieved and ranked in real-time across your organizational repositories.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Citation Detail Modal */}
      {selectedCitationDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg card space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-accent-cyan" />
                <h3 className="text-sm font-bold text-white truncate max-w-sm">
                  Citation: {selectedCitationDetail.filename}
                </h3>
              </div>
              <button
                onClick={() => setSelectedCitationDetail(null)}
                className="text-text-secondary hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Source Document: <strong className="text-white">{selectedCitationDetail.filename}</strong></span>
              <span className="px-2 py-0.5 rounded bg-accent-cyan/15 text-accent-cyan font-bold">
                Page {selectedCitationDetail.page_number}
              </span>
            </div>

            <div className="p-3.5 rounded-lg bg-bg-primary border border-border text-xs text-text-primary leading-relaxed font-mono whitespace-pre-wrap max-h-60 overflow-y-auto">
              "{selectedCitationDetail.excerpt}"
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-text-secondary">
              <span>Relevance Score: {(selectedCitationDetail.score * 100).toFixed(1)}%</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => documentService.openDocument(selectedCitationDetail.document_id)}
                  className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Document</span>
                </button>
                <button
                  onClick={() => setSelectedCitationDetail(null)}
                  className="btn-primary text-xs px-4 py-1.5"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
