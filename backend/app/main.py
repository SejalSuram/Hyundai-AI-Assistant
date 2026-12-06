"""FastAPI application entrypoint for Hyundai AI Automotive Assistant."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, chat, dashboard, documents, vehicles
from app.core.config import get_settings
from app.database.session import init_db

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Ensure upload/vector directories exist and initialize database schema."""
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Path(settings.CHROMA_PERSIST_DIRECTORY).mkdir(parents=True, exist_ok=True)
    init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="Intelligent Hyundai automotive consultant powered by brochure-based RAG, Gemini, and ChromaDB.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(documents.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(vehicles.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")


@app.get("/api/health", tags=["Health"])
def health_check() -> dict:
    """Health check endpoint reporting configuration readiness (without exposing secrets)."""
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "gemini_configured": bool(
            settings.effective_gemini_api_key
            and settings.effective_gemini_api_key != "your-google-gemini-api-key"
        ),
        "chat_model": settings.GEMINI_CHAT_MODEL,
        "embedding_model": settings.GEMINI_EMBEDDING_MODEL,
    }
