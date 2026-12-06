"""Hyundai Automotive Consultant AI Agent with specialized RAG capabilities."""

import json
import re
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.schemas import SourceCitation, VehicleCompareCategory
from app.services.rag_pipeline import rag_pipeline
from app.services.vector_store import RetrievedChunk, vector_store

KNOWN_HYUNDAI_MODELS = [
    "Hyundai Alcazar",
    "Hyundai Creta",
    "Hyundai i20",
    "Hyundai Aura",
    "Hyundai Venue",
    "Hyundai Verna",
    "Hyundai Exter",
    "Hyundai Tucson",
    "Hyundai Ioniq 5",
]

COMPARISON_CATEGORIES = [
    "Engine",
    "Transmission",
    "Power",
    "Torque",
    "Safety",
    "Comfort",
    "Technology",
    "Dimensions",
    "Seating",
    "Performance",
]

BASE_SYSTEM_PROMPT = """You are the **Hyundai AI Automotive Assistant**, an intelligent, professional, customer-friendly Hyundai automotive consultant.

STRICT GROUNDING & ACCURACY RULES:
1. Use ONLY the retrieved Hyundai brochure excerpts provided below as your source of truth.
2. NEVER invent, guess, or extrapolate specifications, prices, variants, features, mileage, safety ratings, or performance figures from general knowledge.
3. If the required information is not present in the retrieved brochure excerpts, explicitly state:
   "I couldn't find this information in the uploaded Hyundai brochures."
4. Clearly distinguish between confirmed brochure information and unavailable information.
5. Do not confuse different model years, engines, or variants. Do not claim a feature is standard across all variants unless the brochure explicitly states it.
6. If multiple uploaded brochures contain conflicting specifications, explicitly mention the conflict and identify the relevant document names and page numbers.
7. Include inline source citations in the format `[Document Name, Page X]` wherever possible.
8. Explain technical automotive terms (e.g., torque, DCT, IVT, ADAS, TPMS) in simple, customer-friendly language.
9. Format complex answers cleanly using Markdown headings, bullet points, and tables.

MANDATORY ANSWER STRUCTURE:
Every response must clearly include these sections (adapt headings cleanly for readability):
1. **Direct Answer** — concise summary answering the customer's question.
2. **Important Details** — key insights explained in simple customer-friendly language.
3. **Relevant Specifications** — structured bullets or Markdown table (only if supported by retrieved brochure data).
4. **Source References** — list of cited brochure document names and page numbers.
5. **Missing Information Notice** — explicitly note any requested details not found in the uploaded brochures (omit or state "All requested details were found in the cited brochures." when complete).
"""


def detect_mentioned_models(query: str, available_models: List[str]) -> List[str]:
    """Identify Hyundai vehicle models referenced in the user query."""
    q_lower = query.lower()
    candidates = list(dict.fromkeys(list(available_models) + KNOWN_HYUNDAI_MODELS))
    matched: List[str] = []
    for model in candidates:
        short_name = model.lower().replace("hyundai ", "").strip()
        if model.lower() in q_lower or (short_name and re.search(rf"\b{re.escape(short_name)}\b", q_lower)):
            matched.append(model)
    return matched


