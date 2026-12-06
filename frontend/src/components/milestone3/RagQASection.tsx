import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Sparkles,
  Send,
  UploadCloud,
  FileText,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  HelpCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { milestone3Service } from '../../services/milestone3Service';
import { Milestone3QAResponse } from '../../types/milestone3';

const SAMPLE_QUESTIONS = [
  'What are the mandatory PPE requirements?',
  'What should a worker do during a fire emergency?',
  'What are the safety requirements for working at heights?',
  'What is the procedure for confined space entry?',
];

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  response?: Milestone3QAResponse;
}

export const RagQASection: React.FC = () => {
  const queryClient = useQueryClient();
  const [questionInput, setQuestionInput] = useState<string>('');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadRepoId, setUploadRepoId] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);

  // Chat message history
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'ai',
      text: 'Hello! I am your VigilantAI Safety Policy Assistant. Ask me any question regarding workplace safety rules, mandatory PPE standards, fall protection, or emergency protocols.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  // Fetch repositories
  const { data: repositories } = useQuery({
    queryKey: ['milestone3-repos'],
    queryFn: () => milestone3Service.getRepositories(),
  });

  // QA Mutation
  const qaMutation = useMutation({
    mutationFn: (q: string) =>
      milestone3Service.askRagQA(q, selectedRepoId || undefined, undefined, 4),
    onSuccess: (data, question) => {
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: data.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        response: data,
      };
      setMessages((prev) => [...prev, aiMsg]);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to get answer from documents.');
    },
  });

  const handleSendQuestion = (qText: string) => {
    const clean = qText.trim();
    if (!clean) return;

    // Append user message
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestionInput('');

    // Trigger API mutation
    qaMutation.mutate(clean);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      toast.error('Please select a document file (PDF, DOCX, TXT).');
      return;
    }
    const targetRepo = uploadRepoId || (repositories && repositories[0]?.id);
    if (!targetRepo) {
      toast.error('Please select a target repository.');
      return;
    }

    setIsUploading(true);
    try {
      await milestone3Service.uploadDocument(uploadFile, targetRepo);
      toast.success(`Indexed "${uploadFile.name}" into safety knowledge base!`);
      setUploadFile(null);
      setShowUploadModal(false);
      queryClient.invalidateQueries({ queryKey: ['milestone3-repos'] });
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to upload and index document.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card bg-white border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                Functionality 2
              </span>
              <span className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
                RAG Safety Assistant
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              RAG-Based Safety Question Answering
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Ask questions grounded strictly in uploaded safety policies, SOPs, and inspection manuals.
            </p>
          </div>

          {/* Quick PDF Upload Trigger */}
          <button
            onClick={() => setShowUploadModal(!showUploadModal)}
            className="btn-secondary text-xs shrink-0 self-start sm:self-auto"
          >
            <UploadCloud className="w-4 h-4 text-blue-600" />
            <span>Upload Safety PDF</span>
          </button>
        </div>

        {/* Collapsible PDF / Document Upload Panel */}
        {showUploadModal && (
          <div className="mt-4 p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900">
                Upload &amp; Index New Safety Policy Document
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleUploadDoc} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Document (PDF, DOCX, TXT)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.csv"
                  onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)}
                  className="input text-xs py-1.5"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Repository
                </label>
                <select
                  value={uploadRepoId}
                  onChange={(e) => setUploadRepoId(e.target.value)}
                  className="input text-xs py-1.5"
                >
                  {repositories?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={!uploadFile || isUploading}
                  className="btn-primary w-full py-2 text-xs font-semibold"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Indexing Vectors...</span>
                    </>
                  ) : (
                    <span>Upload &amp; Index Document</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Filter bar */}
        <div className="flex items-center gap-3 pt-3 text-xs">
          <span className="font-semibold text-slate-600">Filter Knowledge Base:</span>
          <select
            value={selectedRepoId}
            onChange={(e) => setSelectedRepoId(e.target.value)}
            className="input text-xs max-w-xs py-1.5"
          >
            <option value="">All Document Repositories</option>
            {repositories?.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Chat Area */}
      <div className="card bg-white border border-slate-200 flex flex-col h-[520px] p-0 overflow-hidden">
        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/40">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-blue-600 text-white rounded-br-none shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-900 rounded-bl-none shadow-xs'
                }`}
              >
                {/* Header label for AI */}
                {msg.sender === 'ai' && (
                  <div className="flex items-center gap-1.5 text-blue-700 font-bold mb-1.5 text-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Safety AI Assistant</span>
                    {msg.response && (
                      <span
                        className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          msg.response.grounded
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {msg.response.grounded
                          ? 'Strictly Grounded in Policies'
                          : 'Context Not in Documents'}
                      </span>
                    )}
                  </div>
                )}

                {/* Message Body */}
                <div className="whitespace-pre-line">{msg.text}</div>

                {/* Citations Box for AI response */}
                {msg.response && msg.response.sources && msg.response.sources.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                      Retrieved Document Citations ({msg.response.sources.length}):
                    </span>
                    <div className="space-y-1">
                      {msg.response.sources.map((src, i) => (
                        <div
                          key={i}
                          className="p-2 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-semibold text-blue-700">
                            <span>
                              {src.document_name} • Page {src.page_number}
                            </span>
                            <span className="text-slate-400 font-mono text-[10px]">
                              Match: {Math.round(src.relevance_score * 100)}%
                            </span>
                          </div>
                          <p className="italic text-slate-600">"{src.rule_text}"</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 px-1">{msg.timestamp}</span>
            </div>
          ))}

          {/* Loading indicator */}
          {qaMutation.isPending && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 w-fit">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Searching vectorized policy chunks &amp; synthesizing answer...</span>
            </div>
          )}
        </div>

        {/* Suggested Prompts & Input Bar */}
        <div className="p-3 border-t border-slate-200 bg-white space-y-2">
          {/* Sample Prompts */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase shrink-0">
              Suggestions:
            </span>
            {SAMPLE_QUESTIONS.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendQuestion(q)}
                className="text-xs px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 shrink-0 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Form input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendQuestion(questionInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Ask a workplace safety question (e.g. 'What are mandatory PPE requirements?')..."
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              className="input text-xs sm:text-sm py-2.5"
            />
            <button
              type="submit"
              disabled={!questionInput.trim() || qaMutation.isPending}
              className="btn-primary px-5 py-2.5 text-xs sm:text-sm shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
