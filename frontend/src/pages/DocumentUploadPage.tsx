import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Folder,
  Layers,
  ShieldAlert,
  ArrowRight,
  Database,
  FileCheck,
  Hash,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentService } from '../services/documentService';
import { DocumentItem } from '../types/document';

const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.csv', '.json'];
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export const DocumentUploadPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [repositoryId, setRepositoryId] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [stage, setStage] = useState<'idle' | 'uploading' | 'validating' | 'extracting' | 'completed' | 'failed'>('idle');
  const [lastUploadedDoc, setLastUploadedDoc] = useState<DocumentItem | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: repositories, isLoading: reposLoading } = useQuery({
    queryKey: ['document-repositories'],
    queryFn: () => documentService.getRepositories(),
  });

  // Default select first repository
  React.useEffect(() => {
    if (repositories && repositories.length > 0 && !repositoryId) {
      setRepositoryId(repositories[0].id);
    }
  }, [repositories, repositoryId]);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    setErrorMessage(null);
    setLastUploadedDoc(null);
    setStage('idle');

    if (rejectedFiles && rejectedFiles.length > 0) {
      const err = rejectedFiles[0].errors[0];
      if (err?.code === 'file-too-large') {
        toast.error('File exceeds 50 MB maximum size limit.');
      } else {
        toast.error('Unsupported file format. Please upload PDF, DOCX, TXT, CSV, or JSON.');
      }
      return;
    }

    if (acceptedFiles && acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      if (file.size > MAX_FILE_SIZE) {
        toast.error('File size exceeds 50 MB limit.');
        return;
      }
      setSelectedFile(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'text/csv': ['.csv'],
      'application/json': ['.json'],
    },
    maxFiles: 1,
    multiple: false,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile || !repositoryId) return;
      setStage('uploading');
      setUploadProgress(10);

      const doc = await documentService.uploadDocument(
        selectedFile,
        repositoryId,
        (p) => {
          setUploadProgress(Math.min(95, Math.max(10, p)));
        }
      );
      return doc;
    },
    onSuccess: (doc) => {
      if (!doc) return;
      setUploadProgress(100);
      setStage('completed');
      setLastUploadedDoc(doc);
      toast.success(`Document '${doc.original_filename}' successfully indexed!`);
      queryClient.invalidateQueries({ queryKey: ['documents-list'] });
      queryClient.invalidateQueries({ queryKey: ['document-repositories'] });
    },
    onError: (err: any) => {
      setStage('failed');
      const msg = err.response?.data?.error || err.response?.data?.detail || err.message || 'Validation or processing pipeline failed.';
      setErrorMessage(msg);
      toast.error(msg);
    },
  });

  const handleStartProcessing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select a document first.');
      return;
    }
    if (!repositoryId) {
      toast.error('Please select an active target repository.');
      return;
    }
    uploadMutation.mutate();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/30">
            Milestone 2
          </span>
          <span className="text-xs uppercase tracking-wider text-text-secondary">
            Enterprise Knowledge Engine
          </span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-text-primary">
          Document Ingestion &amp; Validation Pipeline
        </h2>
        <p className="text-xs sm:text-sm text-text-secondary">
          Upload and index standard operating procedures (SOPs), safety manuals, and inspection reports into vector knowledge bases
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Drag & Drop Dropzone */}
        <div className="lg:col-span-7 space-y-4">
          <div className="card space-y-4">
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-accent-cyan" />
              <span>Document Upload Dropzone</span>
            </h3>

            {/* Dropzone Container */}
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 ${
                isDragActive
                  ? 'border-accent-cyan bg-accent-cyan/10 scale-[0.99]'
                  : selectedFile
                  ? 'border-accent-green/40 bg-accent-green/5'
                  : 'border-border hover:border-accent-cyan/50 hover:bg-bg-elevated/40'
              }`}
            >
              <input {...getInputProps()} />

              {selectedFile ? (
                <div className="space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-cyan/15 border border-accent-cyan/30 flex items-center justify-center text-accent-cyan shadow-sm">
                    <FileText className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-white truncate max-w-sm mx-auto">
                      {selectedFile.name}
                    </h4>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {formatFileSize(selectedFile.size)} • Type: {selectedFile.name.split('.').pop()?.toUpperCase()}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>File Selected — Ready for Validation</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-bg-elevated border border-border flex items-center justify-center text-text-secondary group-hover:text-accent-cyan transition-colors">
                    <UploadCloud className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      Drag &amp; drop your enterprise safety document here
                    </p>
                    <p className="text-xs text-text-secondary mt-1">
                      Supports PDF, DOCX, TXT, CSV, JSON (Up to 50 MB)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary text-xs px-4 py-2 mt-2"
                  >
                    Browse Files
                  </button>
                </div>
              )}
            </div>

            {/* Validation & Processing Pipeline Status Cards */}
            <div className="p-4 rounded-lg bg-bg-elevated/70 border border-border space-y-3">
              <h4 className="text-xs font-semibold text-text-secondary uppercase tracking-wider flex items-center justify-between">
                <span>Multi-Stage Validation Pipeline</span>
                <span className="text-accent-cyan capitalize">{stage}</span>
              </h4>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${selectedFile ? 'text-emerald-400' : 'text-text-secondary/40'}`} />
                    1. File Whitelist &amp; Magic Byte Signature
                  </span>
                  <span className="text-[10px] text-text-secondary">PDF/DOCX/TXT/CSV/JSON</span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${selectedFile && selectedFile.size <= MAX_FILE_SIZE ? 'text-emerald-400' : 'text-text-secondary/40'}`} />
                    2. File Size &amp; Integrity Enforcement
                  </span>
                  <span className="text-[10px] text-text-secondary">&le; 50 MB Limit</span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${stage === 'completed' ? 'text-emerald-400' : 'text-text-secondary/40'}`} />
                    3. SHA-256 Hash Duplicate Detection
                  </span>
                  <span className="text-[10px] text-text-secondary">Anti-Collision</span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${stage === 'completed' ? 'text-emerald-400' : 'text-text-secondary/40'}`} />
                    4. Text Extraction &amp; OCR Scanned Fallback
                  </span>
                  <span className="text-[10px] text-text-secondary">Page Numbered</span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-primary">
                    <CheckCircle2 className={`w-3.5 h-3.5 ${stage === 'completed' ? 'text-emerald-400' : 'text-text-secondary/40'}`} />
                    5. Sliding-Window Chunking &amp; Vector Indexing
                  </span>
                  <span className="text-[10px] text-text-secondary">Vector Engine</span>
                </div>
              </div>

              {/* Progress Bar */}
              {stage === 'uploading' && (
                <div className="space-y-1 pt-2 border-t border-border/80">
                  <div className="flex justify-between text-[11px] text-text-secondary">
                    <span>Uploading and vector indexing...</span>
                    <span className="text-accent-cyan font-bold">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-bg-card rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Repository Selection & Action Card */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleStartProcessing} className="card space-y-4">
            <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <Folder className="w-4 h-4 text-accent-cyan" />
              <span>Target Repository Assignment</span>
            </h3>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider">
                Select Department / Repository
              </label>
              <select
                value={repositoryId}
                onChange={(e) => setRepositoryId(e.target.value)}
                disabled={reposLoading || stage === 'uploading'}
                className="input text-xs"
              >
                {reposLoading ? (
                  <option>Loading repositories...</option>
                ) : repositories && repositories.length > 0 ? (
                  repositories.map((repo) => (
                    <option key={repo.id} value={repo.id}>
                      {repo.name} ({repo.category}) — {repo.document_count} doc(s)
                    </option>
                  ))
                ) : (
                  <option value="">No repositories available</option>
                )}
              </select>
              <p className="text-[11px] text-text-secondary">
                Documents are categorized and isolated by repository permissions.
              </p>
            </div>

            <div className="pt-2 border-t border-border/80 space-y-2">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Maximum Allowed Size:</span>
                <span className="font-semibold text-white">50 MB</span>
              </div>
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Supported File Whitelist:</span>
                <span className="font-semibold text-accent-cyan">PDF, DOCX, TXT, CSV, JSON</span>
              </div>
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Vector Indexing:</span>
                <span className="font-semibold text-emerald-400">Dense Embeddings + Hybrid</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={!selectedFile || !repositoryId || stage === 'uploading'}
              className="btn-primary w-full py-3 text-sm font-bold shadow-lg shadow-accent-cyan/15 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {stage === 'uploading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Validating &amp; Indexing Document...</span>
                </>
              ) : (
                <>
                  <FileCheck className="w-4 h-4" />
                  <span>Validate &amp; Index Document</span>
                </>
              )}
            </button>
          </form>

          {/* Success Summary Result Card */}
          {lastUploadedDoc && (
            <div className="card-elevated border-l-4 border-l-emerald-500 p-4 space-y-3 bg-gradient-to-r from-bg-elevated via-bg-card to-bg-card">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>Document Processed Successfully</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Filename:</span>
                  <span className="text-white font-medium truncate max-w-[200px]">{lastUploadedDoc.original_filename}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">SHA-256 Hash:</span>
                  <span className="text-accent-cyan font-mono text-[10px] truncate max-w-[200px]">{lastUploadedDoc.sha256_hash}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Pages Extracted:</span>
                  <span className="text-white font-semibold">{lastUploadedDoc.page_count} page(s)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Vector Chunks:</span>
                  <span className="text-emerald-400 font-semibold">{lastUploadedDoc.chunk_count} indexed chunks</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