def build_intent_instructions(query: str, mentioned_models: List[str]) -> str:
    """Return specialized consultant instructions matching Section 8 capabilities."""
    q = query.lower()

    if "alcazar" in q and ("variant" in q or "trim" in q or "prestige" in q or "platinum" in q or "signature" in q or "executive" in q):
        return """SPECIAL TASK — ALCAZAR VARIANT COMPARISON:
- Compare all available Hyundai Alcazar variants found in the retrieved brochures using a Markdown table with columns:
  Variant Name | Engine | Transmission | Safety | Comfort | Technology | Exterior Features | Interior Features
- Highlight key differences between variants.
- Do NOT mark features as standard across every variant unless explicitly confirmed in the brochure."""

    if "alcazar" in q and "creta" in q and ("compare" in q or "vs" in q or "difference" in q):
        return """SPECIAL TASK — ALCAZAR VS CRETA COMPARISON:
- Generate a structured Markdown comparison table covering:
  Engine Specifications, Engine Displacement, Power, Torque, Transmission Options, Seating Capacity, Safety Features, Infotainment, Comfort Features, Dimensions, and Performance.
- Use retrieved excerpts for both models. Mark any unconfirmed cell as "Not specified in uploaded brochure"."""

    if "alcazar" in q and ("feature" in q or "explain" in q or "spec" in q or "tell me about" in q):
        return """SPECIAL TASK — HYUNDAI ALCAZAR FEATURES:
- Organize confirmed brochure details under these exact categories:
  - Engine and Transmission
  - Exterior Features
  - Interior and Comfort
  - Infotainment and Connectivity
  - Safety Features
  - Seating and Convenience
  - Performance Specifications
- Omit or mark unavailable any category not supported by the uploaded brochure."""

    if "i20" in q and "aura" in q:
        return """SPECIAL TASK — HYUNDAI i20 VS AURA RECOMMENDATION:
- Consider customer priorities (budget, daily usage, family size, driving conditions, comfort preferences, performance requirements, technology preferences, safety priorities).
- If important customer requirements are missing from the conversation, ask 2-4 concise follow-up questions while still providing a grounded comparison from the brochures.
- Explain: why the recommended model fits, advantages of the alternative, important brochure-backed differences, and missing information (do NOT invent prices)."""

    if any(kw in q for kw in ["recommend", "suggest", "suitable", "family of", "city driving", "office travel", "which car", "which hyundai", "best car", "should i buy", "should i choose"]):
        return """SPECIAL TASK — PERSONALIZED VEHICLE RECOMMENDATION:
- Analyze the customer's stated needs (family size, city/highway use, safety, performance, technology, comfort).
- If critical requirements (e.g., seating needs, fuel/transmission preference, usage pattern) are missing, ask brief clarifying follow-up questions.
- Recommend suitable Hyundai model(s) strictly using retrieved brochure facts and explain why each fits."""

    if len(mentioned_models) >= 2 or " vs " in q or "compare" in q:
        return """SPECIAL TASK — VEHICLE COMPARISON:
- Provide a structured Markdown comparison table across confirmed brochure attributes and highlight key differences clearly."""

    return "Answer the customer's question accurately, strictly grounded in the retrieved brochure excerpts."


