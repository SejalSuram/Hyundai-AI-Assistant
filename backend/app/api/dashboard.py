"""Dashboard analytics and recent activity endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import ChatSession, Document, ProcessingStatus, User
from app.schemas.schemas import ChatSessionOut, DashboardStatsOut, DocumentOut

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardStatsOut:
    """Return user-scoped brochure counts, chat metrics, and recent activity."""
    total_brochures = db.scalar(
        select(func.count(Document.id)).where(Document.user_id == current_user.id)
    ) or 0

    completed_documents = db.scalar(
        select(func.count(Document.id)).where(
            Document.user_id == current_user.id,
            Document.processing_status == ProcessingStatus.COMPLETED,
        )
    ) or 0

    pending_documents = db.scalar(
        select(func.count(Document.id)).where(
            Document.user_id == current_user.id,
            Document.processing_status.in_(
                [ProcessingStatus.UPLOADED, ProcessingStatus.PROCESSING]
            ),
        )
    ) or 0

    failed_documents = db.scalar(
        select(func.count(Document.id)).where(
            Document.user_id == current_user.id,
            Document.processing_status == ProcessingStatus.FAILED,
        )
    ) or 0

    total_chat_sessions = db.scalar(
        select(func.count(ChatSession.id)).where(ChatSession.user_id == current_user.id)
    ) or 0

    recent_docs = list(
        db.scalars(
            select(Document)
            .where(Document.user_id == current_user.id)
            .order_by(Document.upload_date.desc())
            .limit(5)
        ).all()
    )

    recent_sessions = list(
        db.scalars(
            select(ChatSession)
            .where(ChatSession.user_id == current_user.id)
            .options(selectinload(ChatSession.messages))
            .order_by(ChatSession.updated_at.desc())
            .limit(5)
        ).all()
    )

    recent_chats = [
        ChatSessionOut(
            id=s.id,
            user_id=s.user_id,
            title=s.title,
            created_at=s.created_at,
            updated_at=s.updated_at,
            message_count=len(s.messages),
            last_message_preview=(
                s.messages[-1].message.replace("\n", " ").strip()[:100]
                if s.messages
                else None
            ),
        )
        for s in recent_sessions
    ]

    return DashboardStatsOut(
        total_brochures=total_brochures,
        completed_documents=completed_documents,
        pending_documents=pending_documents,
        failed_documents=failed_documents,
        total_chat_sessions=total_chat_sessions,
        recent_brochures=[DocumentOut.model_validate(d) for d in recent_docs],
        recent_chats=recent_chats,
    )
