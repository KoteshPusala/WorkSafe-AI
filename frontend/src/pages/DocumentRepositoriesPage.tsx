import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Folder,
  FolderPlus,
  FileText,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  Layers,
  ChevronRight,
  ExternalLink,
  Loader2,
  Calendar,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentService } from '../services/documentService';
import { DocumentRepository, DocumentItem } from '../types/document';
import { Link } from 'react-router-dom';

export const DocumentRepositoriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoDesc, setNewRepoDesc] = useState('');
  const [newRepoCategory, setNewRepoCategory] = useState('Standard');
  const [selectedDocDetails, setSelectedDocDetails] = useState<DocumentItem | null>(null);

  // Queries
  const { data: repositories, isLoading: reposLoading } = useQuery({
    queryKey: ['document-repositories'],
    queryFn: () => documentService.getRepositories(),
  });

  const { data: documents, isLoading: docsLoading } = useQuery({
    queryKey: ['documents-list', selectedRepoId],
    queryFn: () => documentService.getDocuments(selectedRepoId || undefined),
  });

  // Default select first repository
  React.useEffect(() => {
    if (repositories && repositories.length > 0 && selectedRepoId === null) {
      setSelectedRepoId(repositories[0].id);
    }
  }, [repositories, selectedRepoId]);

  // Mutations
  const createRepoMutation = useMutation({
    mutationFn: (data: { name: string; description: string; category: string }) =>
      documentService.createRepository(data),
    onSuccess: (newRepo) => {
      queryClient.invalidateQueries({ queryKey: ['document-repositories'] });
      setIsCreateModalOpen(false);
      setNewRepoName('');
      setNewRepoDesc('');
      setSelectedRepoId(newRepo.id);
      toast.success(`Repository '${newRepo.name}' created!`);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to create repository');
    },
  });

  const deleteRepoMutation = useMutation({
    mutationFn: (repoId: string) => documentService.deleteRepository(repoId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-repositories'] });
      queryClient.invalidateQueries({ queryKey: ['documents-list'] });
      setSelectedRepoId(null);
      toast.success('Repository deleted successfully');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to delete repository');
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => documentService.deleteDocument(docId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents-list'] });
      queryClient.invalidateQueries({ queryKey: ['document-repositories'] });
      if (selectedDocDetails) setSelectedDocDetails(null);
      toast.success('Document deleted');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to delete document');
    },
  });

  const reindexDocMutation = useMutation({
    mutationFn: (docId: string) => documentService.reindexDocument(docId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['documents-list'] });
      setSelectedDocDetails(updated);
      toast.success(`Document '${updated.original_filename}' re-indexed!`);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to re-index document');
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepoName.trim()) {
      toast.error('Repository name is required');
      return;
    }
    createRepoMutation.mutate({
      name: newRepoName.trim(),
      description: newRepoDesc.trim(),
      category: newRepoCategory,
    });
  };

  const filteredDocs = (documents || []).filter((doc) =>
    doc.original_filename.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.file_type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const selectedRepo = repositories?.find((r) => r.id === selectedRepoId);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
              Document Repositories
            </span>
            <span className="text-xs uppercase tracking-wider text-text-secondary">
              Knowledge Base Hub
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">
            Enterprise Document Repositories
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary">
            Manage isolated repositories, inspect indexed page chunks, and organize organizational safety protocols
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/documents/upload" className="btn-secondary text-xs px-3.5 py-2">
            Upload Document
          </Link>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="btn-primary text-xs px-3.5 py-2 flex items-center gap-1.5 shadow-md shadow-accent-cyan/10"
          >
            <FolderPlus className="w-4 h-4" />
            <span>New Repository</span>
          </button>
        </div>
      </div>

      {/* Repositories Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {reposLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card h-28 animate-pulse bg-bg-card/40" />
          ))
        ) : (
          repositories?.map((repo) => {
            const isSelected = repo.id === selectedRepoId;
            return (
              <div
                key={repo.id}
                onClick={() => setSelectedRepoId(repo.id)}
                className={`card cursor-pointer transition-all duration-200 border ${
                  isSelected
                    ? 'border-accent-cyan bg-accent-cyan/5 shadow-md shadow-cyan-950/30'
                    : 'border-border hover:border-accent-cyan/40 hover:bg-bg-elevated/40'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-accent-cyan text-bg-primary'
                          : 'bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30'
                      }`}
                    >
                      <Folder className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white truncate max-w-[180px]">
                        {repo.name}
                      </h4>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-accent-cyan">
                        {repo.category}
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-bg-elevated text-text-secondary border border-border">
                    {repo.document_count} doc(s)
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-3 line-clamp-2">
                  {repo.description || 'Enterprise safety standards repository.'}
                </p>
              </div>
            );
          })
        )}
      </div>

      {/* Selected Repository Detail & Documents Table */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Folder className="w-5 h-5 text-accent-cyan" />
              <span>{selectedRepo?.name || 'All Documents'}</span>
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              {selectedRepo?.description || 'Browse and manage indexed documents in this repository.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Search filter input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-secondary absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search documents..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input pl-8 py-1.5 text-xs w-48 sm:w-64"
              />
            </div>

            {selectedRepo && (
              <button
                onClick={() => {
                  if (confirm(`Are you sure you want to delete repository '${selectedRepo.name}' and all its indexed vectors?`)) {
                    deleteRepoMutation.mutate(selectedRepo.id);
                  }
                }}
                disabled={deleteRepoMutation.isPending}
                className="p-2 rounded-lg text-text-secondary hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-all"
                title="Delete Repository"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Documents List */}
        {docsLoading ? (
          <div className="py-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-accent-cyan mx-auto" />
            <p className="text-xs text-text-secondary mt-2">Loading indexed documents...</p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-bg-elevated border border-border flex items-center justify-center text-text-secondary mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm text-text-secondary">No documents in this repository yet.</p>
            <Link to="/documents/upload" className="btn-primary text-xs px-4 py-2 inline-block">
              Upload First Document
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-text-primary">
              <thead className="bg-bg-sidebar border-b border-border text-xs uppercase tracking-wider text-text-secondary">
                <tr>
                  <th className="px-4 py-3">Filename</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Pages</th>
                  <th className="px-4 py-3">Vector Chunks</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => setSelectedDocDetails(doc)}
                    className="hover:bg-bg-elevated/60 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5 font-medium text-white flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-accent-cyan shrink-0" />
                      <span className="truncate max-w-xs">{doc.original_filename}</span>
                    </td>
                    <td className="px-4 py-3.5 uppercase text-xs text-text-secondary">
                      {doc.file_type}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-text-secondary">
                      {doc.page_count}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-emerald-400 font-semibold">
                      {doc.chunk_count}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {doc.indexing_status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Indexed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/30">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{doc.indexing_status}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => documentService.openDocument(doc.id)}
                        title="Open document file"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-accent-cyan/15 text-accent-cyan hover:bg-accent-cyan/25 border border-accent-cyan/30 transition-all shadow-sm"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open</span>
                      </button>
                      <button
                        onClick={() => reindexDocMutation.mutate(doc.id)}
                        disabled={reindexDocMutation.isPending}
                        title="Re-index vector chunks"
                        className="p-1 rounded text-text-secondary hover:text-accent-cyan hover:bg-bg-elevated transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete document '${doc.original_filename}' and its embeddings?`)) {
                            deleteDocMutation.mutate(doc.id);
                          }
                        }}
                        disabled={deleteDocMutation.isPending}
                        title="Delete Document"
                        className="p-1 rounded text-text-secondary hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Document Details Modal */}
      {selectedDocDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl card space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-white truncate max-w-md">
                  {selectedDocDetails.original_filename}
                </h3>
                <p className="text-xs text-text-secondary">Document Metadata &amp; Extraction Inspection</p>
              </div>
              <button
                onClick={() => setSelectedDocDetails(null)}
                className="text-text-secondary hover:text-white text-xs px-2 py-1 rounded bg-bg-elevated"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">SHA-256 Hash</span>
                <span className="font-mono text-accent-cyan text-[10px] break-all">
                  {selectedDocDetails.sha256_hash}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-bg-elevated border border-border">
                <span className="text-text-secondary block">Extracted Vector Chunks</span>
                <span className="font-bold text-emerald-400 text-sm">
                  {selectedDocDetails.chunk_count} chunks ({selectedDocDetails.page_count} pages)
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 p-3 rounded-lg bg-bg-primary border border-border">
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block">
                Sample Extracted Context
              </span>
              <p className="text-xs text-text-primary whitespace-pre-wrap leading-relaxed font-mono">
                {selectedDocDetails.extracted_text_preview || 'No text preview available.'}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
              <span className="text-text-secondary">
                Indexed: {new Date(selectedDocDetails.created_at).toLocaleString()}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => documentService.openDocument(selectedDocDetails.id)}
                  className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDocDetails(null)}
                  className="btn-primary text-xs px-4 py-1.5"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Repository Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md card space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-accent-cyan" />
                <span>Create New Repository</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-text-secondary hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Repository Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Chemical Handling Protocols"
                value={newRepoName}
                onChange={(e) => setNewRepoName(e.target.value)}
                className="input text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Category
              </label>
              <select
                value={newRepoCategory}
                onChange={(e) => setNewRepoCategory(e.target.value)}
                className="input text-xs"
              >
                <option value="Audit">Audit &amp; Inspection Reports</option>
                <option value="Procedure">Standard Operating Procedures (SOPs)</option>
                <option value="Policy">Safety Manuals &amp; Governance</option>
                <option value="Chemical">Chemical &amp; Hazardous Material</option>
                <option value="Standard">General Standard</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Description (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="Brief description of the documents stored in this repository..."
                value={newRepoDesc}
                onChange={(e) => setNewRepoDesc(e.target.value)}
                className="input text-xs resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="btn-secondary text-xs px-3 py-1.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createRepoMutation.isPending}
                className="btn-primary text-xs px-4 py-1.5 flex items-center gap-1.5"
              >
                {createRepoMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Create Repository</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
