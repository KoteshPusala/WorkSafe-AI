import os
import shutil
import uuid
from typing import List, Optional
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Query, BackgroundTasks
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.auth import get_current_user
from app.core.security import decode_access_token
from app.models.user import User
from app.models.document_repository import DocumentRepository
from app.models.document import Document, DocumentChunk
from app.schemas.document_schemas import (
    RepositoryCreate,
    RepositoryUpdate,
    RepositoryResponse,
    DocumentResponse,
    DocumentDetailResponse,
    DocumentChunkResponse,
    SearchQueryRequest,
    SearchResultResponse,
    QARequest,
    QAResponse,
)
from app.services.document_service import DocumentService
from app.core.config import settings

router = APIRouter(prefix="/documents", tags=["Enterprise Document Intelligence"])

DOCUMENTS_UPLOAD_DIR = Path(settings.UPLOAD_DIR) / "knowledge_base"
DOCUMENTS_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# -------------------------------------------------------------------
# REPOSITORIES ENDPOINTS
# -------------------------------------------------------------------

@router.get("/repositories", response_model=List[RepositoryResponse])
def list_repositories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List all document repositories for the user's organization."""
    # Ensure default repositories exist
    DocumentService.seed_default_repositories(db, current_user.organization_id)

    repos = db.query(DocumentRepository).filter(
        DocumentRepository.organization_id == current_user.organization_id
    ).order_by(DocumentRepository.created_at.desc()).all()

    # Populate document counts
    res = []
    for r in repos:
        count = db.query(Document).filter(Document.repository_id == r.id).count()
        dto = RepositoryResponse(
            id=r.id,
            name=r.name,
            description=r.description,
            category=r.category,
            organization_id=r.organization_id,
            document_count=count,
            created_at=r.created_at,
            updated_at=r.updated_at
        )
        res.append(dto)
    return res


