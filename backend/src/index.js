require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const OpenAI = require("openai");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

// Security headers
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// General API rate limiter (100 requests per 15 min per IP)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  message: { error: "Too many requests from this IP, please try again later." }
});
app.use("/api/", generalLimiter);

const db = require("./db");

// Security & Limit Multer upload setup (15MB limit)
const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max file size
});

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
const MODEL = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-20241022";
const PYTHON_AI_URL = process.env.PYTHON_AI_URL || "http://127.0.0.1:8000";


/**
 * Robust JSON parsing helper to clean LLM response fences & trailing text.
 */
function cleanAndParseJSON(rawText) {
  let cleaned = rawText.trim();
  if (cleaned.includes("```json")) {
    cleaned = cleaned.split("```json")[1].split("```")[0].trim();
  } else if (cleaned.includes("```")) {
    cleaned = cleaned.split("```")[1].split("```")[0].trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const jsonMatch = cleaned.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    throw new Error("Failed to parse JSON output: " + err.message);
  }
}

async function askForJSON(systemPrompt, userPrompt, maxTokens = 2000) {
  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const raw = message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

  return cleanAndParseJSON(raw);
}

// Health check endpoint
app.get("/api/health", async (req, res) => {
  let pythonStatus = "disconnected";
  try {
    const pyRes = await fetch(`${PYTHON_AI_URL}/health`);
    if (pyRes.ok) {
      pythonStatus = "connected";
    }
  } catch (e) {}

  res.json({
    status: "ok",
    backend: "node-express",
    pythonEngine: pythonStatus,
    model: MODEL,
    features: {
      whisperSTT: Boolean(process.env.OPENAI_API_KEY),
      elevenLabsTTS: Boolean(process.env.ELEVENLABS_API_KEY),
    }
  });
});

// Speech-to-Text Transcription via OpenAI Whisper API
app.post("/api/transcribe", upload.single("audio"), async (req, res) => {
  const audioFile = req.file || (req.files && req.files.audio && req.files.audio[0]);
  if (!audioFile) {
    return res.status(400).json({ error: "No audio file was uploaded." });
  }

  const filePath = audioFile.path;
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || apiKey.trim() === "") {
      return res.status(400).json({
        error: "OPENAI_API_KEY is not configured on backend. Please set OPENAI_API_KEY in .env for Whisper transcription.",
        text: ""
      });
    }

    const openaiClient = openai || new OpenAI({ apiKey });
    const transcription = await openaiClient.audio.transcriptions.create({
      file: fs.createReadStream(filePath),
      model: "whisper-1",
    });

    res.json({ text: transcription.text || "" });
  } catch (err) {
    console.error("Transcribe error:", err.message);
    res.status(500).json({ error: "Voice transcription failed: " + err.message });
  } finally {
    // GUARANTEED CLEANUP: delete temporary recorded audio file
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, (err) => {
        if (err) console.error("Failed to delete temp audio file:", err);
      });
    }
  }
});

