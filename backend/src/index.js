require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const Anthropic = require("@anthropic-ai/sdk");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const upload = multer({ dest: "uploads/" });
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = "claude-sonnet-4-6";

async function askForJSON(systemPrompt, userPrompt, maxTokens = 1500) {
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

  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  return JSON.parse(cleaned);
}

app.post("/api/upload-doc", upload.single("document"), async (req, res) => {
  try {
    const filePath = req.file.path;
    const mimeType = req.file.mimetype;
    let extractedText = "";

    if (mimeType === "application/pdf") {
      const dataBuffer = fs.readFileSync(filePath);
      const parsed = await pdfParse(dataBuffer);
      extractedText = parsed.text;
    } else if (
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ path: filePath });
      extractedText = result.value;
    } else if (mimeType.startsWith("image/")) {
      extractedText = "[Image uploaded — OCR not yet implemented]";
    } else {
      extractedText = fs.readFileSync(filePath, "utf8");
    }

    fs.unlink(filePath, () => {});
    res.json({ extractedText: extractedText.slice(0, 30000) });
  } catch (err) {
    console.error("Upload error:", err.message);
    res.status(500).json({ error: "Document processing failed" });
  }
});

app.post("/api/summarize", async (req, res) => {
  try {
    const { text } = req.body;
    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 500,
      system: "You summarize study material for a university student. Be clear, concise, and well-organized. Use short paragraphs or bullet points where helpful.",
      messages: [{ role: "user", content: `Summarize this material:\n\n${text.slice(0, 20000)}` }],
    });
    const summary = message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    res.json({ summary });
  } catch (err) {
    console.error("Summarize error:", err.message);
    res.status(500).json({ error: "Summary generation failed" });
  }
});

app.post("/api/flashcards", async (req, res) => {
  try {
    const { text, count = 10 } = req.body;
    const cards = await askForJSON(
      `You generate flashcards for university students from study material. Respond with ONLY a JSON array, no preamble, no markdown formatting. Each item must be {"question": "...", "answer": "..."}. Questions should test understanding, not just recall of trivial facts.`,
      `Generate ${count} flashcards from this material:\n\n${text.slice(0, 20000)}`,
      2000
    );
    res.json({ cards });
  } catch (err) {
    console.error("Flashcards error:", err.message);
    res.status(500).json({ error: "Flashcard generation failed" });
  }
});

app.post("/api/quiz", async (req, res) => {
  try {
    const { text, count = 8 } = req.body;
    const questions = await askForJSON(
      `You generate multiple-choice quiz questions for university students from study material. Respond with ONLY a JSON array, no preamble, no markdown formatting. Each item must be {"question": "...", "options": ["...","...","...","..."], "correctIndex": 0, "explanation": "..."}. Exactly 4 options per question. correctIndex is the 0-based index of the correct option. Explanation should briefly justify the correct answer.`,
      `Generate ${count} multiple-choice questions from this material:\n\n${text.slice(0, 20000)}`,
      2500
    );
    res.json({ questions });
  } catch (err) {
    console.error("Quiz error:", err.message);
    res.status(500).json({ error: "Quiz generation failed" });
  }
});

app.post("/api/ask", async (req, res) => {
  try {
    const { question, context, history = [] } = req.body;

    const systemPrompt = context
      ? `You are a friendly, encouraging AI study tutor for a university student. Answer based on this document context when relevant:\n\n${context.slice(0, 8000)}\n\nKeep answers clear and conversational. If the question is unrelated to the document, still help.`
      : "You are a friendly, encouraging AI study tutor for a university student. Keep answers clear and conversational.";

    const messages = [
      ...history.slice(-6).map((h) => ({ role: h.role === "ai" ? "assistant" : "user", content: h.text })),
      { role: "user", content: question },
    ];

    const message = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 600,
      system: systemPrompt,
      messages,
    });

    const answer = message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    res.json({ answer });
  } catch (err) {
    console.error("Ask error:", err.message);
    res.status(500).json({ error: "AI request failed" });
  }
});

// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Varsity AI backend running at http://localhost:${PORT}`);
});
