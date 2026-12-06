import os
import io
import csv
import json
import logging
from typing import List, Tuple, Dict, Any
from pathlib import Path
from PIL import Image
import numpy as np

logger = logging.getLogger("safevision.document_extractor")

# Try importing RapidOCR (embedded ONNX-based OCR with bundled models)
try:
    from rapidocr_onnxruntime import RapidOCR
    RAPID_OCR_INSTANCE = RapidOCR()
    HAS_RAPID_OCR = True
    logger.info("RapidOCR embedded engine initialized successfully.")
except Exception as e:
    RAPID_OCR_INSTANCE = None
    HAS_RAPID_OCR = False
    logger.warning(f"RapidOCR initialization warning: {e}")

# Try importing Tesseract
try:
    import pytesseract
    HAS_PYTESSERACT = True
except ImportError:
    HAS_PYTESSERACT = False

# Try importing docx
try:
    import docx
    HAS_DOCX = True
except ImportError:
    HAS_DOCX = False

# Try importing pymupdf
try:
    import fitz  # PyMuPDF
    HAS_PYMUPDF = True
except ImportError:
    HAS_PYMUPDF = False


class DocumentExtractor:
    """
    Robust multi-format document text extraction with page-number tracking and OCR fallback.
    Supported: PDF, DOCX, TXT, CSV, JSON.
    Returns: list of tuples: (page_number: int, page_text: str)
    """

    @classmethod
    def extract_text_by_pages(cls, file_path: str, file_type: str) -> List[Tuple[int, str]]:
        ft = file_type.lower().strip().replace(".", "")
        if ft == "pdf":
            return cls._extract_pdf(file_path)
        elif ft == "docx":
            return cls._extract_docx(file_path)
        elif ft == "txt":
            return cls._extract_txt(file_path)
        elif ft == "csv":
            return cls._extract_csv(file_path)
        elif ft == "json":
            return cls._extract_json(file_path)
        else:
            raise ValueError(f"Unsupported file type: {file_type}")

    @classmethod
    def _extract_pdf(cls, file_path: str) -> List[Tuple[int, str]]:
        pages_content: List[Tuple[int, str]] = []
        if not HAS_PYMUPDF:
            raise RuntimeError("PyMuPDF (fitz) is not installed for PDF extraction.")

        doc = fitz.open(file_path)
        try:
            # Step 1: Fast native text extraction across all pages
            raw_pages = []
            total_native_chars = 0
            for page_idx in range(len(doc)):
                page = doc[page_idx]
                text = page.get_text("text").strip()
                raw_pages.append((page_idx + 1, text))
                total_native_chars += len(text)

            # If document already has readable digital text (>= 50 chars), return immediately (sub-second!)
            if total_native_chars >= 50:
                return raw_pages

            # Step 2: Only if document is truly a scanned / image-only PDF (total text < 50 chars), run OCR fallback
            logger.info(f"Document has negligible native text ({total_native_chars} chars). Running OCR fallback...")
            # Limit OCR to max 5 pages to prevent long HTTP blocking
            max_ocr_pages = min(5, len(doc))
            for page_idx in range(len(doc)):
                page_num = page_idx + 1
                text = raw_pages[page_idx][1]

                if page_idx < max_ocr_pages and len(text) < 25:
                    page = doc[page_idx]
                    pix = page.get_pixmap(dpi=96)
                    img_np = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
                    if pix.n == 4:
                        img_np = img_np[:, :, :3]

                    ocr_text = ""
                    if HAS_RAPID_OCR and RAPID_OCR_INSTANCE:
                        try:
                            ocr_res, _ = RAPID_OCR_INSTANCE(img_np)
                            if ocr_res:
                                ocr_lines = [item[1] for item in ocr_res if item and len(item) > 1 and item[1].strip()]
                                ocr_text = "\n".join(ocr_lines).strip()
                                logger.info(f"RapidOCR extracted {len(ocr_text)} chars from page {page_num}")
                        except Exception as ocr_err:
                            logger.warning(f"RapidOCR fallback error on page {page_num}: {ocr_err}")

                    if len(ocr_text) > len(text):
                        text = ocr_text

                pages_content.append((page_num, text))

            return pages_content
        finally:
            doc.close()

    @classmethod
    def _extract_docx(cls, file_path: str) -> List[Tuple[int, str]]:
        if not HAS_DOCX:
            raise RuntimeError("python-docx is not installed for DOCX extraction.")

        doc = docx.Document(file_path)
        pages_content: List[Tuple[int, str]] = []
        current_page = 1
        current_page_text: List[str] = []
        words_on_page = 0

        # Paragraphs
        for para in doc.paragraphs:
            txt = para.text.strip()
            if not txt:
                continue

            # Check for page breaks in runs
            has_break = False
            for run in para.runs:
                if 'lastRenderedPageBreak' in run._r.xml or 'w:br w:type="page"' in run._r.xml:
                    has_break = True
                    break

            if has_break and current_page_text:
                pages_content.append((current_page, "\n\n".join(current_page_text)))
                current_page += 1
                current_page_text = []
                words_on_page = 0

            current_page_text.append(txt)
            words_on_page += len(txt.split())

            # Natural page estimation (~450 words per page if no explicit breaks)
            if words_on_page >= 450:
                pages_content.append((current_page, "\n\n".join(current_page_text)))
                current_page += 1
                current_page_text = []
                words_on_page = 0

        # Tables
        for table in doc.tables:
            table_lines = []
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_text:
                    table_lines.append(row_text)
            if table_lines:
                current_page_text.append("\n".join(table_lines))

        if current_page_text:
            pages_content.append((current_page, "\n\n".join(current_page_text)))

        return pages_content if pages_content else [(1, "")]

    @classmethod
    def _extract_txt(cls, file_path: str) -> List[Tuple[int, str]]:
        encodings = ["utf-8", "utf-8-sig", "latin-1", "cp1252"]
        content = ""
        for enc in encodings:
            try:
                with open(file_path, "r", encoding=enc) as f:
                    content = f.read()
                break
            except (UnicodeDecodeError, UnicodeError):
                continue

        # Split long text documents into logical pages (~400 words per page)
        paragraphs = [p.strip() for p in content.split("\n\n") if p.strip()]
        if not paragraphs:
            return [(1, content.strip())]

        pages_content: List[Tuple[int, str]] = []
        page_num = 1
        page_paras = []
        word_count = 0

        for p in paragraphs:
            page_paras.append(p)
            word_count += len(p.split())
            if word_count >= 400:
                pages_content.append((page_num, "\n\n".join(page_paras)))
                page_num += 1
                page_paras = []
                word_count = 0

        if page_paras:
            pages_content.append((page_num, "\n\n".join(page_paras)))

        return pages_content

    @classmethod
    def _extract_csv(cls, file_path: str) -> List[Tuple[int, str]]:
        rows = []
        encodings = ["utf-8", "utf-8-sig", "latin-1"]
        for enc in encodings:
            try:
                with open(file_path, "r", encoding=enc, errors="replace") as f:
                    reader = csv.reader(f)
                    for row in reader:
                        cleaned = [c.strip() for c in row if c.strip()]
                        if cleaned:
                            rows.append(" | ".join(cleaned))
                break
            except Exception:
                continue

        # Paginate CSV (every 25 rows = 1 page)
        pages_content: List[Tuple[int, str]] = []
        page_size = 25
        for i in range(0, len(rows), page_size):
            page_num = (i // page_size) + 1
            chunk_rows = rows[i:i + page_size]
            pages_content.append((page_num, "\n".join(chunk_rows)))

        return pages_content if pages_content else [(1, "")]

    @classmethod
    def _extract_json(cls, file_path: str) -> List[Tuple[int, str]]:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            data = json.load(f)

        text = json.dumps(data, indent=2, ensure_ascii=False)
        lines = text.splitlines()
        pages_content: List[Tuple[int, str]] = []
        page_size = 60
        for i in range(0, len(lines), page_size):
            page_num = (i // page_size) + 1
            chunk_lines = lines[i:i + page_size]
            pages_content.append((page_num, "\n".join(chunk_lines)))

        return pages_content if pages_content else [(1, text)]

    @classmethod
    def chunk_document(
        cls,
        pages_content: List[Tuple[int, str]],
        chunk_size: int = 400,
        chunk_overlap: int = 80
    ) -> List[Dict[str, Any]]:
        """
        Context-Aware Semantic Chunking:
        - Prioritizes paragraph, heading, and sentence boundaries.
        - Preserves exact source page numbers and prevents cut sentences.
        - Prevents duplicate chunks and empty noise.
        """
        import re
        chunks: List[Dict[str, Any]] = []
        chunk_counter = 0
        seen_hashes = set()

        for page_num, raw_text in pages_content:
            cleaned_text = cls.clean_text(raw_text)
            if not cleaned_text:
                continue

            # Split into semantic blocks (paragraphs / table sections)
            paragraphs = [p.strip() for p in re.split(r"\n\s*\n", cleaned_text) if p.strip()]
            if not paragraphs:
                paragraphs = [cleaned_text]

            current_chunk_words: List[str] = []
            current_chunk_paras: List[str] = []

            for para in paragraphs:
                para_words = para.split()
                if not para_words:
                    continue

                # If adding this paragraph fits comfortably in chunk_size
                if len(current_chunk_words) + len(para_words) <= chunk_size:
                    current_chunk_paras.append(para)
                    current_chunk_words.extend(para_words)
                else:
                    # If we already have accumulated content, flush current chunk
                    if current_chunk_words:
                        chunk_text = "\n\n".join(current_chunk_paras)
                        chunk_hash = hash(chunk_text)
                        if chunk_hash not in seen_hashes and len(chunk_text) >= 15:
                            seen_hashes.add(chunk_hash)
                            chunks.append({
                                "chunk_index": chunk_counter,
                                "page_number": page_num,
                                "content": chunk_text,
                                "token_count": len(current_chunk_words)
                            })
                            chunk_counter += 1

                        # Carry forward overlap words for context preservation
                        overlap_words = current_chunk_words[-chunk_overlap:] if chunk_overlap > 0 else []
                        current_chunk_words = list(overlap_words)
                        current_chunk_paras = [" ".join(overlap_words)] if overlap_words else []

                    # If the single paragraph itself is larger than chunk_size, split by sentences
                    if len(para_words) > chunk_size:
                        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", para) if s.strip()]
                        for sentence in sentences:
                            s_words = sentence.split()
                            if len(current_chunk_words) + len(s_words) <= chunk_size:
                                current_chunk_paras.append(sentence)
                                current_chunk_words.extend(s_words)
                            else:
                                if current_chunk_words:
                                    s_chunk_text = " ".join(current_chunk_paras)
                                    s_hash = hash(s_chunk_text)
                                    if s_hash not in seen_hashes and len(s_chunk_text) >= 15:
                                        seen_hashes.add(s_hash)
                                        chunks.append({
                                            "chunk_index": chunk_counter,
                                            "page_number": page_num,
                                            "content": s_chunk_text,
                                            "token_count": len(current_chunk_words)
                                        })
                                        chunk_counter += 1
                                    overlap_words = current_chunk_words[-chunk_overlap:] if chunk_overlap > 0 else []
                                    current_chunk_words = list(overlap_words)
                                    current_chunk_paras = [" ".join(overlap_words)] if overlap_words else []

                                current_chunk_paras.append(sentence)
                                current_chunk_words.extend(s_words)
                    else:
                        current_chunk_paras.append(para)
                        current_chunk_words.extend(para_words)

            # Flush remaining content on this page
            if current_chunk_words:
                remaining_text = "\n\n".join(p for p in current_chunk_paras if p.strip())
                r_hash = hash(remaining_text)
                if r_hash not in seen_hashes and len(remaining_text) >= 15:
                    seen_hashes.add(r_hash)
                    chunks.append({
                        "chunk_index": chunk_counter,
                        "page_number": page_num,
                        "content": remaining_text,
                        "token_count": len(current_chunk_words)
                    })
                    chunk_counter += 1

        return chunks

    @classmethod
    def clean_text(cls, text: str) -> str:
        if not text:
            return ""
        # Remove null bytes and clean excessive blank lines
        text = text.replace("\x00", " ")
        lines = [line.strip() for line in text.splitlines()]
        cleaned = "\n".join(line for line in lines if line)
        return cleaned
