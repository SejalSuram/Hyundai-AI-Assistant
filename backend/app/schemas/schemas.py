"""Pydantic v2 schemas for API request validation and response serialization."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.models import ProcessingStatus


# --- Authentication ---


class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: EmailStr
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Documents ---


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    document_name: str
    vehicle_model: str
    upload_date: datetime
    file_size: int
    page_count: int
    chunk_count: int
    processing_status: ProcessingStatus
    error_message: Optional[str] = None


class DocumentListOut(BaseModel):
    documents: List[DocumentOut]
    total: int


# --- RAG & Chat ---


class SourceCitation(BaseModel):
    document_id: str
    document_name: str
    vehicle_model: str
    page_number: int
    chunk_id: str
    snippet: str
    score: Optional[float] = None


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    session_id: Optional[str] = None
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    similarity_threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    vehicle_model: Optional[str] = Field(default=None, max_length=120)
    document_id: Optional[str] = Field(default=None, max_length=36)


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    role: str
    message: str
    sources: Optional[List[SourceCitation]] = None
    created_at: datetime


class ChatResponse(BaseModel):
    session_id: str
    session_title: str
    user_message: ChatMessageOut
    assistant_message: ChatMessageOut
    sources: List[SourceCitation]


class ChatSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0
    last_message_preview: Optional[str] = None


class ChatSessionDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    messages: List[ChatMessageOut]


class ChatSessionUpdate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)


# --- Vehicles & Comparison ---


class VehicleSummaryOut(BaseModel):
    model: str
    slug: str
    tagline: str
    brochure_available: bool
    document_count: int
    chunk_count: int
    documents: List[DocumentOut]
    message: Optional[str] = None


class VehicleDetailOut(BaseModel):
    model: str
    slug: str
    brochure_available: bool
    message: Optional[str] = None
    documents: List[DocumentOut]
    overview: Optional[str] = None
    specifications: Dict[str, Any] = Field(default_factory=dict)
    variants: List[str] = Field(default_factory=list)
    sources: List[SourceCitation] = Field(default_factory=list)


class VehicleCompareRequest(BaseModel):
    model_a: str = Field(..., min_length=1, max_length=120)
    model_b: str = Field(..., min_length=1, max_length=120)
    variant_a: Optional[str] = Field(default=None, max_length=120)
    variant_b: Optional[str] = Field(default=None, max_length=120)


class VehicleCompareCategory(BaseModel):
    category: str
    model_a_value: str
    model_b_value: str
    is_different: bool


class VehicleCompareResponse(BaseModel):
    model_a: str
    model_b: str
    variant_a: Optional[str] = None
    variant_b: Optional[str] = None
    model_a_available: bool
    model_b_available: bool
    comparison_table: List[VehicleCompareCategory]
    summary: str
    sources_a: List[SourceCitation]
    sources_b: List[SourceCitation]


# --- Dashboard ---


class DashboardStatsOut(BaseModel):
    total_brochures: int
    completed_documents: int
    pending_documents: int
    failed_documents: int
    total_chat_sessions: int
    recent_brochures: List[DocumentOut]
    recent_chats: List[ChatSessionOut]
