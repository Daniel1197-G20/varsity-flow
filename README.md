# Varsity AI — Voice-First AI Study Companion & Knowledge Engine

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https.mit.org)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-green.svg)](https://nodejs.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688.svg)](https://fastapi.tiangolo.com)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED.svg)](https://www.docker.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2Bpgvector-blue.svg)](https://www.postgresql.org)

**Varsity AI** is an enterprise-grade, voice-first AI study companion for students and professionals. It provides real-time document Q&A, voice-to-notes transcription via OpenAI Whisper, text-to-speech audio streaming via ElevenLabs, automated flashcards/quizzes, and a PostgreSQL-backed study tracker with freemium rate-limiting controls.

---

## 🏗️ Architecture & Data Flow

```
 ┌───────────────────────────────────────────────────────────┐
 │                   React + Vite Frontend                   │
 │       (VoiceRecorder, AudioPlayer, Modern UI Theme)       │
 └─────────────────────────────┬─────────────────────────────┘
                               │ HTTP / REST / Audio Blobs
                               v
 ┌───────────────────────────────────────────────────────────┐
 │            Node.js + Express API Gateway (Port 3000)      │
 │    (Helmet Security, Rate Limiter, DB Usage Tracker)      │
 └───────┬─────────────────────┬─────────────────────┬───────┘
         │                     │                     │
         v                     v                     v
 ┌───────────────┐     ┌───────────────┐     ┌───────────────┐
 │  OpenAI       │     │  ElevenLabs   │     │  PostgreSQL   │
 │  Whisper STT  │     │  TTS Audio    │     │  Database     │
 └───────────────┘     └───────────────┘     └───────────────┘
                               │
                               v
 ┌───────────────────────────────────────────────────────────┐
 │          Python FastAPI AI Microservice (Port 8000)       │
 │   (Pydantic, json_repair, pypdf, docx, Claude 3.5 Sonnet) │
 └───────────────────────────────────────────────────────────┘
```

---

## 🗄️ Database Schema & Freemium Model

The application uses PostgreSQL (with automatic fallback to local JSON storage if no database string is set):

* **Users & Subscriptions (`users`)**: Tracks account tier (`free` vs `pro`), daily query usage, and automatic 24-hour limit resets.
* **Q&A Sessions (`qa_sessions`)**: Persists question-answer history, document grounding context, and generated audio response references.
* **Documents (`documents`)**: Stores parsed study document text extracted from PDF, DOCX, and TXT files.

### Quota Enforcements
- **Free Tier**: 5 queries / day
- **Pro Tier**: 100 queries / day ($2.99 - $3.99/mo)

---

## 🚀 Quickstart with Docker Compose

Run the full production stack (PostgreSQL + pgvector, Python AI Microservice, Express Backend, Nginx Frontend):

```bash
# 1. Clone repository
git clone https://github.com/Daniel1197-G20/varsity-flow.git
cd varsity-flow

# 2. Copy environment file and configure keys
cp backend/.env.example backend/.env

# 3. Launch Docker Compose
docker-compose up --build -d
```

Access the app at:
- **Frontend App**: `http://localhost`
- **Node Backend API**: `http://localhost:3000`
- **Python AI Engine Docs**: `http://localhost:8000/docs`

---

## 🛠️ Local Development Setup

### 1. Python AI Service
```bash
cd ai_service
./venv/bin/python main.py
```
*Runs at `http://127.0.0.1:8000`.*

### 2. Node Backend
```bash
cd backend
npm install
npm start
```
*Runs at `http://127.0.0.1:3000`.*

### 3. Frontend Web App
```bash
cd frontend
npm install
npm run dev
```
*Runs at `http://127.0.0.1:5173`.*

---

## 🔒 Security & Performance Features

- **Resource Exhaustion Defense**: Temporary files uploaded via Multer are guaranteed to be unlinked in `finally` execution blocks.
- **Express Security**: Protected via `helmet` HTTP header sanitization and `express-rate-limit` IP rate limiting.
- **Robust JSON Recovery**: Python microservice integrates `json_repair` to guarantee AI output validation without 500 runtime crashes.
- **Dual Voice Fallbacks**: ElevenLabs high-fidelity TTS automatically falls back to Web Speech API when offline or unconfigured.

---

## 📝 License
Distributed under the MIT License. See `LICENSE` for details.
