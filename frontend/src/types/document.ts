export interface DocumentRepository {
  id: string;
  name: string;
  description?: string;
  category: string;
  organization_id: string;
  document_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentItem {
  id: string;
  repository_id: string;
  repository_name?: string;
  organization_id: string;
  uploaded_by_id?: string;
  uploaded_by_name?: string;
  original_filename: string;
  file_type: string;
  mime_type: string;
  file_size_bytes: number;
  sha256_hash: string;
  extraction_status: 'pending' | 'processing' | 'completed' | 'failed';
  indexing_status: 'pending' | 'processing' | 'completed' | 'failed';
  page_count: number;
  chunk_count: number;
  processing_error?: string;
  created_at: string;
  updated_at: string;
  extracted_text_preview?: string;
}

export interface CitationItem {
  document_id: string;
  filename: string;
  repository_id?: string;
  repository_name?: string;
  page_number: number;
  chunk_id: string;
  excerpt: string;
  score: number;
}

export interface SearchResultResponse {
  query: string;
  total_results: number;
  mode: 'semantic' | 'keyword' | 'hybrid';
  results: CitationItem[];
}

export interface QAResponse {
  question: string;
  synthesized_answer: string;
  grounded: boolean;
  mode: string;
  citations: CitationItem[];
  searched_chunks_count: number;
}