// Text-to-Speech Audio Generation via ElevenLabs API
app.post("/api/speak", async (req, res) => {
  try {
    const text = req.body && req.body.text ? String(req.body.text) : "";
    const voiceId = (req.body && req.body.voiceId) || process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";

    if (!text.trim()) {
      return res.status(400).json({ error: "Text is required for TTS generation." });
    }

    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey || apiKey.trim() === "") {
      return res.status(404).json({
        error: "ELEVENLABS_API_KEY is not configured on backend.",
        fallback: true
      });
    }

    // Clean text for optimal speech synthesis
    const cleanText = text
      .replace(/```[\s\S]*?```/g, "Code block omitted.")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*_#~]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: {
        "Accept": "audio/mpeg",
        "Content-Type": "application/json",
        "xi-api-key": apiKey
      },
      body: JSON.stringify({
        text: cleanText.slice(0, 5000),
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`ElevenLabs API error (${response.status}): ${errText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  } catch (err) {
    console.error("Speak error:", err.message);
    res.status(500).json({ error: "ElevenLabs TTS failed: " + err.message });
  }
});

// Voice Options Endpoint
app.get("/api/voices", async (req, res) => {
  const elevenLabsKey = process.env.ELEVENLABS_API_KEY;
  if (!elevenLabsKey) {
    return res.json({
      provider: "browser",
      voices: [],
      message: "ELEVENLABS_API_KEY missing. Using client browser Web Speech API."
    });
  }

  try {
    const response = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": elevenLabsKey }
    });
    if (response.ok) {
      const data = await response.json();
      const voices = (data.voices || []).map(v => ({
        voice_id: v.voice_id,
        name: v.name,
        category: v.category,
        preview_url: v.preview_url
      }));
      return res.json({ provider: "elevenlabs", voices });
    }
  } catch (e) {}

  res.json({ provider: "browser", voices: [] });
});


// Document Upload & Extraction with Guaranteed Cleanup (Fixing leak loophole)
app.post("/api/upload-doc", upload.single("document"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No document file was uploaded." });
  }

  const filePath = req.file.path;
  let extractedText = "";

  try {
    // Try calling Python AI service for document extraction first if available
    try {
      const fileBuffer = fs.readFileSync(filePath);
      const blob = new Blob([fileBuffer], { type: req.file.mimetype });
      const formData = new FormData();
      formData.append("file", blob, req.file.originalname);

      const pyRes = await fetch(`${PYTHON_AI_URL}/api/python/extract-text`, {
        method: "POST",
        body: formData,
      });

      if (pyRes.ok) {
        const pyData = await pyRes.json();
        if (pyData && pyData.extractedText) {
          return res.json({ extractedText: pyData.extractedText.slice(0, 30000) });
        }
      }
    } catch (pyErr) {
      // Fall back to Node processing if Python service is offline
    }

    // Node fallback text extraction
    const mimeType = req.file.mimetype;
    if (mimeType === "application/pdf") {
      const dataBuffer = fs.readFileSync(filePath);
      const parsed = await pdfParse(dataBuffer);
      extractedText = parsed.text || "[Empty PDF document]";
    } else if (
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ path: filePath });
      extractedText = result.value || "[Empty DOCX document]";
    } else if (mimeType && mimeType.startsWith("image/")) {
      extractedText = "[Image note uploaded — OCR processed via Python AI service]";
    } else {
      extractedText = fs.readFileSync(filePath, "utf8");
    }

    res.json({ extractedText: (extractedText || "").slice(0, 30000) });
  } catch (err) {
    console.error("Upload processing error:", err.message);
    res.status(500).json({ error: "Document text extraction failed: " + err.message });
  } finally {
    // GUARANTEED CLEANUP: Prevents temporary file leaks
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, (err) => {
        if (err) console.error("Failed to delete temp file:", err);
      });
    }
  }
});

// Summarize API with Python proxy fallback
app.post("/api/summarize", async (req, res) => {
  try {
    const text = req.body && req.body.text ? String(req.body.text) : "";
    if (!text.trim()) {
      return res.status(400).json({ error: "Text field is required." });
    }

    // Try Python AI microservice
    try {
      const pyRes = await fetch(`${PYTHON_AI_URL}/api/python/summarize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (pyRes.ok) {
        const pyData = await pyRes.json();
        return res.json({ summary: pyData.summary });
      }
    } catch (e) {}

    // Fallback Node AI call
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 800,
      system: "You summarize study material for a university student. Be clear, concise, and well-organized.",
      messages: [{ role: "user", content: `Summarize this material:\n\n${text.slice(0, 20000)}` }],
    });

    const summary = message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    res.json({ summary });
  } catch (err) {
    console.error("Summarize error:", err.message);
    res.status(500).json({ error: "Summary generation failed: " + err.message });
  }
});

