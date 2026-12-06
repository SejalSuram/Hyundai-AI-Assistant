"""Vehicle Explorer and Vehicle Comparison endpoints backed by indexed brochures."""

from typing import Dict, List, Tuple

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.documents import normalize_vehicle_model
from app.database.session import get_db
from app.models.models import Document, ProcessingStatus, User
from app.schemas.schemas import (
    DocumentOut,
    VehicleCompareRequest,
    VehicleCompareResponse,
    VehicleDetailOut,
    VehicleSummaryOut,
)
from app.services.ai_agent import ai_agent
from app.services.embedding_service import EmbeddingServiceError
from app.services.rag_pipeline import RAGConfigurationError

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])

DEFAULT_VEHICLE_CATALOG: List[Tuple[str, str]] = [
    ("Hyundai Alcazar", "3-row premium SUV built for family comfort and versatile touring."),
    ("Hyundai Creta", "Iconic mid-size SUV blending bold design, safety, and connected tech."),
    ("Hyundai i20", "Sporty premium hatchback engineered for agile city driving and style."),
    ("Hyundai Aura", "Refined compact sedan delivering everyday comfort and practicality."),
]

# In-memory cache of extracted vehicle profiles keyed by (user_id, model, doc_signature)
_vehicle_profile_cache: Dict[Tuple[str, str, str], VehicleDetailOut] = {}


def _to_slug(model_name: str) -> str:
    return "-".join(model_name.lower().split())


def _resolve_model_name(model_param: str) -> str:
    cleaned = model_param.replace("-", " ").strip()
    return normalize_vehicle_model(cleaned)


@router.get("", response_model=List[VehicleSummaryOut])
def list_vehicles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[VehicleSummaryOut]:
    """List Hyundai models and whether indexed brochure data is available for each."""
    docs = list(
        db.scalars(
            select(Document)
            .where(
                Document.user_id == current_user.id,
                Document.processing_status == ProcessingStatus.COMPLETED,
            )
            .order_by(Document.upload_date.desc())
        ).all()
    )

    docs_by_model: Dict[str, List[Document]] = {}
    for doc in docs:
        docs_by_model.setdefault(doc.vehicle_model, []).append(doc)

    summaries: List[VehicleSummaryOut] = []
    seen_models = set()

    for model_name, tagline in DEFAULT_VEHICLE_CATALOG:
        seen_models.add(model_name)
        model_docs = docs_by_model.get(model_name, [])
        available = len(model_docs) > 0
        summaries.append(
            VehicleSummaryOut(
                model=model_name,
                slug=_to_slug(model_name),
                tagline=tagline,
                brochure_available=available,
                document_count=len(model_docs),
                chunk_count=sum(d.chunk_count for d in model_docs),
                documents=[DocumentOut.model_validate(d) for d in model_docs],
                message=(
                    None
                    if available
                    else "Brochure not available. Upload the relevant brochure to explore specifications."
                ),
            )
        )

    # Include any extra Hyundai models uploaded by the user
    for model_name, model_docs in docs_by_model.items():
        if model_name in seen_models:
            continue
        summaries.append(
            VehicleSummaryOut(
                model=model_name,
                slug=_to_slug(model_name),
                tagline="Uploaded Hyundai model brochure.",
                brochure_available=True,
                document_count=len(model_docs),
                chunk_count=sum(d.chunk_count for d in model_docs),
                documents=[DocumentOut.model_validate(d) for d in model_docs],
                message=None,
            )
        )

    return summaries


@router.get("/{model}", response_model=VehicleDetailOut)
def get_vehicle_details(
    model: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VehicleDetailOut:
    """Dynamically retrieve brochure-grounded specifications for a Hyundai model."""
    resolved_model = _resolve_model_name(model)
    docs = list(
        db.scalars(
            select(Document)
            .where(
                Document.user_id == current_user.id,
                Document.vehicle_model == resolved_model,
                Document.processing_status == ProcessingStatus.COMPLETED,
            )
            .order_by(Document.upload_date.desc())
        ).all()
    )

    if not docs:
        return VehicleDetailOut(
            model=resolved_model,
            slug=_to_slug(resolved_model),
            brochure_available=False,
            message="Brochure not available. Upload the relevant brochure to explore specifications.",
            documents=[],
            overview=None,
            specifications={},
            variants=[],
            sources=[],
        )

    doc_sig = "|".join(f"{d.id}:{d.chunk_count}" for d in docs)
    cache_key = (current_user.id, resolved_model, doc_sig)
    if cache_key in _vehicle_profile_cache:
        return _vehicle_profile_cache[cache_key]

    try:
        overview, specs, variants, citations = ai_agent.extract_vehicle_profile(
            user_id=current_user.id,
            vehicle_model=resolved_model,
        )
    except (EmbeddingServiceError, RAGConfigurationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    detail = VehicleDetailOut(
        model=resolved_model,
        slug=_to_slug(resolved_model),
        brochure_available=True,
        message=None,
        documents=[DocumentOut.model_validate(d) for d in docs],
        overview=overview,
        specifications=specs,
        variants=variants,
        sources=citations,
    )
    _vehicle_profile_cache[cache_key] = detail
    return detail


@router.post("/compare", response_model=VehicleCompareResponse)
def compare_vehicles(
    payload: VehicleCompareRequest,
    current_user: User = Depends(get_current_user),
) -> VehicleCompareResponse:
    """Compare two Hyundai models/variants strictly using uploaded brochure data."""
    model_a = normalize_vehicle_model(payload.model_a)
    model_b = normalize_vehicle_model(payload.model_b)

    try:
        avail_a, avail_b, table, summary, sources_a, sources_b = ai_agent.compare_vehicles(
            user_id=current_user.id,
            model_a=model_a,
            model_b=model_b,
            variant_a=payload.variant_a.strip() if payload.variant_a else None,
            variant_b=payload.variant_b.strip() if payload.variant_b else None,
        )
    except (EmbeddingServiceError, RAGConfigurationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to compare vehicles: {exc}",
        ) from exc

    return VehicleCompareResponse(
        model_a=model_a,
        model_b=model_b,
        variant_a=payload.variant_a,
        variant_b=payload.variant_b,
        model_a_available=avail_a,
        model_b_available=avail_b,
        comparison_table=table,
        summary=summary,
        sources_a=sources_a,
        sources_b=sources_b,
    )
