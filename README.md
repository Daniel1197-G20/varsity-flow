# Varsity AI — Web MVP & Python AI Engine

AI study companion for university students: upload notes, get summaries, flashcards, quizzes, a study planner, and an AI tutor.

```
varsity-ai/
├── frontend/    ← React + Vite web app
├── backend/     ← Node.js API Gateway (Express)
└── ai_service/  ← Python AI Engine (FastAPI + Pydantic + json_repair + pypdf)
```

---

## 🔒 Resolved Vulnerabilities, Loopholes & Flaws

1. **Temporary Upload File Leaks (Resource Exhaustion DoS)**
   - *Fixed*: Multer uploaded files were previously unlinked inside the `try` block only. Any parsing exception left temporary files in `uploads/`. Now handled in a `try...finally` block to guarantee cleanup.
2. **Multer Unrestricted Upload Limits**
   - *Fixed*: Added 15MB file size limits and directory validation to prevent memory exhaustion attacks.
3. **Invalid AI Model Identifier**
   - *Fixed*: Upgraded static `"claude-sonnet-4-6"` string to `ANTHROPIC_MODEL` environment variable (default: `claude-3-5-sonnet-20241022`).
4. **Fragile JSON Extraction & AI Output Crashes**
   - *Fixed*: Integrated Python `json_repair` and regex-fallback JSON cleaning to ensure AI response fences and markdown formatting never trigger `500 Internal Server Errors`.
5. **Null / Undefined Crash Vulnerabilities**
   - *Fixed*: Defensive input validation across all endpoints (`req.body.text`, `req.body.question`, `req.body.context`) prevents `TypeError: Cannot read properties of undefined`.
6. **Missing Image OCR & Advanced Document Processing**
   - *Fixed*: Created a dedicated **Python AI Microservice** using FastAPI for high-performance PDF/DOCX/Image text extraction and schema-validated AI outputs.

---

## 🚀 Getting Started

### 1. Python AI Service Setup

```bash
cd ai_service
# Activate virtual environment and run FastAPI service
./venv/bin/python main.py
```
*The Python AI engine will run at `http://localhost:8000`.*

### 2. Node Backend Setup

```bash
cd backend
npm install
npm start
```
*The Node API backend will run at `http://localhost:3000` and automatically forward requests to the Python AI engine.*

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```
*Open `http://localhost:5173` in your browser.*

---

## 🛠️ Technology Stack
- **Frontend**: React, Vite, Axios, Modern UI Design
- **Backend API**: Node.js, Express, Multer
- **AI Microservice**: Python 3.13, FastAPI, Pydantic, `json_repair`, `pypdf`, `python-docx`, `Pillow`
- **AI Provider**: Anthropic SDK (Claude 3.5 Sonnet)
