"""ChromaDB persistent vector store for brochure chunk indexing and retrieval."""

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

import chromadb
from chromadb.config import Settings as ChromaSettings

from app.core.config import get_settings
from app.services.pdf_processor import ExtractedChunk


@dataclass
class RetrievedChunk:
    """Retrieved document chunk with similarity score and provenance metadata."""

    chunk_id: str
    document_id: str
    document_name: str
    vehicle_model: str
    page_number: int
    text: str
    similarity: float


class VectorStoreService:
    """Manages persistent ChromaDB storage and user-scoped similarity search."""

    def __init__(self) -> None:
        self._client = None
        self._collection = None

    def _get_collection(self):
        if self._collection is not None:
            return self._collection
        settings = get_settings()
        persist_dir = Path(settings.CHROMA_PERSIST_DIRECTORY)
        persist_dir.mkdir(parents=True, exist_ok=True)
        self._client = chromadb.PersistentClient(
            path=str(persist_dir),
            settings=ChromaSettings(anonymized_telemetry=False),
        )
        self._collection = self._client.get_or_create_collection(
            name=settings.CHROMA_COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
        return self._collection

    def reset_client(self) -> None:
        """Reset cached ChromaDB client/collection (useful when config changes in tests)."""
        self._client = None
        self._collection = None

    def upsert_chunks(
        self, chunks: List[ExtractedChunk], embeddings: List[List[float]]
    ) -> int:
        """Store brochure chunks, embeddings, and metadata in ChromaDB."""
        if not chunks:
            return 0
        if len(chunks) != len(embeddings):
            raise ValueError("Chunks and embeddings length mismatch.")
        collection = self._get_collection()
        collection.upsert(
            ids=[c.chunk_id for c in chunks],
            embeddings=embeddings,
            documents=[c.text for c in chunks],
            metadatas=[c.metadata for c in chunks],
        )
        return len(chunks)

    @staticmethod
    def _build_where_filter(
        *,
        user_id: str,
        vehicle_model: Optional[str] = None,
        document_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        clauses: List[Dict[str, Any]] = [{"user_id": user_id}]
        if vehicle_model:
            clauses.append({"vehicle_model": vehicle_model})
        if document_id:
            clauses.append({"document_id": document_id})
        if len(clauses) == 1:
            return clauses[0]
        return {"$and": clauses}

    def query(
        self,
        *,
        query_embedding: List[float],
        user_id: str,
        top_k: int = 5,
        similarity_threshold: float = 0.25,
        vehicle_model: Optional[str] = None,
        document_id: Optional[str] = None,
    ) -> List[RetrievedChunk]:
        """Retrieve relevant user-scoped chunks exceeding similarity_threshold."""
        collection = self._get_collection()
        where_filter = self._build_where_filter(
            user_id=user_id,
            vehicle_model=vehicle_model,
            document_id=document_id,
        )

        # Fetch count available under filter to avoid Chroma error when n_results > total
        existing = collection.get(where=where_filter, include=[])
        available = len(existing.get("ids", []))
        if available == 0:
            return []

        n_results = min(max(top_k, 1), available)
        raw = collection.query(
            query_embeddings=[query_embedding],
            n_results=n_results,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )

        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        metas = (raw.get("metadatas") or [[]])[0]
        distances = (raw.get("distances") or [[]])[0]

        results: List[RetrievedChunk] = []
        for cid, doc_text, meta, dist in zip(ids, docs, metas, distances):
            # Chroma cosine distance = 1 - cosine_similarity
            similarity = max(0.0, min(1.0, 1.0 - float(dist)))
            if similarity < similarity_threshold:
                continue
            meta = meta or {}
            results.append(
                RetrievedChunk(
                    chunk_id=str(meta.get("chunk_id") or cid),
                    document_id=str(meta.get("document_id") or ""),
                    document_name=str(meta.get("document_name") or "Unknown Brochure"),
                    vehicle_model=str(meta.get("vehicle_model") or "Hyundai"),
                    page_number=int(meta.get("page_number") or 1),
                    text=str(meta.get("source_text") or doc_text or ""),
                    similarity=round(similarity, 4),
                )
            )
        return results

    def get_model_chunks(
        self,
        *,
        user_id: str,
        vehicle_model: str,
        limit: int = 20,
    ) -> List[RetrievedChunk]:
        """Fetch stored chunks for a specific vehicle model belonging to a user."""
        collection = self._get_collection()
        where_filter = self._build_where_filter(user_id=user_id, vehicle_model=vehicle_model)
        raw = collection.get(
            where=where_filter,
            limit=limit,
            include=["documents", "metadatas"],
        )
        ids = raw.get("ids") or []
        docs = raw.get("documents") or []
        metas = raw.get("metadatas") or []

        chunks: List[RetrievedChunk] = []
        for cid, doc_text, meta in zip(ids, docs, metas):
            meta = meta or {}
            chunks.append(
                RetrievedChunk(
                    chunk_id=str(meta.get("chunk_id") or cid),
                    document_id=str(meta.get("document_id") or ""),
                    document_name=str(meta.get("document_name") or "Unknown Brochure"),
                    vehicle_model=str(meta.get("vehicle_model") or vehicle_model),
                    page_number=int(meta.get("page_number") or 1),
                    text=str(meta.get("source_text") or doc_text or ""),
                    similarity=1.0,
                )
            )
        chunks.sort(key=lambda c: (c.document_name, c.page_number, c.chunk_id))
        return chunks

    def delete_document_vectors(self, *, document_id: str, user_id: str) -> None:
        """Delete all vectors associated with a document ID and user ID."""
        collection = self._get_collection()
        where_filter = self._build_where_filter(user_id=user_id, document_id=document_id)
        collection.delete(where=where_filter)


vector_store = VectorStoreService()
