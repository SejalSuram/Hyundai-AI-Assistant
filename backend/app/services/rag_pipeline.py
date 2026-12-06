"""Core Retrieval-Augmented Generation (RAG) pipeline using Gemini & ChromaDB."""

from typing import Dict, List, Optional, Sequence, Tuple

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from app.core.config import get_settings
from app.schemas.schemas import SourceCitation
from app.services.embedding_service import embedding_service
from app.services.vector_store import RetrievedChunk, vector_store


class RAGConfigurationError(Exception):
    """Raised when Gemini LLM API configuration is missing or invalid."""


class RAGPipeline:
    """Retrieves grounded brochure chunks from ChromaDB and generates Gemini answers."""

    @property
    def settings(self):
        return get_settings()

    def _build_llm(self, temperature: float = 0.2) -> ChatGoogleGenerativeAI:
        api_key = self.settings.effective_gemini_api_key
        if not api_key or api_key == "your-google-gemini-api-key":
            raise RAGConfigurationError(
                "GEMINI_API_KEY is not configured. Please set a valid GEMINI_API_KEY in backend/.env."
            )
        return ChatGoogleGenerativeAI(
            model=self.settings.GEMINI_CHAT_MODEL,
            google_api_key=api_key,
            temperature=temperature,
        )

    def retrieve(
        self,
        *,
        query: str,
        user_id: str,
        top_k: Optional[int] = None,
        similarity_threshold: Optional[float] = None,
        vehicle_model: Optional[str] = None,
        document_id: Optional[str] = None,
        target_models: Optional[Sequence[str]] = None,
    ) -> List[RetrievedChunk]:
        """Embed the query and retrieve top matching brochure chunks from ChromaDB."""
        k = top_k if top_k is not None else self.settings.DEFAULT_TOP_K
        threshold = (
            similarity_threshold
            if similarity_threshold is not None
            else self.settings.DEFAULT_SIMILARITY_THRESHOLD
        )

        query_vec = embedding_service.embed_query(query)

        # If explicit model/document filter is provided, query directly with it
        if vehicle_model or document_id:
            return vector_store.query(
                query_embedding=query_vec,
                user_id=user_id,
                top_k=k,
                similarity_threshold=threshold,
                vehicle_model=vehicle_model,
                document_id=document_id,
            )

        # Balanced multi-model retrieval when comparing or querying multiple models
        if target_models and len(target_models) > 1:
            per_model_k = max(3, (k + len(target_models) - 1) // len(target_models) + 1)
            combined: Dict[str, RetrievedChunk] = {}
            for model in target_models:
                hits = vector_store.query(
                    query_embedding=query_vec,
                    user_id=user_id,
                    top_k=per_model_k,
                    similarity_threshold=threshold,
                    vehicle_model=model,
                )
                for h in hits:
                    if h.chunk_id not in combined or h.similarity > combined[h.chunk_id].similarity:
                        combined[h.chunk_id] = h
            # Also run a global search in case model names differ slightly in metadata
            global_hits = vector_store.query(
                query_embedding=query_vec,
                user_id=user_id,
                top_k=k,
                similarity_threshold=threshold,
            )
            for h in global_hits:
                if h.chunk_id not in combined or h.similarity > combined[h.chunk_id].similarity:
                    combined[h.chunk_id] = h
            ranked = sorted(combined.values(), key=lambda c: c.similarity, reverse=True)
            return ranked[: max(k, len(target_models) * 3)]

        return vector_store.query(
            query_embedding=query_vec,
            user_id=user_id,
            top_k=k,
            similarity_threshold=threshold,
        )

    @staticmethod
    def format_context(chunks: List[RetrievedChunk]) -> str:
        """Format retrieved chunks with document name, model, and page number."""
        if not chunks:
            return "NO MATCHING BROCHURE CHUNKS RETRIEVED."
        blocks: List[str] = []
        for idx, chunk in enumerate(chunks, start=1):
            blocks.append(
                f"[Chunk {idx} | Document: {chunk.document_name} | Vehicle Model: {chunk.vehicle_model} "
                f"| Page: {chunk.page_number} | Relevance: {chunk.similarity:.2f}]\n"
                f"{chunk.text}"
            )
        return "\n\n---\n\n".join(blocks)

    @staticmethod
    def to_citations(chunks: List[RetrievedChunk]) -> List[SourceCitation]:
        """Convert retrieved chunks into structured source citations for UI display."""
        citations: List[SourceCitation] = []
        seen = set()
        for chunk in chunks:
            key = (chunk.document_id, chunk.page_number, chunk.chunk_id)
            if key in seen:
                continue
            seen.add(key)
            snippet = chunk.text.replace("\n", " ").strip()
            if len(snippet) > 220:
                snippet = snippet[:217].rstrip() + "..."
            citations.append(
                SourceCitation(
                    document_id=chunk.document_id,
                    document_name=chunk.document_name,
                    vehicle_model=chunk.vehicle_model,
                    page_number=chunk.page_number,
                    chunk_id=chunk.chunk_id,
                    snippet=snippet,
                    score=chunk.similarity,
                )
            )
        return citations

    def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        history: Optional[List[Tuple[str, str]]] = None,
        temperature: float = 0.2,
    ) -> str:
        """Invoke Gemini chat model with system prompt, history, and grounded user prompt."""
        llm = self._build_llm(temperature=temperature)
        messages: List[BaseMessage] = [SystemMessage(content=system_prompt)]
        if history:
            for role, content in history[-10:]:
                if role == "user":
                    messages.append(HumanMessage(content=content))
                elif role == "assistant":
                    messages.append(AIMessage(content=content))
        messages.append(HumanMessage(content=user_prompt))
        response = llm.invoke(messages)
        content = response.content
        if isinstance(content, list):
            parts = [str(part.get("text", part)) if isinstance(part, dict) else str(part) for part in content]
            return "\n".join(parts).strip()
        return str(content).strip()


rag_pipeline = RAGPipeline()
