from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


# Repository Schemas
class RepositoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = None
    category: Optional[str] = "General"


class RepositoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    description: Optional[str] = None
    category: Optional[str] = None


class RepositoryResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    category: str
    organization_id: str
    document_count: int = 0
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Document Schemas
class DocumentResponse(BaseModel):
    id: str
    repository_id: str
    repository_name: Optional[str] = None
    organization_id: str
    uploaded_by_id: Optional[str] = None
    uploaded_by_name: Optional[str] = None
    original_filename: str
    file_type: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    extraction_status: str
    indexing_status: str
    page_count: int
    chunk_count: int
    processing_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DocumentDetailResponse(DocumentResponse):
    extracted_text_preview: Optional[str] = None


class DocumentChunkResponse(BaseModel):
    id: str
    chunk_index: int
    page_number: int
    content: str
    token_count: int
    created_at: datetime

    class Config:
        from_attributes = True


# Knowledge Base & Search Schemas
class SearchQueryRequest(BaseModel):
    query: str = Field(..., min_length=1)
    repository_id: Optional[str] = None
    document_id: Optional[str] = None
    limit: int = Field(5, ge=1, le=20)
    mode: str = Field("hybrid", pattern="^(semantic|keyword|hybrid)$")


class CitationItem(BaseModel):
    document_id: str
    filename: str
    repository_id: Optional[str] = None
    repository_name: Optional[str] = None
    page_number: int
    chunk_id: str
    excerpt: str
    score: float


class SearchResultResponse(BaseModel):
    query: str
    total_results: int
    mode: str
    results: List[CitationItem]


class QARequest(BaseModel):
    question: str = Field(..., min_length=2)
    repository_id: Optional[str] = None
    document_id: Optional[str] = None
    max_citations: int = Field(5, ge=1, le=10)


class QAResponse(BaseModel):
    question: str
    synthesized_answer: str
    grounded: bool
    mode: str  # "llm_synthesized", "extractive_grounded", "no_relevant_context"
    citations: List[CitationItem]
    searched_chunks_count: int
