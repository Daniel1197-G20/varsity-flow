# Varsity AI — Web MVP

AI study companion for university students: upload notes, get summaries, flashcards, quizzes, a study planner, and an AI tutor.

```
varsity-ai/
├── frontend/    ← React + Vite web app
└── backend/     ← Node.js API server (Claude AI)
```

## 1. Backend setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` and add your `ANTHROPIC_API_KEY` (from console.anthropic.com).

```bash
npm start
```

You should see: `✅ Varsity AI backend running at http://localhost:3000`

## 2. Frontend setup

```bash
cd frontend
npm install
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`). The frontend automatically proxies `/api/*` calls to the backend on port 3000 — no config needed for local dev.

## What's built (MVP)

- **Dashboard** — greeting, streak, daily goal progress, quick upload, recent activity
- **Library** — upload PDFs/DOCX, view extracted text, generate summaries
- **Flashcards** — AI-generated from any document, flip-card review UI
- **Quiz** — AI-generated multiple choice, scored with explanations
- **Planner** — daily study goal, session logging, streak tracking, 7-day chart
- **AI Tutor** — chat interface, optionally grounded in a specific document

All data (documents, flashcards, quizzes, planner, streaks) is stored in the browser's `localStorage` for this MVP — there's no login/accounts yet, and data won't sync across devices or browsers. That's the natural next step once you validate the concept.

## Known MVP limitations (intentional, for speed)
- No user accounts — single local user per browser
- No image OCR yet (placeholder text returned for image uploads)
- No usage limits / rate limiting on the backend — add before any public launch
- No payments/subscriptions yet

## Next steps once this feels right
1. Test it yourself with real coursework — does the flashcard/quiz quality hold up across different subjects (not just nursing-style content)?
2. Add accounts + cloud sync (Firebase/Supabase) so data isn't stuck in one browser
3. Add usage limits + a paid tier
4. Convert to the Android app (we can reuse the same backend, just swap the frontend for the React Native version)
