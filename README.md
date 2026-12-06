<<<<<<< HEAD
# Hyundai AI Automotive Assistant (RAG-Powered)

A full-stack, production-quality **AI-Powered Hyundai Automotive Assistant** built with **React + TypeScript + Tailwind CSS**, **FastAPI**, **PostgreSQL**, **ChromaDB**, **LangChain**, and **Google Gemini API**.

The application functions as an intelligent automotive consultant that grounds every specification, feature list, variant comparison, and customer recommendation strictly in uploaded Hyundai PDF brochures using Retrieval-Augmented Generation (RAG).

---

## Key Features

- **Secure Authentication**: Email/password registration and login with **Argon2** password hashing and **JWT** Bearer tokens, protected frontend routes, and user-isolated backend APIs.
- **PDF Brochure Processing Pipeline**:
  - Validates PDF extension, magic header (`%PDF-`), size limits, and SHA-256 duplicate prevention.
  - Extracts page-numbered text with **PyPDF**, cleans and normalizes content, and gracefully flags scanned/image-only PDFs.
  - Splits content with **LangChain `RecursiveCharacterTextSplitter`** while preserving `document_id`, `user_id`, `document_name`, `vehicle_model`, `page_number`, `chunk_id`, and `source_text`.
  - Generates embeddings via **Google Gemini Embedding API** and stores vectors in persistent **ChromaDB**.
- **Genuine RAG Conversational Consultant**:
  - Embeds queries with Gemini (`retrieval_query`), performs user-scoped cosine similarity search in ChromaDB (configurable `top_k` and `similarity_threshold`, plus model/document filters and balanced multi-model retrieval).
  - Retains multi-turn conversation history in PostgreSQL (`chat_sessions` & `chat_messages`).
  - Returns structured consultant answers (Direct Answer, Important Details, Relevant Specifications, Source References, Missing Information Notice) with expandable page-level citations.
  - Refuses to fabricate missing specs/prices and explicitly discloses missing brochure coverage.
- **Vehicle Explorer & Interactive Comparison**:
  - Dynamically extracts vehicle overviews, variants, and specifications from indexed brochures (never hardcoded).
  - Compares two Hyundai models or variants across 10 standardized categories with difference highlighting and AI summary.
- **Chat History, Dashboard & RAG Settings**:
  - Live dashboard metrics, recent brochures/chats, session rename/clear/delete, and runtime tuning of Top-K & similarity threshold.

---

## RAG Architecture

```text
[PDF Brochure Upload]
        │
        ▼
[PyPDF Page Extraction & Text Cleaning] ──(Scanned/Empty?)──▶ [Status: Failed + Clear Error]
        │
        ▼
[LangChain RecursiveCharacterTextSplitter (chunk_size=1000, overlap=200)]
        │
        ▼
[Google Gemini Embedding API (retrieval_document)] ──▶ [ChromaDB Persistent Vector Store]
                                                                    │
[User Question] ──▶ [Gemini Query Embedding] ───────────────────────▼
                                                        [User-Scoped Top-K Retrieval]
                                                                    │
[PostgreSQL Chat History] ──────────────────────────────────────────▼
                                                    [Hyundai Consultant Prompt + Gemini LLM]
                                                                    │
                                                                    ▼
                                               [Grounded Answer + Page Citations]
```

---

## Project Structure

```text
hyundai-ai-assistant/
├── backend/
│   ├── alembic/                  # PostgreSQL database migrations
│   ├── app/
│   │   ├── api/                  # Auth, Documents, Chat, Vehicles, Dashboard routers
│   │   ├── core/                 # Settings & Argon2/JWT security
│   │   ├── database/             # SQLAlchemy engine & session management
│   │   ├── models/               # Users, Documents, ChatSessions, ChatMessages ORM models
│   │   ├── schemas/              # Pydantic v2 request/response schemas
│   │   ├── services/
│   │   │   ├── pdf_processor.py
│   │   │   ├── embedding_service.py
│   │   │   ├── vector_store.py
│   │   │   ├── rag_pipeline.py
│   │   │   └── ai_agent.py
│   │   └── main.py
│   ├── tests/                    # End-to-end pytest suite
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/           # UI primitives, Markdown renderer, Source citations
│   │   ├── context/              # Auth, Settings, Toast providers
│   │   ├── layouts/              # Responsive Sidebar & Topbar DashboardLayout
│   │   ├── pages/                # Login, Dashboard, Chat, Explorer, Compare, Docs, History, Settings
│   │   ├── services/             # Typed Axios API client
│   │   ├── types/                # TypeScript domain types
│   │   └── App.tsx
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   └── package.json
├── docker-compose.yml
└── README.md
```

---

## Local Setup Instructions

### Prerequisites
- **Python 3.11+** (verified on Python 3.13)
- **Node.js 20+** and **npm**
- **PostgreSQL 15+** (local, Docker, Neon, or Supabase)
- **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/)