// Flashcards API with Python microservice proxy
app.post("/api/flashcards", async (req, res) => {
  try {
    const text = req.body && req.body.text ? String(req.body.text) : "";
    const count = req.body && req.body.count ? Number(req.body.count) : 10;
    if (!text.trim()) {
      return res.status(400).json({ error: "Text field is required." });
    }

    // Try Python AI microservice (handles Pydantic validation & json_repair)
    try {
      const pyRes = await fetch(`${PYTHON_AI_URL}/api/python/flashcards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, count }),
      });
      if (pyRes.ok) {
        const pyData = await pyRes.json();
        return res.json({ cards: pyData.cards });
      }
    } catch (e) {}

    // Fallback Node AI call with robust JSON extraction
    const cards = await askForJSON(
      `You generate flashcards for university students. Respond ONLY with a JSON array: [{"question": "...", "answer": "..."}]`,
      `Generate ${count} flashcards from this material:\n\n${text.slice(0, 20000)}`,
      2000
    );
    res.json({ cards });
  } catch (err) {
    console.error("Flashcards error:", err.message);
    res.status(500).json({ error: "Flashcard generation failed: " + err.message });
  }
});

// Quiz API with Python microservice proxy
app.post("/api/quiz", async (req, res) => {
  try {
    const text = req.body && req.body.text ? String(req.body.text) : "";
    const count = req.body && req.body.count ? Number(req.body.count) : 8;
    if (!text.trim()) {
      return res.status(400).json({ error: "Text field is required." });
    }

    // Try Python AI microservice
    try {
      const pyRes = await fetch(`${PYTHON_AI_URL}/api/python/quiz`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, count }),
      });
      if (pyRes.ok) {
        const pyData = await pyRes.json();
        return res.json({ questions: pyData.questions });
      }
    } catch (e) {}

    // Fallback Node AI call with robust JSON extraction
    const questions = await askForJSON(
      `You generate multiple-choice quiz questions for university students. Respond ONLY with a JSON array: [{"question": "...", "options": ["...","...","...","..."], "correctIndex": 0, "explanation": "..."}]`,
      `Generate ${count} multiple-choice questions from this material:\n\n${text.slice(0, 20000)}`,
      2500
    );
    res.json({ questions });
  } catch (err) {
    console.error("Quiz error:", err.message);
    res.status(500).json({ error: "Quiz generation failed: " + err.message });
  }
});

// User Profile & Subscription Usage Status Endpoint
app.get("/api/user/profile", async (req, res) => {
  try {
    const userEmail = req.headers["x-user-email"] || "guest@varsity.ai";
    const user = await db.getOrCreateUser(userEmail);
    const maxLimit = user.tier === "pro" ? 100 : 5;
    res.json({
      id: user.id,
      email: user.email,
      tier: user.tier,
      usedToday: user.daily_query_count,
      dailyMax: maxLimit,
      remaining: Math.max(0, maxLimit - user.daily_query_count)
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch user profile: " + err.message });
  }
});

// User History Endpoints (PostgreSQL backed)
app.get("/api/history", async (req, res) => {
  try {
    const userEmail = req.headers["x-user-email"] || "guest@varsity.ai";
    const sessions = await db.getQASessions(userEmail);
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch history: " + err.message });
  }
});

app.delete("/api/history", async (req, res) => {
  try {
    const userEmail = req.headers["x-user-email"] || "guest@varsity.ai";
    await db.clearQASessions(userEmail);
    res.json({ success: true, message: "History cleared successfully." });
  } catch (err) {
    res.status(500).json({ error: "Failed to clear history: " + err.message });
  }
});

// Ask Tutor API with Database Usage Limit Enforcement & Session Saving
app.post("/api/ask", async (req, res) => {
  try {
    const question = req.body && req.body.question ? String(req.body.question) : "";
    const context = req.body && req.body.context ? String(req.body.context) : "";
    const documentName = req.body && req.body.documentName ? String(req.body.documentName) : null;
    const history = Array.isArray(req.body && req.body.history) ? req.body.history : [];
    const userEmail = req.headers["x-user-email"] || "guest@varsity.ai";

    if (!question.trim()) {
      return res.status(400).json({ error: "Question cannot be empty." });
    }

    // Enforce Freemium / Subscription Daily Usage Limits via PostgreSQL
    const usageCheck = await db.checkAndUpdateUsageLimit(userEmail);
    if (!usageCheck.allowed) {
      return res.status(429).json({
        error: usageCheck.message,
        used: usageCheck.used,
        max: usageCheck.max,
        tier: usageCheck.tier
      });
    }

    let answerText = "";

    // Try Python AI microservice
    try {
      const pyRes = await fetch(`${PYTHON_AI_URL}/api/python/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, context, history }),
      });
      if (pyRes.ok) {
        const pyData = await pyRes.json();
        answerText = pyData.answer;
      }
    } catch (e) {}

    if (!answerText) {
      // Fallback Node AI call
      const systemPrompt = context.trim()
        ? `You are Varsity AI — a friendly university tutor. Ground your answers in this context:\n\n${context.slice(0, 8000)}`
        : "You are Varsity AI — a friendly, clear university tutor.";

      const messages = [
        ...history.slice(-6).map((h) => ({
          role: h.role === "ai" || h.role === "assistant" ? "assistant" : "user",
          content: String(h.text || ""),
        })),
        { role: "user", content: question },
      ];

      const message = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 800,
        system: systemPrompt,
        messages,
      });

      answerText = message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    }

    // Persist Q&A session to PostgreSQL database
    await db.saveQASession(userEmail, question, answerText, documentName);

    res.json({
      answer: answerText,
      usage: {
        usedToday: usageCheck.used,
        dailyMax: usageCheck.max,
        tier: usageCheck.tier
      }
    });
  } catch (err) {
    console.error("Ask error:", err.message);
    res.status(500).json({ error: "AI Tutor request failed: " + err.message });
  }
});

// Server Initialization
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Varsity AI Node backend running at http://localhost:${PORT}`);
  console.log(`🐍 Python AI Engine targeted at ${PYTHON_AI_URL}`);
});
