"""Comprehensive end-to-end backend tests covering Auth, PDF/RAG, ChromaDB, Chat, and Vehicles."""

import io
import math
from pathlib import Path
from typing import List

import pytest
from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.session import Base, get_db, reset_engine
from app.main import app
from app.services import embedding_service as emb_module
from app.services import rag_pipeline as rag_module
from app.services.vector_store import vector_store


def _make_pdf_bytes(pages: List[str]) -> bytes:
    """Create a real multi-page text PDF in memory using ReportLab."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    for page_text in pages:
        y = 740
        for line in page_text.splitlines():
            c.drawString(50, y, line)
            y -= 16
        c.showPage()
    c.save()
    return buf.getvalue()


def _make_blank_pdf_bytes() -> bytes:
    """Create a valid PDF containing no extractable text (simulating a scanned PDF)."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.rect(100, 500, 200, 100, stroke=1, fill=0)
    c.showPage()
    c.save()
    return buf.getvalue()


def _deterministic_embed(text: str) -> List[float]:
    """Produce a deterministic semantic-hashed 16-d normalized vector for offline Chroma tests."""
    keywords = [
        "alcazar",
        "creta",
        "i20",
        "aura",
        "engine",
        "turbo",
        "diesel",
        "transmission",
        "dct",
        "safety",
        "airbags",
        "adas",
        "seating",
        "7-seater",
        "infotainment",
        "dimensions",
    ]
    lower = text.lower()
    vec = [1.0 if kw in lower else 0.05 for kw in keywords]
    norm = math.sqrt(sum(v * v for v in vec))
    return [v / norm for v in vec]


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Set up isolated SQLite test DB, temp upload dir, temp ChromaDB, and deterministic AI mocks."""
    test_db_path = tmp_path / "test_hyundai.db"
    upload_dir = tmp_path / "uploads"
    chroma_dir = tmp_path / "chroma_db"
    upload_dir.mkdir(parents=True, exist_ok=True)
    chroma_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{test_db_path}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("CHROMA_PERSIST_DIRECTORY", str(chroma_dir))
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret-key-at-least-32-characters-long")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    get_settings.cache_clear()
    reset_engine()
    vector_store.reset_client()

    engine = create_engine(
        f"sqlite:///{test_db_path}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # Mock Gemini Embeddings & Gemini LLM while keeping real PyPDF, LangChain splitter, and ChromaDB
    monkeypatch.setattr(
        emb_module.embedding_service,
        "embed_documents",
        lambda texts, batch_size=32: [_deterministic_embed(t) for t in texts],
    )
    monkeypatch.setattr(
        emb_module.embedding_service,
        "embed_query",
        lambda query: _deterministic_embed(query),
    )

    def fake_generate(*, system_prompt: str, user_prompt: str, history=None, temperature=0.2) -> str:
        # Return JSON when vehicle profile or comparison JSON schema is requested
        if '"specifications"' in user_prompt and '"variants"' in user_prompt:
            return (
                '{"overview": "Extracted from uploaded Hyundai brochure.", '
                '"variants": ["Executive", "Prestige", "Platinum", "Signature"], '
                '"specifications": {"Engine & Transmission": "1.5L Turbo GDi Petrol & 1.5L U2 CRDi Diesel", '
                '"Power & Torque": "160 PS / 253 Nm (Turbo Petrol)", '
                '"Seating & Dimensions": "6-Seater and 7-Seater layouts", '
                '"Safety Features": "6 Airbags, ADAS Level 2, ESC", '
                '"Infotainment & Connectivity": "10.25-inch dual screen with Bluelink", '
                '"Comfort & Convenience": "Dual-zone climate control, ventilated seats", '
                '"Exterior & Interior Highlights": "LED headlamps, panoramic sunroof", '
                '"Performance & Mileage": "Not specified in uploaded brochure"}}'
            )
        if '"categories"' in user_prompt and '"comparison_table"' not in user_prompt:
            return (
                '{"categories": ['
                '{"category": "Engine", "model_a_value": "1.5L Turbo GDi / 1.5L Diesel", "model_b_value": "1.5L MPi / 1.5L Turbo / 1.5L Diesel", "is_different": true},'
                '{"category": "Transmission", "model_a_value": "6MT, 7DCT, 6AT", "model_b_value": "6MT, IVT, 7DCT, 6AT", "is_different": true},'
                '{"category": "Power", "model_a_value": "160 PS (Turbo Petrol)", "model_b_value": "115 PS (MPi) / 160 PS (Turbo)", "is_different": true},'
                '{"category": "Torque", "model_a_value": "253 Nm", "model_b_value": "143.8 Nm - 253 Nm", "is_different": true},'
                '{"category": "Safety", "model_a_value": "6 Airbags, ADAS", "model_b_value": "6 Airbags, ADAS", "is_different": false},'
                '{"category": "Comfort", "model_a_value": "Ventilated 1st & 2nd row", "model_b_value": "Ventilated front seats", "is_different": true},'
                '{"category": "Technology", "model_a_value": "10.25-inch Dual Screen", "model_b_value": "10.25-inch Dual Screen", "is_different": false},'
                '{"category": "Dimensions", "model_a_value": "4560 mm length", "model_b_value": "4330 mm length", "is_different": true},'
                '{"category": "Seating", "model_a_value": "6 or 7 seats", "model_b_value": "5 seats", "is_different": true},'
                '{"category": "Performance", "model_a_value": "Drive & Traction Modes", "model_b_value": "Drive Modes", "is_different": true}'
                '], "summary": "Grounded comparison from uploaded brochures."}'
            )
        return (
            "### 1. Direct Answer\n"
            "Based on the uploaded Hyundai brochure, the vehicle offers a 1.5L Turbo GDi engine (160 PS / 253 Nm), "
            "6 Airbags, and a 10.25-inch infotainment display [alcazar_brochure.pdf, Page 1].\n\n"
            "### 2. Important Details\n"
            "- Confirmed brochure details retrieved from ChromaDB.\n\n"
            "### 3. Source References\n"
            "- alcazar_brochure.pdf, Page 1\n\n"
            "### 4. Missing Information Notice\n"
            "Pricing is not specified in the uploaded brochure."
        )

    monkeypatch.setattr(rag_module.rag_pipeline, "generate", fake_generate)

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    vector_store.reset_client()
    reset_engine()
    get_settings.cache_clear()


def _register_and_login(client: TestClient, email: str, name: str = "Test User") -> dict:
    reg = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_auth_and_protected_routes(client: TestClient):
    # Unauthenticated requests blocked
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/dashboard/stats").status_code == 401

    headers = _register_and_login(client, "driver@example.com", "Aarav Sharma")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "driver@example.com"

    # Invalid password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "driver@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Valid login succeeds
    good_login = client.post(
        "/api/auth/login",
        json={"email": "driver@example.com", "password": "StrongPassword123!"},
    )
    assert good_login.status_code == 200
    assert "access_token" in good_login.json()


def test_pdf_upload_validation_scanned_duplicate_rag_and_isolation(client: TestClient):
    headers_a = _register_and_login(client, "usera@example.com", "User A")
    headers_b = _register_and_login(client, "userb@example.com", "User B")

    # 1. Reject non-PDF upload
    bad_ext = client.post(
        "/api/documents/upload",
        headers=headers_a,
        data={"vehicle_model": "Hyundai Alcazar"},
        files={"file": ("notes.txt", b"not a pdf", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # 2. Gracefully mark scanned/empty PDF as Failed with clear error_message
    scanned_pdf = _make_blank_pdf_bytes()
    scanned_res = client.post(
        "/api/documents/upload",
        headers=headers_a,
        data={"vehicle_model": "Hyundai Alcazar"},
        files={"file": ("scanned_brochure.pdf", scanned_pdf, "application/pdf")},
    )
    assert scanned_res.status_code == 201
    scanned_doc = client.get(f"/api/documents/{scanned_res.json()['id']}", headers=headers_a).json()
    assert scanned_doc["processing_status"] == "Failed"
    assert "scanned" in scanned_doc["error_message"].lower()

    # 3. Upload valid Hyundai Alcazar & Hyundai Creta brochures
    alcazar_pdf = _make_pdf_bytes([
        "Hyundai Alcazar Brochure\n1.5L Turbo GDi Petrol Engine 160 PS and 253 Nm torque\n7DCT and 6MT transmission",
        "Hyundai Alcazar Variants: Executive, Prestige, Platinum, Signature\n6-seater and 7-seater SUV with 6 Airbags and ADAS",
    ])
    creta_pdf = _make_pdf_bytes([
        "Hyundai Creta Brochure\n1.5L MPi Petrol Engine 115 PS and 143.8 Nm torque\n5-seater SUV with 10.25-inch infotainment",
    ])

    up_alcazar = client.post(
        "/api/documents/upload",
        headers=headers_a,
        data={"vehicle_model": "Hyundai Alcazar"},
        files={"file": ("alcazar_brochure.pdf", alcazar_pdf, "application/pdf")},
    )
    assert up_alcazar.status_code == 201, up_alcazar.text
    alcazar_id = up_alcazar.json()["id"]

    # Duplicate upload rejected with 409 Conflict
    dup = client.post(
        "/api/documents/upload",
        headers=headers_a,
        data={"vehicle_model": "Hyundai Alcazar"},
        files={"file": ("alcazar_brochure.pdf", alcazar_pdf, "application/pdf")},
    )
    assert dup.status_code == 409

    up_creta = client.post(
        "/api/documents/upload",
        headers=headers_a,
        data={"vehicle_model": "Hyundai Creta"},
        files={"file": ("creta_brochure.pdf", creta_pdf, "application/pdf")},
    )
    assert up_creta.status_code == 201
    creta_id = up_creta.json()["id"]

    alcazar_meta = client.get(f"/api/documents/{alcazar_id}", headers=headers_a).json()
    assert alcazar_meta["processing_status"] == "Completed"
    assert alcazar_meta["page_count"] == 2
    assert alcazar_meta["chunk_count"] >= 2

    # 4. Authorization isolation: User B cannot view or delete User A's document
    assert client.get(f"/api/documents/{alcazar_id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/documents/{alcazar_id}", headers=headers_b).status_code == 404
    assert client.get("/api/documents", headers=headers_b).json()["total"] == 0

    # 5. RAG Chat with citations and session persistence
    chat_res = client.post(
        "/api/chat",
        headers=headers_a,
        json={"message": "What are the features and engine specs of Hyundai Alcazar?"},
    )
    assert chat_res.status_code == 200, chat_res.text
    chat_data = chat_res.json()
    session_id = chat_data["session_id"]
    assert len(chat_data["sources"]) >= 1
    assert chat_data["sources"][0]["document_name"] in {"alcazar_brochure.pdf", "creta_brochure.pdf"}
    assert chat_data["sources"][0]["page_number"] >= 1

    # Multi-turn follow-up in same session
    follow_up = client.post(
        "/api/chat",
        headers=headers_a,
        json={"session_id": session_id, "message": "Does it have 7 seats?"},
    )
    assert follow_up.status_code == 200

    # Rename, inspect, and clear/delete session; verify User B is blocked
    assert client.get(f"/api/chat/sessions/{session_id}", headers=headers_b).status_code == 404
    rename_res = client.patch(
        f"/api/chat/sessions/{session_id}",
        headers=headers_a,
        json={"title": "Alcazar Research"},
    )
    assert rename_res.status_code == 200
    assert rename_res.json()["title"] == "Alcazar Research"

    # 6. Vehicle Explorer & Comparison
    vehicles_res = client.get("/api/vehicles", headers=headers_a)
    assert vehicles_res.status_code == 200
    by_model = {v["model"]: v for v in vehicles_res.json()}
    assert by_model["Hyundai Alcazar"]["brochure_available"] is True
    assert by_model["Hyundai i20"]["brochure_available"] is False
    assert "Brochure not available" in by_model["Hyundai i20"]["message"]

    detail_res = client.get("/api/vehicles/Hyundai%20Alcazar", headers=headers_a)
    assert detail_res.status_code == 200
    assert detail_res.json()["brochure_available"] is True
    assert len(detail_res.json()["variants"]) >= 1

    compare_res = client.post(
        "/api/vehicles/compare",
        headers=headers_a,
        json={"model_a": "Hyundai Alcazar", "model_b": "Hyundai Creta"},
    )
    assert compare_res.status_code == 200
    comp_data = compare_res.json()
    assert comp_data["model_a_available"] is True
    assert comp_data["model_b_available"] is True
    assert len(comp_data["comparison_table"]) == 10

    # 7. Dashboard stats
    stats = client.get("/api/dashboard/stats", headers=headers_a).json()
    assert stats["total_brochures"] == 3
    assert stats["completed_documents"] == 2
    assert stats["failed_documents"] == 1
    assert stats["total_chat_sessions"] == 1

    # 8. Delete document removes DB entry AND ChromaDB vectors
    del_res = client.delete(f"/api/documents/{alcazar_id}", headers=headers_a)
    assert del_res.status_code == 200
    assert client.get(f"/api/documents/{alcazar_id}", headers=headers_a).status_code == 404
    assert len(vector_store.get_model_chunks(user_id=alcazar_meta["user_id"], vehicle_model="Hyundai Alcazar")) == 0

    # Clean up remaining doc and chat session
    clear_res = client.delete(f"/api/chat/sessions/{session_id}/messages", headers=headers_a)
    assert clear_res.status_code == 200
    assert client.get(f"/api/chat/sessions/{session_id}", headers=headers_a).json()["messages"] == []

    assert client.delete(f"/api/documents/{creta_id}", headers=headers_a).status_code == 200
    assert client.delete(f"/api/chat/sessions/{session_id}", headers=headers_a).status_code == 200


def test_no_brochure_uploaded_returns_grounded_unavailable_message(client: TestClient):
    headers = _register_and_login(client, "empty@example.com", "Empty User")
    chat_res = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "What is the price of Hyundai Alcazar?"},
    )
    assert chat_res.status_code == 200
    data = chat_res.json()
    assert "I couldn't find this information in the uploaded Hyundai brochures" in data["assistant_message"]["message"]
    assert data["sources"] == []


def test_intent_detection_filters_and_missing_api_key_handling(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    from app.services.ai_agent import detect_mentioned_models, build_intent_instructions

    mentioned = detect_mentioned_models(
        "Compare Hyundai Alcazar and Hyundai Creta",
        ["Hyundai Alcazar", "Hyundai Creta"],
    )
    assert "Hyundai Alcazar" in mentioned
    assert "Hyundai Creta" in mentioned
    assert "ALCAZAR VS CRETA COMPARISON" in build_intent_instructions(
        "Compare Hyundai Alcazar and Hyundai Creta", mentioned
    )
    assert "i20 VS AURA RECOMMENDATION" in build_intent_instructions(
        "Should I choose Hyundai i20 or Hyundai Aura?", ["Hyundai i20", "Hyundai Aura"]
    )
    assert "PERSONALIZED VEHICLE RECOMMENDATION" in build_intent_instructions(
        "I need a car for a family of six", []
    )

    # Upload with model filter + test document filter retrieval
    headers = _register_and_login(client, "filters@example.com", "Filter User")
    i20_pdf = _make_pdf_bytes([
        "Hyundai i20 Brochure\n1.2L Kappa Petrol Engine 83 PS\nIVT and 5MT transmission\n5-seater premium hatchback",
    ])
    aura_pdf = _make_pdf_bytes([
        "Hyundai Aura Brochure\n1.2L Bi-Fuel CNG and Petrol Engine\nCompact sedan for daily city office travel",
    ])
    up_i20 = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"vehicle_model": "Hyundai i20"},
        files={"file": ("i20_brochure.pdf", i20_pdf, "application/pdf")},
    )
    assert up_i20.status_code == 201
    i20_id = up_i20.json()["id"]

    up_aura = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"vehicle_model": "Hyundai Aura"},
        files={"file": ("aura_brochure.pdf", aura_pdf, "application/pdf")},
    )
    assert up_aura.status_code == 201

    # Query filtered strictly to document_id of i20
    chat_filtered = client.post(
        "/api/chat",
        headers=headers,
        json={
            "message": "Tell me about the engine and seating",
            "document_id": i20_id,
            "top_k": 3,
            "similarity_threshold": 0.1,
        },
    )
    assert chat_filtered.status_code == 200
    sources = chat_filtered.json()["sources"]
    assert len(sources) >= 1
    assert all(s["document_id"] == i20_id for s in sources)

    # Verify missing GEMINI_API_KEY fails explicitly without fake generation
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    get_settings.cache_clear()
    # Restore real embed_query to verify config check triggers cleanly
    monkeypatch.setattr(
        emb_module.embedding_service,
        "embed_query",
        emb_module.GeminiEmbeddingService.embed_query.__get__(emb_module.embedding_service),
    )
    no_key_res = client.post(
        "/api/chat",
        headers=headers,
        json={"message": "What engine does i20 have?"},
    )
    assert no_key_res.status_code == 503
    assert "GEMINI_API_KEY" in no_key_res.json()["detail"]