### 1. Configure Backend Environment

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and provide your real credentials:

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (`postgresql+psycopg://...`) | `postgresql+psycopg://postgres:postgres@localhost:5432/hyundai_ai_db` |
| `JWT_SECRET_KEY` | Strong random secret for signing JWT tokens (32+ chars) | `generate-a-long-random-secret` |
| `GEMINI_API_KEY` | Google Gemini API key for chat & embeddings | `AIza...` |
| `GEMINI_CHAT_MODEL` | Gemini chat model name | `gemini-3.5-flash-lite` |
| `GEMINI_EMBEDDING_MODEL` | Gemini embedding model name | `models/gemini-embedding-001` |
| `CHROMA_PERSIST_DIRECTORY` | Persistent directory for ChromaDB vectors | `./data/chroma_db` |
| `UPLOAD_DIR` | Directory for uploaded PDF brochures | `./data/uploads` |
| `DEFAULT_TOP_K` | Default number of retrieved chunks | `5` |
| `DEFAULT_SIMILARITY_THRESHOLD` | Minimum cosine similarity (0.0 - 1.0) | `0.25` |
| `CORS_ORIGINS` | Allowed frontend origins (comma-separated) | `http://localhost:5173` |

### 2. Install & Run Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

FastAPI interactive Swagger docs will be available at `http://localhost:8000/docs`.

### 3. Install & Run Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### 4. Run with Docker Compose (Optional)

```bash
GEMINI_API_KEY=your-key-here JWT_SECRET_KEY=your-32-char-secret docker compose up --build
```

---

## Running Tests

```bash
cd backend
.venv\Scripts\pytest -v
```

The test suite exercises registration, login, JWT route protection, PDF validation, scanned-PDF failure handling, duplicate detection, PyPDF extraction, LangChain chunking, ChromaDB indexing & retrieval, source citations, vehicle explorer & comparison, chat history CRUD, document vector cleanup on deletion, and cross-user isolation.

---

## REST API Reference

### Authentication
- `POST /api/auth/register` — Create user account and return JWT
- `POST /api/auth/login` — Authenticate user and return JWT
- `GET /api/auth/me` — Fetch current authenticated user

### Documents
- `POST /api/documents/upload` — Upload PDF brochure (`file`, `vehicle_model`)
- `GET /api/documents` — List brochures (`?search=&vehicle_model=`)
- `GET /api/documents/{document_id}` — Get brochure metadata & processing status
- `POST /api/documents/{document_id}/reprocess` — Retry indexing a brochure
- `DELETE /api/documents/{document_id}` — Delete brochure file, metadata, and ChromaDB vectors

### AI Chat & History
- `POST /api/chat` — Send question through RAG pipeline and persist messages
- `GET /api/chat/sessions` — List user chat sessions
- `GET /api/chat/sessions/{session_id}` — Fetch full message history
- `PATCH /api/chat/sessions/{session_id}` — Rename a chat session
- `DELETE /api/chat/sessions/{session_id}/messages` — Clear session messages
- `DELETE /api/chat/sessions/{session_id}` — Delete a chat session

### Vehicles & Dashboard
- `GET /api/vehicles` — List Hyundai models and brochure availability
- `GET /api/vehicles/{model}` — Dynamically extract brochure-grounded specs & variants
- `POST /api/vehicles/compare` — Compare two models/variants across 10 categories
- `GET /api/dashboard/stats` — Dashboard KPIs and recent activity
- `GET /api/health` — Service & Gemini configuration status

---

## Deployment Guide

### Database (Neon or Supabase PostgreSQL)
1. Create a PostgreSQL database on **Neon** or **Supabase**.
2. Copy the connection string and format it with `postgresql+psycopg://...` (include `?sslmode=require`).

### Backend (Render)
1. Create a new **Web Service** pointing to the `backend/` root directory (or using `backend/Dockerfile`).
2. Start command: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Attach a **Persistent Disk** mounted at `/app/data` and set `CHROMA_PERSIST_DIRECTORY=/app/data/chroma_db` and `UPLOAD_DIR=/app/data/uploads`.
4. Add environment variables: `DATABASE_URL`, `JWT_SECRET_KEY`, `GEMINI_API_KEY`, and `CORS_ORIGINS` (set to your Vercel URL).

### Frontend (Vercel)
1. Import the repository in **Vercel** and set the **Root Directory** to `frontend`.
2. Set environment variable `VITE_API_BASE_URL=https://<your-render-backend>/api`.
3. `frontend/vercel.json` handles SPA client-side routing automatically.

---

## Sample Demonstration Questions

1. *What are the features of Hyundai Alcazar?*
2. *Compare Hyundai Alcazar and Hyundai Creta.*
3. *Compare all Hyundai Alcazar variants.*
4. *Which is better: Hyundai i20 or Hyundai Aura?*
5. *Which Hyundai car is suitable for a family of five?*
6. *Explain the engine specifications of Hyundai Alcazar.*
=======
# Hyundai-AI-Assistant
An AI-powered Hyundai Automotive Assistant that uses RAG to answer vehicle-related questions, compare models and variants, and recommend suitable cars using uploaded Hyundai brochures.
>>>>>>> 7210744cf8b5a80ef4a254d09874382566d7b2e1
