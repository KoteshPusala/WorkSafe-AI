import os
import uuid
import hashlib
import json
import logging
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.models.document_repository import DocumentRepository
from app.models.document import Document, DocumentChunk
from app.models.user import User
from app.schemas.document_schemas import CitationItem, QAResponse, SearchResultResponse
from app.services.document_extractor import DocumentExtractor
from app.services.vector_service import VectorEmbeddingEngine
from app.core.config import settings

logger = logging.getLogger("safevision.document_service")


class DocumentService:
    SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".csv", ".json"}
    MAGIC_SIGNATURES = {
        b"%PDF": "pdf",
        b"PK\x03\x04": "docx",  # Zip-based docx
    }
    MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB

    @classmethod
    def seed_default_repositories(cls, db: Session, organization_id: str):
        """Seeds initial default repositories and foundational safety standards."""
        defaults = [
            ("Inspection Reports", "Routine safety audits, compliance walkthroughs, and hazard reports.", "Audit"),
            ("Standard Operating Procedures (SOPs)", "Mandatory equipment handling guidelines and plant safety SOPs.", "Procedure"),
            ("Safety Manuals", "OSHA regulatory standards, personal protective gear policies, and protocols.", "Policy"),
        ]
        created_repos = {}
        for name, desc, cat in defaults:
            existing = db.query(DocumentRepository).filter(
                DocumentRepository.organization_id == organization_id,
                DocumentRepository.name == name
            ).first()
            if not existing:
                repo = DocumentRepository(
                    name=name,
                    description=desc,
                    category=cat,
                    organization_id=organization_id
                )
                db.add(repo)
                db.commit()
                db.refresh(repo)
                created_repos[name] = repo
            else:
                created_repos[name] = existing

        # Ensure standard safety manuals and inspection reports are seeded for this organization
        upload_dir = Path(settings.UPLOAD_DIR) / "knowledge_base"
        upload_dir.mkdir(parents=True, exist_ok=True)

        seed_docs = [
            (
                "OSHA_Welding_and_Hot_Work_Safety_Manual.txt",
                created_repos.get("Safety Manuals"),
                (
                    "OSHA WELDING AND HOT WORK SAFETY STANDARD 2026.\n"
                    "Section 1: Mandatory PPE Requirements for Welding.\n"
                    "All welders and assistants must wear shade 10-12 auto-darkening welding helmets with side shields, "
                    "heavy leather split-cowhide welding gloves, and flame-resistant high-visibility protective jackets or vests. "
                    "Steel-toe work boots with metatarsal guards are mandatory. Synthetic or flammable clothing is strictly prohibited.\n\n"
                    "Section 2: Confined Space Entry Protocol for Welding.\n"
                    "Before entering any confined space, tank, or storage vessel, atmospheric testing must be performed using a calibrated 4-gas detector. "
                    "Oxygen levels must measure between 19.5% and 23.5%. Continuous forced mechanical ventilation is mandatory throughout the operation. "
                    "A certified standby safety attendant must remain stationed immediately outside the entry portal at all times with emergency rescue gear."
                )
            ),
            (
                "Construction_Safety_SOP_and_Fall_Protection.txt",
                created_repos.get("Standard Operating Procedures (SOPs)"),
                (
                    "STANDARD OPERATING PROCEDURE: CONSTRUCTION SAFETY AND ELEVATED WORK.\n"
                    "Section 1: Hardhat and Head Protection Requirements on Construction Sites.\n"
                    "All workers, supervisory personnel, and site visitors must wear ANSI Z89.1 certified Type I or Type II protective hardhats at all times "
                    "within designated hardhat construction zones. Hardhats must be inspected daily for cracks, dents, or suspension degradation. "
                    "Chin straps are mandatory when working at heights, near edges, or in high-wind environments.\n\n"
                    "Section 2: Mandatory Fall Protection Protocols.\n"
                    "100% continuous tie-off fall protection is mandatory for all personnel working at heights of 6 feet (1.8 meters) or greater. "
                    "Approved personal fall arrest systems (PFAS) consist of a full-body harness, shock-absorbing lanyard, and certified 5,000 lb anchor point. "
                    "Perimeter guardrails with mid-rails and toe boards are strictly required on all open scaffolding and floor edges."
                )
            ),
            (
                "Plant_Hazard_Inspection_Report.txt",
                created_repos.get("Inspection Reports"),
                (
                    "FACILITY SAFETY AUDIT AND HAZARD INSPECTION REPORT 2026.\n"
                    "Section 1: Safety Precautions and High Severity Findings.\n"
                    "Immediate safety precautions required: clear all emergency egress exit corridors and ensure 36-inch clearance around all electrical panels. "
                    "Daily pre-shift inspections must be documented for all overhead cranes, forklifts, and rigging hardware. "
                    "Defective power cords and damaged GFCI units must be tagged out of service immediately.\n\n"
                    "Section 2: Industrial Hygiene and Fire Prevention.\n"
                    "Flammable chemicals and solvents must be stored inside approved yellow double-walled safety cabinets. "
                    "All chemical secondary containers must display GHS hazard communication labels."
                )
            )
        ]

        for filename, repo_obj, content in seed_docs:
            if not repo_obj:
                continue
            existing_doc = db.query(Document).filter(
                Document.organization_id == organization_id,
                Document.original_filename == filename
            ).first()
            if existing_doc:
                continue

            file_path = upload_dir / f"seed_{uuid.uuid4().hex[:8]}_{filename}"
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(content)

            file_bytes = content.encode("utf-8")
            sha256 = hashlib.sha256(file_bytes).hexdigest()

            doc = Document(
                repository_id=repo_obj.id,
                organization_id=organization_id,
                original_filename=filename,
                file_type="txt",
                mime_type="text/plain",
                file_size_bytes=len(file_bytes),
                sha256_hash=sha256,
                storage_path=str(file_path),
                extraction_status="processing",
                indexing_status="processing"
            )
            db.add(doc)
            db.commit()
            db.refresh(doc)
            cls.process_and_index_document(db, doc.id)

    @classmethod
    def validate_file_signature(cls, file_bytes: bytes, filename: str) -> str:
        """
        Validates extension and binary magic bytes to prevent spoofed file uploads.
        """
        ext = Path(filename).suffix.lower()
        if ext not in cls.SUPPORTED_EXTENSIONS:
            raise ValueError(f"File extension '{ext}' is not supported. Allowed: PDF, DOCX, TXT, CSV, JSON.")

        if len(file_bytes) > cls.MAX_FILE_SIZE_BYTES:
            raise ValueError(f"File size exceeds maximum allowed limit of 50 MB.")

        if len(file_bytes) < 4:
            raise ValueError("Uploaded file is empty or corrupted.")

        # Binary magic checks for PDF & DOCX
        if ext == ".pdf" and not file_bytes.startswith(b"%PDF"):
            raise ValueError("Invalid or corrupted PDF file header.")

        if ext == ".docx" and not file_bytes.startswith(b"PK\x03\x04"):
            raise ValueError("Invalid or corrupted DOCX file header.")

        return ext.replace(".", "")

    @classmethod
    def calculate_sha256(cls, file_bytes: bytes) -> str:
        return hashlib.sha256(file_bytes).hexdigest()

    # Latest pipeline stage timings cache for real-time observability
    LATEST_METRICS: Dict[str, Any] = {}

    @classmethod
    def process_and_index_document(
        cls,
        db: Session,
        document_id: str
    ) -> Document:
        """
        High-Performance Document Indexing Pipeline:
        1. Fast text extraction with optimized OCR buffers
        2. Cleaned sliding-window chunking
        3. Batch vectorized embeddings with memory cache
        4. High-throughput bulk database insertion & unified commit
        """
        import time
        t_start = time.perf_counter()

        doc = db.query(Document).filter(Document.id == document_id).first()
        if not doc:
            raise ValueError("Document not found")

        doc.extraction_status = "processing"
        doc.indexing_status = "processing"
        doc.processing_error = None
        db.commit()

        try:
            # 1. Text Extraction
            t0 = time.perf_counter()
            pages_content = DocumentExtractor.extract_text_by_pages(doc.storage_path, doc.file_type)
            doc.page_count = len(pages_content)
            doc.extraction_status = "completed"
            t_extract = time.perf_counter() - t0

            # 2. Chunking
            t0 = time.perf_counter()
            chunks_data = DocumentExtractor.chunk_document(pages_content, chunk_size=400, chunk_overlap=80)
            if not chunks_data:
                raise ValueError("Document contains no readable text content.")
            t_chunk = time.perf_counter() - t0

            # 3. Batch Vector Embeddings Generation (vectorized & cached)
            t0 = time.perf_counter()
            chunk_texts = [c["content"] for c in chunks_data]
            embeddings = VectorEmbeddingEngine.generate_embeddings_batch(chunk_texts, batch_size=64)
            t_emb = time.perf_counter() - t0

            # 4. High-throughput Bulk Persistence
            t0 = time.perf_counter()
            # Clean previous chunks if re-indexing
            db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()

            # Pre-allocate ORM objects in bulk
            chunk_objects = [
                DocumentChunk(
                    document_id=doc.id,
                    chunk_index=c_data["chunk_index"],
                    page_number=c_data["page_number"],
                    content=c_data["content"],
                    token_count=c_data["token_count"],
                    embedding_json=json.dumps(embeddings[idx])
                )
                for idx, c_data in enumerate(chunks_data)
            ]
            db.bulk_save_objects(chunk_objects)

            doc.chunk_count = len(chunks_data)
            doc.indexing_status = "completed"
            db.commit()
            t_db = time.perf_counter() - t0
            t_total = time.perf_counter() - t_start

            cls.LATEST_METRICS = {
                "document_id": doc.id,
                "document_name": doc.original_filename,
                "page_count": doc.page_count,
                "chunk_count": doc.chunk_count,
                "extraction_time_s": round(t_extract, 4),
                "chunking_time_s": round(t_chunk, 4),
                "embedding_time_s": round(t_emb, 4),
                "database_insert_time_s": round(t_db, 4),
                "total_indexing_time_s": round(t_total, 4)
            }
            logger.info(f"Indexed {doc.original_filename} in {t_total:.3f}s (Extract: {t_extract:.3f}s, Chunk: {t_chunk:.3f}s, Emb: {t_emb:.3f}s, DB: {t_db:.3f}s)")

            db.refresh(doc)
            return doc

        except Exception as e:
            logger.exception(f"Error during document indexing for {doc.original_filename}: {e}")
            doc.extraction_status = "failed" if doc.extraction_status == "processing" else doc.extraction_status
            doc.indexing_status = "failed"
            doc.processing_error = str(e)
            db.commit()
            raise

    @classmethod
    def get_indexing_progress(cls, db: Session, organization_id: str) -> Dict[str, Any]:
        """Real-time indexing progress and performance statistics."""
        docs = db.query(Document).filter(Document.organization_id == organization_id).all()
        total = len(docs)
        completed = sum(1 for d in docs if d.indexing_status == "completed")
        processing = sum(1 for d in docs if d.indexing_status == "processing")
        failed = sum(1 for d in docs if d.indexing_status == "failed")
        pct = round((completed / total * 100), 1) if total > 0 else 100.0

        return {
            "total_documents": total,
            "successfully_indexed": completed,
            "currently_processing": processing,
            "failed_documents": failed,
            "percentage_completed": pct,
            "latest_stage_timings": cls.LATEST_METRICS
        }

    @classmethod
    def search_knowledge_base(
        cls,
        db: Session,
        organization_id: str,
        query: str,
        repository_id: Optional[str] = None,
        document_id: Optional[str] = None,
        limit: int = 5,
        mode: str = "hybrid"
    ) -> List[CitationItem]:
        """
        Hybrid semantic vector + keyword search across indexed chunks.
        """
        # Build base chunk query joined with Document and Repository
        q = db.query(DocumentChunk, Document, DocumentRepository).join(
            Document, DocumentChunk.document_id == Document.id
        ).outerjoin(
            DocumentRepository, Document.repository_id == DocumentRepository.id
        ).filter(
            Document.organization_id == organization_id,
            Document.indexing_status == "completed"
        )

        if repository_id:
            q = q.filter(Document.repository_id == repository_id)
        if document_id:
            q = q.filter(Document.id == document_id)

        rows = q.all()
        if not rows:
            return []

        query_vec = VectorEmbeddingEngine.generate_embedding(query)
        scored_items: List[Tuple[float, DocumentChunk, Document, DocumentRepository]] = []

        for chunk, doc, repo in rows:
            sem_score = 0.0
            kw_score = 0.0

            if mode in ("semantic", "hybrid") and chunk.embedding_json:
                chunk_vec = json.loads(chunk.embedding_json)
                sem_score = VectorEmbeddingEngine.cosine_similarity(query_vec, chunk_vec)

            if mode in ("keyword", "hybrid"):
                kw_score = VectorEmbeddingEngine.keyword_score(query, chunk.content)

            if mode == "semantic":
                combined_score = sem_score
            elif mode == "keyword":
                combined_score = kw_score
            else:  # hybrid
                # Balanced hybrid scoring with guard against zero-keyword false positives
                if kw_score < 0.05:
                    combined_score = sem_score * 0.25
                else:
                    combined_score = (0.45 * sem_score) + (0.55 * kw_score)

            # Relevance filter
            if combined_score >= 0.18 or kw_score >= 0.20:
                scored_items.append((combined_score, chunk, doc, repo))

        # Rank descending
        scored_items.sort(key=lambda x: x[0], reverse=True)
        top_items = scored_items[:limit]

        citations: List[CitationItem] = []
        for score, chunk, doc, repo in top_items:
            # Excerpt snippet
            words = chunk.content.split()
            excerpt = " ".join(words[:50]) + ("..." if len(words) > 50 else "")

            citations.append(CitationItem(
                document_id=doc.id,
                filename=doc.original_filename,
                repository_id=repo.id if repo else None,
                repository_name=repo.name if repo else "General Repository",
                page_number=chunk.page_number,
                chunk_id=chunk.id,
                excerpt=excerpt,
                score=round(score, 4)
            ))

        return citations

    @classmethod
    def answer_question(
        cls,
        db: Session,
        organization_id: str,
        question: str,
        repository_id: Optional[str] = None,
        document_id: Optional[str] = None,
        max_citations: int = 5
    ) -> QAResponse:
        """
        Strict Grounded QA: Retrieves citations, generates structured synthesis strictly from facts,
        or explicitly declares when information is absent.
        """
        citations = cls.search_knowledge_base(
            db=db,
            organization_id=organization_id,
            query=question,
            repository_id=repository_id,
            document_id=document_id,
            limit=max_citations,
            mode="hybrid"
        )

        # Fallback to organization-wide search if repository-specific filter had no direct matches
        if (not citations or citations[0].score < 0.18) and repository_id:
            fallback_citations = cls.search_knowledge_base(
                db=db,
                organization_id=organization_id,
                query=question,
                repository_id=None,
                document_id=document_id,
                limit=max_citations,
                mode="hybrid"
            )
            if fallback_citations and fallback_citations[0].score >= 0.18:
                citations = fallback_citations

        # Relevance threshold - require verified topical relevance
        if not citations or citations[0].score < 0.18:
            return QAResponse(
                question=question,
                synthesized_answer="Based strictly on the documents currently indexed in your SafeSight AI Knowledge Base, there is no direct or verified information regarding this question. Please upload the relevant Standard Operating Procedure (SOP) or safety manual to get an exact answer.",
                grounded=False,
                mode="no_relevant_context",
                citations=[],
                searched_chunks_count=len(citations)
            )

        # Retrieve full chunk contents for top citations to synthesize answer
        top_chunk_ids = [c.chunk_id for c in citations[:4]]
        chunks = db.query(DocumentChunk).filter(DocumentChunk.id.in_(top_chunk_ids)).all()
        chunk_map = {ch.id: ch for ch in chunks}

        # Multi-page / multi-source tracking
        distinct_sources = []
        seen_source_keys = set()
        for c in citations[:4]:
            key = (c.filename, c.page_number)
            if key not in seen_source_keys:
                seen_source_keys.add(key)
                distinct_sources.append(f"• **{c.filename}** — Page {c.page_number}")

        # Synthesize grounded answer
        answer_parts = []
        answer_parts.append("Based on verified document analysis from your knowledge base:\n")

        for idx, cit in enumerate(citations[:4]):
            chunk_obj = chunk_map.get(cit.chunk_id)
            if chunk_obj:
                sentences = [s.strip() for s in chunk_obj.content.split(". ") if s.strip()]
                q_words = set(w.lower() for w in question.split() if len(w) > 3)
                relevant_sentences = []
                for s in sentences:
                    if any(w in s.lower() for w in q_words):
                        relevant_sentences.append(s)

                if relevant_sentences:
                    snippet = ". ".join(relevant_sentences[:2])
                    if not snippet.endswith("."):
                        snippet += "."
                    answer_parts.append(f"• **Evidence [{idx+1}]**: {snippet}\n  *(Source: {cit.filename}, Page {cit.page_number})*")
                else:
                    first_line = sentences[0] if sentences else cit.excerpt
                    answer_parts.append(f"• **Evidence [{idx+1}]**: {first_line}\n  *(Source: {cit.filename}, Page {cit.page_number})*")

        if distinct_sources:
            answer_parts.append("\n**Page-Level Citations:**\n" + "\n".join(distinct_sources))

        synthesized = "\n".join(answer_parts)

        return QAResponse(
            question=question,
            synthesized_answer=synthesized,
            grounded=True,
            mode="extractive_grounded",
            citations=citations,
            searched_chunks_count=len(citations)
        )
