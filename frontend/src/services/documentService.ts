import api from './apiClient';
import {
  DocumentRepository,
  DocumentItem,
  SearchResultResponse,
  QAResponse,
} from '../types/document';

export const documentService = {
  // Repositories
  async getRepositories(): Promise<DocumentRepository[]> {
    const res = await api.get<DocumentRepository[]>('/documents/repositories');
    return res.data;
  },

  async createRepository(data: { name: string; description?: string; category?: string }): Promise<DocumentRepository> {
    const res = await api.post<DocumentRepository>('/documents/repositories', data);
    return res.data;
  },

  async deleteRepository(repoId: string): Promise<void> {
    await api.delete(`/documents/repositories/${repoId}`);
  },

  // Documents
  async getDocuments(repositoryId?: string): Promise<DocumentItem[]> {
    const params = repositoryId ? { repository_id: repositoryId } : {};
    const res = await api.get<DocumentItem[]>('/documents', { params });
    return res.data;
  },

  async getDocumentDetails(documentId: string): Promise<DocumentItem> {
    const res = await api.get<DocumentItem>(`/documents/${documentId}`);
    return res.data;
  },

  async uploadDocument(
    file: File,
    repositoryId: string,
    onProgress?: (progress: number) => void
  ): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('repository_id', repositoryId);

    const res = await api.post<DocumentItem>('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          const percent = Math.round((evt.loaded * 100) / evt.total);
          onProgress(percent);
        }
      },
    });
    return res.data;
  },

  async reindexDocument(documentId: string): Promise<DocumentItem> {
    const res = await api.post<DocumentItem>(`/documents/${documentId}/reindex`);
    return res.data;
  },

  async deleteDocument(documentId: string): Promise<void> {
    await api.delete(`/documents/${documentId}`);
  },

  getDocumentFileUrl(documentId: string): string {
    const token = localStorage.getItem('access_token') || '';
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';
    return `${apiBase}/documents/${documentId}/file?token=${encodeURIComponent(token)}`;
  },

  openDocument(documentId: string): void {
    const url = this.getDocumentFileUrl(documentId);
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  // Search & Q&A
  async searchKnowledgeBase(
    query: string,
    repositoryId?: string,
    documentId?: string,
    limit: number = 5,
    mode: 'semantic' | 'keyword' | 'hybrid' = 'hybrid'
  ): Promise<SearchResultResponse> {
    const res = await api.post<SearchResultResponse>('/documents/search', {
      query,
      repository_id: repositoryId || null,
      document_id: documentId || null,
      limit,
      mode,
    });
    return res.data;
  },

  async askKnowledgeBase(
    question: string,
    repositoryId?: string,
    documentId?: string,
    maxCitations: number = 5
  ): Promise<QAResponse> {
    const res = await api.post<QAResponse>('/documents/qa', {
      question,
      repository_id: repositoryId || null,
      document_id: documentId || null,
      max_citations: maxCitations,
    });
    return res.data;
  },
};
