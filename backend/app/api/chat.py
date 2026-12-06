"""Conversational RAG chat and persistent chat history endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.api.documents import normalize_vehicle_model
from app.database.session import get_db
from app.models.models import ChatMessage, ChatSession, Document, ProcessingStatus, User, utcnow
from app.schemas.schemas import (
    ChatMessageOut,
    ChatRequest,
    ChatResponse,
    ChatSessionDetailOut,
    ChatSessionOut,
    ChatSessionUpdate,
)
from app.services.ai_agent import ai_agent
from app.services.embedding_service import EmbeddingServiceError
from app.services.rag_pipeline import RAGConfigurationError

router = APIRouter(prefix="/chat", tags=["AI Chat"])


def _derive_session_title(first_message: str) -> str:
    cleaned = " ".join(first_message.strip().split())
    if len(cleaned) <= 60:
        return cleaned
    return cleaned[:57].rstrip() + "..."


@router.post("", response_model=ChatResponse)
def send_chat_message(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    """Process a user question through the RAG pipeline and persist both turns."""
    question = payload.message.strip()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message cannot be empty.",
        )

    # Resolve or create ChatSession
    session: ChatSession | None = None
    if payload.session_id:
        session = db.get(ChatSession, payload.session_id)
        if session is None or session.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Chat session not found.",
            )
    else:
        session = ChatSession(
            user_id=current_user.id,
            title=_derive_session_title(question),
        )
        db.add(session)
        db.flush()

    # Load prior conversation history for multi-turn context
    prior_messages = list(
        db.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session.id)
            .order_by(ChatMessage.created_at.asc())
        ).all()
    )
    history = [(m.role, m.message) for m in prior_messages]

    # Determine available completed vehicle models for this user
    completed_models = list(
        db.scalars(
            select(Document.vehicle_model)
            .where(
                Document.user_id == current_user.id,
                Document.processing_status == ProcessingStatus.COMPLETED,
            )
            .distinct()
        ).all()
    )

    model_filter = (
        normalize_vehicle_model(payload.vehicle_model)
        if payload.vehicle_model and payload.vehicle_model.lower() != "all"
        else None
    )

    if payload.document_id:
        doc = db.get(Document, payload.document_id)
        if doc is None or doc.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Filtered document not found.",
            )

    try:
        answer_text, citations = ai_agent.answer_question(
            user_id=current_user.id,
            question=question,
            history=history,
            available_models=completed_models,
            top_k=payload.top_k,
            similarity_threshold=payload.similarity_threshold,
            vehicle_model_filter=model_filter,
            document_id_filter=payload.document_id,
        )
    except (EmbeddingServiceError, RAGConfigurationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate RAG response: {exc}",
        ) from exc

    user_msg = ChatMessage(
        session_id=session.id,
        role="user",
        message=question,
        sources=None,
    )
    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        message=answer_text,
        sources=[c.model_dump() for c in citations],
    )
    if session.title == "New Conversation" and not prior_messages:
        session.title = _derive_session_title(question)
    session.updated_at = utcnow()

    db.add(user_msg)
    db.add(assistant_msg)
    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)
    db.refresh(session)

    return ChatResponse(
        session_id=session.id,
        session_title=session.title,
        user_message=ChatMessageOut.model_validate(user_msg),
        assistant_message=ChatMessageOut.model_validate(assistant_msg),
        sources=citations,
    )


@router.get("/sessions", response_model=List[ChatSessionOut])
def list_chat_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[ChatSessionOut]:
    """List all chat sessions belonging to the authenticated user."""
    sessions = list(
        db.scalars(
            select(ChatSession)
            .where(ChatSession.user_id == current_user.id)
            .options(selectinload(ChatSession.messages))
            .order_by(ChatSession.updated_at.desc())
        ).all()
    )
    result: List[ChatSessionOut] = []
    for sess in sessions:
        msgs = sess.messages
        preview = None
        if msgs:
            last_text = msgs[-1].message.replace("\n", " ").strip()
            preview = last_text[:100] + ("..." if len(last_text) > 100 else "")
        result.append(
            ChatSessionOut(
                id=sess.id,
                user_id=sess.user_id,
                title=sess.title,
                created_at=sess.created_at,
                updated_at=sess.updated_at,
                message_count=len(msgs),
                last_message_preview=preview,
            )
        )
    return result


@router.get("/sessions/{session_id}", response_model=ChatSessionDetailOut)
def get_chat_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatSessionDetailOut:
    """Retrieve full message history for a user-owned chat session."""
    sess = db.scalar(
        select(ChatSession)
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .options(selectinload(ChatSession.messages))
    )
    if sess is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found.",
        )
    return ChatSessionDetailOut.model_validate(sess)


@router.patch("/sessions/{session_id}", response_model=ChatSessionOut)
def rename_chat_session(
    session_id: str,
    payload: ChatSessionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatSessionOut:
    """Rename a user-owned chat session."""
    sess = db.scalar(
        select(ChatSession)
        .where(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .options(selectinload(ChatSession.messages))
    )
    if sess is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found.",
        )
    sess.title = payload.title.strip()
    sess.updated_at = utcnow()
    db.commit()
    db.refresh(sess)
    return ChatSessionOut(
        id=sess.id,
        user_id=sess.user_id,
        title=sess.title,
        created_at=sess.created_at,
        updated_at=sess.updated_at,
        message_count=len(sess.messages),
        last_message_preview=sess.messages[-1].message[:100] if sess.messages else None,
    )


@router.delete("/sessions/{session_id}/messages", status_code=status.HTTP_200_OK)
def clear_chat_session_messages(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Clear all messages inside a chat session while preserving the session."""
    sess = db.get(ChatSession, session_id)
    if sess is None or sess.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found.",
        )
    db.execute(delete(ChatMessage).where(ChatMessage.session_id == session_id))
    sess.updated_at = utcnow()
    db.commit()
    return {"message": "Conversation messages cleared.", "session_id": session_id}


@router.delete("/sessions/{session_id}", status_code=status.HTTP_200_OK)
def delete_chat_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a user-owned chat session and its messages."""
    sess = db.get(ChatSession, session_id)
    if sess is None or sess.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found.",
        )
    db.delete(sess)
    db.commit()
    return {"message": "Chat session deleted successfully.", "id": session_id}
