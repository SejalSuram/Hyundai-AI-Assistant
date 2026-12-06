"""Document management and PDF brochure processing endpoints."""

from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.database.session import SessionLocal, get_db
from app.models.models import Document, ProcessingStatus, User, new_uuid
from app.schemas.schemas import DocumentListOut, DocumentOut
from app.services.embedding_service import EmbeddingServiceError, embedding_service
from app.services.pdf_processor import (
    PDFProcessingError,
    ScannedPDFError,
    chunk_pdf_pages,
    compute_sha256,
    extract_pages_from_pdf,
    validate_pdf_bytes,
)
from app.services.vector_store import vector_store

router = APIRouter(prefix="/documents", tags=["Documents"])


def normalize_vehicle_model(raw_model: str) -> str:
    """Normalize Hyundai vehicle model names consistently."""
    cleaned = " ".join(raw_model.strip().split())
    if not cleaned:
        return "Hyundai General"
    canonical_map = {
        "alcazar": "Hyundai Alcazar",
        "hyundai alcazar": "Hyundai Alcazar",
        "creta": "Hyundai Creta",
        "hyundai creta": "Hyundai Creta",
        "i20": "Hyundai i20",
        "hyundai i20": "Hyundai i20",
        "aura": "Hyundai Aura",
        "hyundai aura": "Hyundai Aura",
        "venue": "Hyundai Venue",
        "hyundai venue": "Hyundai Venue",
        "verna": "Hyundai Verna",
        "hyundai verna": "Hyundai Verna",
        "exter": "Hyundai Exter",
        "hyundai exter": "Hyundai Exter",
        "tucson": "Hyundai Tucson",
        "hyundai tucson": "Hyundai Tucson",
        "ioniq 5": "Hyundai Ioniq 5",
        "hyundai ioniq 5": "Hyundai Ioniq 5",
    }
    return canonical_map.get(cleaned.lower(), cleaned)


def process_document_pipeline(document_id: str, db_session_factory=SessionLocal) -> None:
    """Background PDF extraction, chunking, Gemini embedding, and ChromaDB indexing."""
    db = db_session_factory()
    try:
        doc = db.get(Document, document_id)
        if doc is None:
            return

        doc.processing_status = ProcessingStatus.PROCESSING
        doc.error_message = None
        db.commit()

        file_path = Path(doc.file_path)
        if not file_path.exists():
            raise PDFProcessingError("Stored PDF file could not be found on disk.")

        pages = extract_pages_from_pdf(file_path)
        chunks = chunk_pdf_pages(
            pages,
            document_id=doc.id,
            user_id=doc.user_id,
            document_name=doc.document_name,
            vehicle_model=doc.vehicle_model,
        )

        embeddings = embedding_service.embed_documents([c.text for c in chunks])
        vector_store.upsert_chunks(chunks, embeddings)

        doc.page_count = len(pages)
        doc.chunk_count = len(chunks)
        doc.processing_status = ProcessingStatus.COMPLETED
        doc.error_message = None
        db.commit()
    except (ScannedPDFError, PDFProcessingError, EmbeddingServiceError) as exc:
        db.rollback()
        doc = db.get(Document, document_id)
        if doc is not None:
            doc.processing_status = ProcessingStatus.FAILED
            doc.error_message = str(exc)
            db.commit()
    except Exception as exc:
        db.rollback()
        doc = db.get(Document, document_id)
        if doc is not None:
            doc.processing_status = ProcessingStatus.FAILED
            doc.error_message = f"Unexpected processing error: {exc}"
            db.commit()
    finally:
        db.close()