@router.post("/repositories", response_model=RepositoryResponse, status_code=status.HTTP_201_CREATED)
def create_repository(
    repo_in: RepositoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create a new custom document repository."""
    existing = db.query(DocumentRepository).filter(
        DocumentRepository.organization_id == current_user.organization_id,
        DocumentRepository.name.ilike(repo_in.name)
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Repository with name '{repo_in.name}' already exists in your organization."
        )

    repo = DocumentRepository(
        name=repo_in.name,
        description=repo_in.description,
        category=repo_in.category or "General",
        organization_id=current_user.organization_id
    )
    db.add(repo)
    db.commit()
    db.refresh(repo)

    return RepositoryResponse(
        id=repo.id,
        name=repo.name,
        description=repo.description,
        category=repo.category,
        organization_id=repo.organization_id,
        document_count=0,
        created_at=repo.created_at,
        updated_at=repo.updated_at
    )


@router.delete("/repositories/{repo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_repository(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Safely delete a repository and clean up associated documents & vectors."""
    repo = db.query(DocumentRepository).filter(
        DocumentRepository.id == repo_id,
        DocumentRepository.organization_id == current_user.organization_id
    ).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")

    # Remove storage files of associated documents
    docs = db.query(Document).filter(Document.repository_id == repo.id).all()
    for doc in docs:
        if os.path.exists(doc.storage_path):
            try:
                os.remove(doc.storage_path)
            except Exception:
                pass

    db.delete(repo)
    db.commit()
    return None


# -------------------------------------------------------------------
# DOCUMENT UPLOAD & MANAGEMENT ENDPOINTS
# -------------------------------------------------------------------

@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    repository_id: str = Form(...),
    background_tasks: BackgroundTasks = BackgroundTasks(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Validate, store, extract, and index an enterprise safety document (PDF, DOCX, TXT, CSV, JSON).
    """
    # 1. Verify repository belongs to organization
    repo = db.query(DocumentRepository).filter(
        DocumentRepository.id == repository_id,
        DocumentRepository.organization_id == current_user.organization_id
    ).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target repository not found.")

    # 2. Read bytes for validation
    file_bytes = await file.read()
    filename = file.filename or "uploaded_document"

    try:
        file_type = DocumentService.validate_file_signature(file_bytes, filename)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))

    # 3. Calculate SHA-256 integrity hash
    sha256 = DocumentService.calculate_sha256(file_bytes)

    # 4. Check for duplicate upload within same repository
    duplicate = db.query(Document).filter(
        Document.repository_id == repo.id,
        Document.sha256_hash == sha256
    ).first()

    if duplicate:
        # Gracefully handle duplicate uploads: re-extract & re-index existing document to refresh vectors
        unique_filename = f"{uuid.uuid4()}_{filename}"
        storage_path = DOCUMENTS_UPLOAD_DIR / unique_filename
        with open(storage_path, "wb") as f:
            f.write(file_bytes)

        if duplicate.storage_path and os.path.exists(duplicate.storage_path) and duplicate.storage_path != str(storage_path):
            try:
                os.remove(duplicate.storage_path)
            except Exception:
                pass

        duplicate.original_filename = filename
        duplicate.storage_path = str(storage_path)
        duplicate.file_size_bytes = len(file_bytes)
        duplicate.file_type = file_type
        duplicate.mime_type = file.content_type or f"application/{file_type}"
        duplicate.extraction_status = "processing"
        duplicate.indexing_status = "processing"
        duplicate.processing_error = None
        db.commit()
        db.refresh(duplicate)

        try:
            DocumentService.process_and_index_document(db, duplicate.id)
        except Exception as e:
            db.refresh(duplicate)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Document indexing failed: {duplicate.processing_error or str(e)}"
            )

        db.refresh(duplicate)
        doc = duplicate
    else:
        # 5. Persist file securely
        unique_filename = f"{uuid.uuid4()}_{filename}"
        storage_path = DOCUMENTS_UPLOAD_DIR / unique_filename
        with open(storage_path, "wb") as f:
            f.write(file_bytes)

        # 6. Create Document record
        doc = Document(
            repository_id=repo.id,
            organization_id=current_user.organization_id,
            uploaded_by_id=current_user.id,
            original_filename=filename,
            file_type=file_type,
            mime_type=file.content_type or f"application/{file_type}",
            file_size_bytes=len(file_bytes),
            sha256_hash=sha256,
            storage_path=str(storage_path),
            extraction_status="processing",
            indexing_status="processing"
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        # 7. Execute extraction and vector indexing
        try:
            DocumentService.process_and_index_document(db, doc.id)
        except Exception as e:
            db.refresh(doc)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Document indexing failed: {doc.processing_error or str(e)}"
            )

        db.refresh(doc)
    return DocumentResponse(
        id=doc.id,
        repository_id=doc.repository_id,
        repository_name=repo.name,
        organization_id=doc.organization_id,
        uploaded_by_id=doc.uploaded_by_id,
        uploaded_by_name=current_user.full_name,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        sha256_hash=doc.sha256_hash,
        extraction_status=doc.extraction_status,
        indexing_status=doc.indexing_status,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        processing_error=doc.processing_error,
        created_at=doc.created_at,
        updated_at=doc.updated_at
    )


@router.get("/indexing-progress")
def get_indexing_progress(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get real-time document indexing progress and stage performance timings."""
    return DocumentService.get_indexing_progress(db, current_user.organization_id)


@router.get("", response_model=List[DocumentResponse])
def list_documents(
    repository_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List documents for the organization, optionally filtered by repository."""
    q = db.query(Document, DocumentRepository).join(
        DocumentRepository, Document.repository_id == DocumentRepository.id
    ).filter(Document.organization_id == current_user.organization_id)

    if repository_id:
        q = q.filter(Document.repository_id == repository_id)

    rows = q.order_by(Document.created_at.desc()).all()

    res = []
    for doc, repo in rows:
        res.append(DocumentResponse(
            id=doc.id,
            repository_id=doc.repository_id,
            repository_name=repo.name,
            organization_id=doc.organization_id,
            uploaded_by_id=doc.uploaded_by_id,
            uploaded_by_name=doc.uploaded_by.full_name if doc.uploaded_by else None,
            original_filename=doc.original_filename,
            file_type=doc.file_type,
            mime_type=doc.mime_type,
            file_size_bytes=doc.file_size_bytes,
            sha256_hash=doc.sha256_hash,
            extraction_status=doc.extraction_status,
            indexing_status=doc.indexing_status,
            page_count=doc.page_count,
            chunk_count=doc.chunk_count,
            processing_error=doc.processing_error,
            created_at=doc.created_at,
            updated_at=doc.updated_at
        ))
    return res


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document_details(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieve document details and extracted text preview."""
    doc = db.query(Document).filter(
        Document.id == document_id,
        Document.organization_id == current_user.organization_id
    ).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    repo = db.query(DocumentRepository).filter(DocumentRepository.id == doc.repository_id).first()

    # Fetch chunk text sample
    first_chunks = db.query(DocumentChunk).filter(
        DocumentChunk.document_id == doc.id
    ).order_by(DocumentChunk.chunk_index.asc()).limit(3).all()
    preview = "\n\n---\n\n".join(ch.content for ch in first_chunks) if first_chunks else None

    return DocumentDetailResponse(
        id=doc.id,
        repository_id=doc.repository_id,
        repository_name=repo.name if repo else "Default",
        organization_id=doc.organization_id,
        uploaded_by_id=doc.uploaded_by_id,
        uploaded_by_name=doc.uploaded_by.full_name if doc.uploaded_by else None,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        sha256_hash=doc.sha256_hash,
        extraction_status=doc.extraction_status,
        indexing_status=doc.indexing_status,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        processing_error=doc.processing_error,
        extracted_text_preview=preview,
        created_at=doc.created_at,
        updated_at=doc.updated_at
    )


@router.get("/{document_id}/file")
def get_document_file(
    document_id: str,
    token: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Directly serve or open the document file from the repository in browser tab or viewer.
    Accepts Bearer auth header or ?token= query parameter for direct browser tabs.
    """
    user_id = None
    if token:
        try:
            payload = decode_access_token(token)
            user_id = payload.get("sub")
        except Exception:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token.")

    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication token required.")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")

    doc = db.query(Document).filter(
        Document.id == document_id,
        Document.organization_id == user.organization_id
    ).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    if not os.path.exists(doc.storage_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found on repository storage.")

    media_type = doc.mime_type
    if not media_type or media_type == "application/octet-stream":
        if doc.file_type == "pdf":
            media_type = "application/pdf"
        elif doc.file_type == "txt":
            media_type = "text/plain; charset=utf-8"
        elif doc.file_type == "csv":
            media_type = "text/csv; charset=utf-8"
        elif doc.file_type == "json":
            media_type = "application/json"
        elif doc.file_type == "docx":
            media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    return FileResponse(
        path=doc.storage_path,
        media_type=media_type,
        filename=doc.original_filename,
        content_disposition_type="inline"
    )


@router.post("/{document_id}/reindex", response_model=DocumentResponse)
def reindex_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Re-run extraction and vector embedding pipeline on an existing document."""
    doc = db.query(Document).filter(
        Document.id == document_id,
        Document.organization_id == current_user.organization_id
    ).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    DocumentService.process_and_index_document(db, doc.id)
    repo = db.query(DocumentRepository).filter(DocumentRepository.id == doc.repository_id).first()

    return DocumentResponse(
        id=doc.id,
        repository_id=doc.repository_id,
        repository_name=repo.name if repo else None,
        organization_id=doc.organization_id,
        uploaded_by_id=doc.uploaded_by_id,
        uploaded_by_name=doc.uploaded_by.full_name if doc.uploaded_by else None,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        mime_type=doc.mime_type,
        file_size_bytes=doc.file_size_bytes,
        sha256_hash=doc.sha256_hash,
        extraction_status=doc.extraction_status,
        indexing_status=doc.indexing_status,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        processing_error=doc.processing_error,
        created_at=doc.created_at,
        updated_at=doc.updated_at
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Delete a document, its file on disk, and all associated vector chunks."""
    doc = db.query(Document).filter(
        Document.id == document_id,
        Document.organization_id == current_user.organization_id
    ).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    if os.path.exists(doc.storage_path):
        try:
            os.remove(doc.storage_path)
        except Exception:
            pass

    db.delete(doc)
    db.commit()
    return None


# -------------------------------------------------------------------
# SEARCH & AI DOCUMENT Q&A ENDPOINTS
# -------------------------------------------------------------------

@router.post("/search", response_model=SearchResultResponse)
def search_documents(
    search_req: SearchQueryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Semantic vector, keyword, or hybrid search across indexed chunks."""
    citations = DocumentService.search_knowledge_base(
        db=db,
        organization_id=current_user.organization_id,
        query=search_req.query,
        repository_id=search_req.repository_id,
        document_id=search_req.document_id,
        limit=search_req.limit,
        mode=search_req.mode
    )
    return SearchResultResponse(
        query=search_req.query,
        total_results=len(citations),
        mode=search_req.mode,
        results=citations
    )


@router.post("/qa", response_model=QAResponse)
def ask_knowledge_base(
    qa_req: QARequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    AI-Powered Grounded Q&A against uploaded safety manuals, SOPs, and inspection reports.
    Returns synthesized answer and verifiable citations.
    """
    answer_res = DocumentService.answer_question(
        db=db,
        organization_id=current_user.organization_id,
        question=qa_req.question,
        repository_id=qa_req.repository_id,
        document_id=qa_req.document_id,
        max_citations=qa_req.max_citations
    )
    return answer_res
