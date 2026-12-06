"""Gemini Embedding API service for brochure chunks and user queries."""

from typing import List

from langchain_google_genai import GoogleGenerativeAIEmbeddings

from app.core.config import get_settings


class EmbeddingServiceError(Exception):
    """Raised when Gemini embedding generation fails or is misconfigured."""


class GeminiEmbeddingService:
    """Generates vector embeddings using Google Gemini Embedding API."""

    @property
    def settings(self):
        return get_settings()

    def _build_client(self, task_type: str) -> GoogleGenerativeAIEmbeddings:
        api_key = self.settings.effective_gemini_api_key
        if not api_key or api_key == "your-google-gemini-api-key":
            raise EmbeddingServiceError(
                "GEMINI_API_KEY is not configured. Please set a valid GEMINI_API_KEY in backend/.env."
            )
        return GoogleGenerativeAIEmbeddings(
            model=self.settings.GEMINI_EMBEDDING_MODEL,
            google_api_key=api_key,
            task_type=task_type,
        )

    def embed_documents(self, texts: List[str], batch_size: int = 32) -> List[List[float]]:
        """Generate embeddings for document chunks in batches."""
        if not texts:
            return []
        try:
            client = self._build_client(task_type="retrieval_document")
            vectors: List[List[float]] = []
            for start in range(0, len(texts), batch_size):
                batch = texts[start : start + batch_size]
                batch_vectors = client.embed_documents(batch)
                vectors.extend(batch_vectors)
            return vectors
        except EmbeddingServiceError:
            raise
        except Exception as exc:
            raise EmbeddingServiceError(f"Failed to generate document embeddings: {exc}") from exc

    def embed_query(self, query: str) -> List[float]:
        """Generate an embedding vector for a user search query."""
        if not query or not query.strip():
            raise EmbeddingServiceError("Query text cannot be empty.")
        try:
            client = self._build_client(task_type="retrieval_query")
            return client.embed_query(query.strip())
        except EmbeddingServiceError:
            raise
        except Exception as exc:
            raise EmbeddingServiceError(f"Failed to generate query embedding: {exc}") from exc


embedding_service = GeminiEmbeddingService()