@router.post("/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    vehicle_model: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentOut:
    """Upload a Hyundai PDF brochure, validate it, store metadata, and trigger RAG indexing."""
    settings = get_settings()
    content = await file.read()
    filename = Path(file.filename or "brochure.pdf").name

    try:
        validate_pdf_bytes(content, filename, settings.max_upload_size_bytes)
    except PDFProcessingError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    normalized_model = normalize_vehicle_model(vehicle_model)
    file_hash = compute_sha256(content)

    # Prevent duplicate document indexing for the same user
    existing = db.scalar(
        select(Document).where(
            Document.user_id == current_user.id,
            Document.file_hash == file_hash,
        )
    )
    if existing is not None:
        if existing.processing_status != ProcessingStatus.FAILED:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"This brochure ('{existing.document_name}' for {existing.vehicle_model}) "
                    "has already been uploaded and indexed."
                ),
            )
        # Allow replacing a previously failed upload of the same file
        try:
            Path(existing.file_path).unlink(missing_ok=True)
        except OSError:
            pass
        db.delete(existing)
        db.commit()

    doc_id = new_uuid()
    user_upload_dir = Path(settings.UPLOAD_DIR) / current_user.id
    user_upload_dir.mkdir(parents=True, exist_ok=True)
    safe_path = (user_upload_dir / f"{doc_id}.pdf").resolve()
    safe_path.write_bytes(content)

    doc = Document(
        id=doc_id,
        user_id=current_user.id,
        document_name=filename,
        vehicle_model=normalized_model,
        file_path=str(safe_path),
        file_hash=file_hash,
        file_size=len(content),
        processing_status=ProcessingStatus.UPLOADED,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Bind current engine's sessionmaker so tests with overridden DB sessions work seamlessly
    bind = db.get_bind()
    from sqlalchemy.orm import sessionmaker

    bound_factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    background_tasks.add_task(process_document_pipeline, doc.id, bound_factory)

    return DocumentOut.model_validate(doc)


@router.get("", response_model=DocumentListOut)
def list_documents(
    search: Optional[str] = Query(default=None, max_length=120),
    vehicle_model: Optional[str] = Query(default=None, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentListOut:
    """List user's uploaded brochures with optional search and vehicle model filters."""
    stmt = select(Document).where(Document.user_id == current_user.id)
    if vehicle_model and vehicle_model.lower() != "all":
        normalized = normalize_vehicle_model(vehicle_model)
        stmt = stmt.where(Document.vehicle_model == normalized)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            Document.document_name.ilike(pattern) | Document.vehicle_model.ilike(pattern)
        )
    stmt = stmt.order_by(Document.upload_date.desc())
    docs = list(db.scalars(stmt).all())
    return DocumentListOut(
        documents=[DocumentOut.model_validate(d) for d in docs],
        total=len(docs),
    )


@router.get("/{document_id}", response_model=DocumentOut)
def get_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentOut:
    """Retrieve metadata and processing status for a single user-owned document."""
    doc = db.get(Document, document_id)
    if doc is None or doc.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return DocumentOut.model_validate(doc)


@router.post("/{document_id}/reprocess", response_model=DocumentOut)
def reprocess_document(
    document_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentOut:
    """Re-run PDF extraction and embedding indexing for an existing document."""
    doc = db.get(Document, document_id)
    if doc is None or doc.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    vector_store.delete_document_vectors(document_id=doc.id, user_id=current_user.id)
    doc.processing_status = ProcessingStatus.UPLOADED
    doc.error_message = None
    db.commit()
    db.refresh(doc)

    from sqlalchemy.orm import sessionmaker

    bound_factory = sessionmaker(autocommit=False, autoflush=False, bind=db.get_bind())
    background_tasks.add_task(process_document_pipeline, doc.id, bound_factory)
    return DocumentOut.model_validate(doc)


@router.delete("/{document_id}", status_code=status.HTTP_200_OK)
def delete_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a user-owned document, its PDF file, and its ChromaDB vectors."""
    doc = db.get(Document, document_id)
    if doc is None or doc.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    vector_store.delete_document_vectors(document_id=doc.id, user_id=current_user.id)

    try:
        Path(doc.file_path).unlink(missing_ok=True)
    except OSError:
        pass

    db.delete(doc)
    db.commit()
    return {"message": "Document and associated embeddings deleted successfully.", "id": document_id}
