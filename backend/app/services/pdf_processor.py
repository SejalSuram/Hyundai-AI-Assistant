"""PDF validation, text extraction via PyPDF, cleaning, and chunking."""

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple

from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

from app.core.config import get_settings


class PDFProcessingError(Exception):
    """Base error raised when a PDF brochure cannot be processed."""


class ScannedPDFError(PDFProcessingError):
    """Raised when a PDF contains no extractable text (e.g., scanned image PDF)."""


@dataclass
class ExtractedChunk:
    """A preprocessed text chunk with provenance metadata."""

    chunk_id: str
    text: str
    metadata: Dict[str, object]


def compute_sha256(content: bytes) -> str:
    """Compute hex SHA-256 digest for duplicate brochure detection."""
    return hashlib.sha256(content).hexdigest()


def validate_pdf_bytes(content: bytes, filename: str, max_size_bytes: int) -> None:
    """Validate PDF extension, non-empty content, size limit, and magic header."""
    if not filename or not filename.lower().endswith(".pdf"):
        raise PDFProcessingError("Only PDF files (.pdf) are supported.")
    if not content:
        raise PDFProcessingError("Uploaded PDF file is empty.")
    if len(content) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise PDFProcessingError(f"PDF exceeds maximum allowed file size of {max_mb} MB.")
    if not content.lstrip()[:8].startswith(b"%PDF-"):
        raise PDFProcessingError("Invalid file content: file does not have a valid PDF header.")


def clean_extracted_text(raw_text: str) -> str:
    """Normalize extracted PDF text while preserving line structure for specs/tables."""
    if not raw_text:
        return ""
    # Remove null bytes and non-printable control chars except newline/tab
    text = raw_text.replace("\x00", "")
    text = re.sub(r"[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", text)
    # Rejoin hyphenated line breaks (e.g. "transmis-\nsion" -> "transmission")
    text = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", text)
    # Collapse excessive spaces/tabs per line and normalize blank lines
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned_lines: List[str] = []
    empty_run = 0
    for line in lines:
        if not line:
            empty_run += 1
            if empty_run <= 1:
                cleaned_lines.append("")
        else:
            empty_run = 0
            cleaned_lines.append(line)
    return "\n".join(cleaned_lines).strip()


def extract_pages_from_pdf(file_path: Path) -> List[Tuple[int, str]]:
    """Extract cleaned text page-by-page (1-indexed) from a PDF file."""
    try:
        reader = PdfReader(str(file_path))
    except Exception as exc:
        raise PDFProcessingError(f"Failed to read PDF file: {exc}") from exc

    if reader.is_encrypted:
        try:
            decrypt_result = reader.decrypt("")
            if decrypt_result == 0:
                raise PDFProcessingError(
                    "This PDF is password-protected. Please upload an unlocked brochure PDF."
                )
        except PDFProcessingError:
            raise
        except Exception as exc:
            raise PDFProcessingError("Unable to decrypt password-protected PDF.") from exc

    if not reader.pages:
        raise PDFProcessingError("PDF contains zero pages.")

    pages: List[Tuple[int, str]] = []
    total_alnum_chars = 0

    for idx, page in enumerate(reader.pages, start=1):
        try:
            raw_text = page.extract_text() or ""
        except Exception:
            raw_text = ""
        cleaned = clean_extracted_text(raw_text)
        if cleaned:
            alnum_count = sum(1 for ch in cleaned if ch.isalnum())
            total_alnum_chars += alnum_count
            pages.append((idx, cleaned))

    if total_alnum_chars < 30 or not pages:
        raise ScannedPDFError(
            "Unsupported or scanned PDF: no extractable text was found in this brochure. "
            "Please upload a text-based PDF brochure or run OCR before uploading."
        )

    return pages


def chunk_pdf_pages(
    pages: List[Tuple[int, str]],
    *,
    document_id: str,
    user_id: str,
    document_name: str,
    vehicle_model: str,
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> List[ExtractedChunk]:
    """Split extracted page texts into overlapping chunks with full citation metadata."""
    settings = get_settings()
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size or settings.CHUNK_SIZE,
        chunk_overlap=chunk_overlap or settings.CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", "; ", ", ", " ", ""],
    )

    chunks: List[ExtractedChunk] = []
    for page_number, page_text in pages:
        split_texts = splitter.split_text(page_text)
        for chunk_idx, text in enumerate(split_texts, start=1):
            normalized = text.strip()
            if not normalized:
                continue
            chunk_id = f"{document_id}_p{page_number}_c{chunk_idx}"
            metadata: Dict[str, object] = {
                "document_id": document_id,
                "user_id": user_id,
                "document_name": document_name,
                "vehicle_model": vehicle_model,
                "page_number": page_number,
                "chunk_id": chunk_id,
                "source_text": normalized,
            }
            chunks.append(ExtractedChunk(chunk_id=chunk_id, text=normalized, metadata=metadata))

    if not chunks:
        raise ScannedPDFError(
            "No indexable text chunks could be produced from this PDF brochure."
        )
    return chunks