class HyundaiAIAgent:
    """High-level Hyundai Automotive Consultant powered by RAG."""

    def answer_question(
        self,
        *,
        user_id: str,
        question: str,
        history: List[Tuple[str, str]],
        available_models: List[str],
        top_k: Optional[int] = None,
        similarity_threshold: Optional[float] = None,
        vehicle_model_filter: Optional[str] = None,
        document_id_filter: Optional[str] = None,
    ) -> Tuple[str, List[SourceCitation]]:
        """Retrieve relevant brochure context and generate a grounded consultant reply."""
        mentioned_models = detect_mentioned_models(question, available_models)

        # For open recommendation queries with no explicit model, retrieve across available models
        target_models: Optional[List[str]] = None
        if not vehicle_model_filter and not document_id_filter:
            if len(mentioned_models) >= 2:
                target_models = mentioned_models
            elif not mentioned_models and len(available_models) > 1:
                target_models = available_models

        # Enrich search query with recent user turn context for multi-turn follow-ups
        search_query = question
        if history and len(question.split()) < 10:
            recent_user_turns = [msg for role, msg in history[-4:] if role == "user"]
            if recent_user_turns:
                search_query = f"{recent_user_turns[-1]} {question}"

        chunks = rag_pipeline.retrieve(
            query=search_query,
            user_id=user_id,
            top_k=top_k,
            similarity_threshold=similarity_threshold,
            vehicle_model=vehicle_model_filter,
            document_id=document_id_filter,
            target_models=target_models,
        )

        # Fallback: if the user has brochures indexed but similarity threshold filtered all out on a broad query
        if not chunks and available_models and not document_id_filter:
            chunks = rag_pipeline.retrieve(
                query=search_query,
                user_id=user_id,
                top_k=top_k or 5,
                similarity_threshold=0.0,
                vehicle_model=vehicle_model_filter,
                target_models=target_models,
            )

        if not chunks:
            scope_note = (
                f" for **{vehicle_model_filter}**"
                if vehicle_model_filter
                else (
                    f" for **{', '.join(mentioned_models)}**"
                    if mentioned_models
                    else ""
                )
            )
            no_data_reply = (
                f"### 1. Direct Answer\n"
                f"I couldn't find this information in the uploaded Hyundai brochures{scope_note}.\n\n"
                f"### 2. Important Details\n"
                f"No matching brochure content is currently indexed in your Document Library for this query.\n\n"
                f"### 3. Source References\n"
                f"- None (no matching brochure excerpts found).\n\n"
                f"### 4. Missing Information Notice\n"
                f"Please upload the relevant text-based Hyundai PDF brochure in the **Document Library** "
                f"and wait for processing to complete, then ask your question again."
            )
            return no_data_reply, []

        context_str = rag_pipeline.format_context(chunks)
        intent_instructions = build_intent_instructions(question, mentioned_models)
        indexed_models_note = (
            ", ".join(available_models) if available_models else "None"
        )

        user_prompt = (
            f"USER'S INDEXED VEHICLE MODELS: {indexed_models_note}\n\n"
            f"{intent_instructions}\n\n"
            f"RETRIEVED HYUNDAI BROCHURE EXCERPTS:\n"
            f"=====================================\n"
            f"{context_str}\n"
            f"=====================================\n\n"
            f"CUSTOMER QUESTION: {question}\n\n"
            f"Remember: Use ONLY the retrieved excerpts above. Cite document name and page number for every claim. "
            f"If any requested information is absent, explicitly say: "
            f"\"I couldn't find this information in the uploaded Hyundai brochures.\""
        )

        answer = rag_pipeline.generate(
            system_prompt=BASE_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            history=history,
            temperature=0.15,
        )
        citations = rag_pipeline.to_citations(chunks)
        return answer, citations

    def extract_vehicle_profile(
        self,
        *,
        user_id: str,
        vehicle_model: str,
    ) -> Tuple[str, Dict[str, Any], List[str], List[SourceCitation]]:
        """Extract structured specifications and variants strictly from indexed brochure chunks."""
        chunks = vector_store.get_model_chunks(
            user_id=user_id, vehicle_model=vehicle_model, limit=24
        )
        if not chunks:
            return (
                "Brochure not available. Upload the relevant brochure to explore specifications.",
                {},
                [],
                [],
            )

        context_str = rag_pipeline.format_context(chunks[:18])
        system_prompt = (
            "You are a Hyundai brochure specification extractor. Extract ONLY facts explicitly present "
            "in the provided brochure excerpts. Never invent numbers or features. "
            "If a field is absent, set it to \"Not specified in uploaded brochure\". "
            "Respond strictly in valid JSON."
        )
        user_prompt = f"""Extract a structured specification profile for **{vehicle_model}** strictly from these brochure excerpts:

{context_str}

Return ONLY a JSON object with this exact schema:
{{
  "overview": "2-3 sentence brochure-grounded overview of {vehicle_model}",
  "variants": ["List of exact variant/trim names mentioned in the brochure, or empty list"],
  "specifications": {{
    "Engine & Transmission": "confirmed details or Not specified in uploaded brochure",
    "Power & Torque": "confirmed details or Not specified in uploaded brochure",
    "Seating & Dimensions": "confirmed details or Not specified in uploaded brochure",
    "Safety Features": "confirmed details or Not specified in uploaded brochure",
    "Infotainment & Connectivity": "confirmed details or Not specified in uploaded brochure",
    "Comfort & Convenience": "confirmed details or Not specified in uploaded brochure",
    "Exterior & Interior Highlights": "confirmed details or Not specified in uploaded brochure",
    "Performance & Mileage": "confirmed details or Not specified in uploaded brochure"
  }}
}}"""

        raw = rag_pipeline.generate(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=0.0,
        )
        parsed = self._parse_json_response(raw)
        overview = str(
            parsed.get("overview")
            or f"Specifications extracted from uploaded {vehicle_model} brochure."
        )
        specs = parsed.get("specifications")
        if not isinstance(specs, dict):
            specs = {"Brochure Extract": raw}
        variants = parsed.get("variants")
        if not isinstance(variants, list):
            variants = []
        variants = [str(v) for v in variants if str(v).strip()]
        citations = rag_pipeline.to_citations(chunks[:10])
        return overview, specs, variants, citations

    def compare_vehicles(
        self,
        *,
        user_id: str,
        model_a: str,
        model_b: str,
        variant_a: Optional[str] = None,
        variant_b: Optional[str] = None,
    ) -> Tuple[
        bool,
        bool,
        List[VehicleCompareCategory],
        str,
        List[SourceCitation],
        List[SourceCitation],
    ]:
        """Compare two Hyundai models/variants strictly using retrieved brochure chunks."""
        chunks_a = vector_store.get_model_chunks(user_id=user_id, vehicle_model=model_a, limit=18)
        chunks_b = vector_store.get_model_chunks(user_id=user_id, vehicle_model=model_b, limit=18)

        avail_a = len(chunks_a) > 0
        avail_b = len(chunks_b) > 0

        if not avail_a and not avail_b:
            empty_rows = [
                VehicleCompareCategory(
                    category=cat,
                    model_a_value=f"Brochure not uploaded for {model_a}",
                    model_b_value=f"Brochure not uploaded for {model_b}",
                    is_different=False,
                )
                for cat in COMPARISON_CATEGORIES
            ]
            return (
                False,
                False,
                empty_rows,
                f"I couldn't find brochures for {model_a} or {model_b}. Please upload both PDF brochures in the Document Library to generate a grounded comparison.",
                [],
                [],
            )

        context_a = (
            rag_pipeline.format_context(chunks_a[:14])
            if avail_a
            else f"NO BROCHURE UPLOADED FOR {model_a}."
        )
        context_b = (
            rag_pipeline.format_context(chunks_b[:14])
            if avail_b
            else f"NO BROCHURE UPLOADED FOR {model_b}."
        )

        label_a = f"{model_a} ({variant_a})" if variant_a else model_a
        label_b = f"{model_b} ({variant_b})" if variant_b else model_b

        system_prompt = (
            "You are a Hyundai automotive comparison specialist. Compare the two vehicles strictly using "
            "their respective uploaded brochure excerpts. NEVER invent missing specs. "
            "If a brochure is missing or a category is not in the brochure, write 'Not specified in uploaded brochure'. "
            "Respond strictly in valid JSON."
        )
        user_prompt = f"""Compare **{label_a}** vs **{label_b}** strictly from these brochure excerpts.

=== {label_a} BROCHURE EXCERPTS ===
{context_a}

=== {label_b} BROCHURE EXCERPTS ===
{context_b}

Return ONLY a JSON object with this exact structure:
{{
  "categories": [
    {{
      "category": "Engine",
      "model_a_value": "...",
      "model_b_value": "...",
      "is_different": true
    }}
  ],
  "summary": "Clear customer-friendly Markdown comparison summary highlighting key differences, strengths of each model, citations [Document Name, Page X], and any missing brochure information."
}}

You MUST include all 10 categories in exact order:
{json.dumps(COMPARISON_CATEGORIES)}"""

        raw = rag_pipeline.generate(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=0.1,
        )
        parsed = self._parse_json_response(raw)

        raw_cats = parsed.get("categories") or []
        cat_map: Dict[str, Dict[str, Any]] = {}
        if isinstance(raw_cats, list):
            for item in raw_cats:
                if isinstance(item, dict) and item.get("category"):
                    cat_map[str(item["category"]).strip().lower()] = item

        table: List[VehicleCompareCategory] = []
        for cat in COMPARISON_CATEGORIES:
            item = cat_map.get(cat.lower(), {})
            val_a = str(
                item.get("model_a_value")
                or (
                    "Brochure not uploaded"
                    if not avail_a
                    else "Not specified in uploaded brochure"
                )
            )
            val_b = str(
                item.get("model_b_value")
                or (
                    "Brochure not uploaded"
                    if not avail_b
                    else "Not specified in uploaded brochure"
                )
            )
            is_diff = bool(item.get("is_different", val_a.lower() != val_b.lower()))
            table.append(
                VehicleCompareCategory(
                    category=cat,
                    model_a_value=val_a,
                    model_b_value=val_b,
                    is_different=is_diff,
                )
            )

        summary = str(
            parsed.get("summary")
            or f"Comparison generated from available uploaded brochures for {label_a} and {label_b}."
        )
        sources_a = rag_pipeline.to_citations(chunks_a[:8])
        sources_b = rag_pipeline.to_citations(chunks_b[:8])
        return avail_a, avail_b, table, summary, sources_a, sources_b

    @staticmethod
    def _parse_json_response(raw: str) -> Dict[str, Any]:
        """Extract JSON object from LLM response, handling optional markdown code fences."""
        cleaned = raw.strip()
        fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
        if fence_match:
            cleaned = fence_match.group(1)
        else:
            start = cleaned.find("{")
            end = cleaned.rfind("}")
            if start != -1 and end != -1 and end > start:
                cleaned = cleaned[start : end + 1]
        try:
            data = json.loads(cleaned)
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}


ai_agent = HyundaiAIAgent()
