import os
import io
import json
import logging
from typing import List, Optional
from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import anthropic
import json_repair

# Document & Image utilities
from pypdf import PdfReader
import docx
from PIL import Image

load_dotenv()

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("varsity_ai_python")

app = FastAPI(
    title="Varsity AI - Python AI Engine",
    description="Python microservice for document processing, structured AI generation, and tutoring.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Configuration
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
DEFAULT_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-3-5-sonnet-20241022")

def get_anthropic_client():
    key = os.getenv("ANTHROPIC_API_KEY", ANTHROPIC_API_KEY)
    if not key:
        raise HTTPException(
            status_code=500,
            detail="ANTHROPIC_API_KEY is not configured in backend environment."
        )
    return anthropic.Anthropic(api_key=key)

# Models
class TextPayload(BaseModel):
    text: str = Field(..., description="Document text content")
    count: Optional[int] = Field(default=10, ge=1, le=50)

class Flashcard(BaseModel):
    question: str
    answer: str

class FlashcardsResponse(BaseModel):
    cards: List[Flashcard]

class QuizQuestion(BaseModel):
    question: str
    options: List[str]
    correctIndex: int
    explanation: str

class QuizResponse(BaseModel):
    questions: List[QuizQuestion]

class SummaryResponse(BaseModel):
    summary: str

class ChatMessage(BaseModel):
    role: str
    text: str

class AskPayload(BaseModel):
    question: str
    context: Optional[str] = ""
    history: Optional[List[ChatMessage]] = []

class AskResponse(BaseModel):
    answer: str

class TextExtractResponse(BaseModel):
    extractedText: str

def parse_llm_json(raw_text: str):
    """
    Extracts and parses JSON robustly using json_repair to prevent 500 crashes
    caused by markdown formatting or trailing text.
    """
    cleaned = raw_text.strip()
    if "```json" in cleaned:
        cleaned = cleaned.split("```json")[1].split("```")[0].strip()
    elif "```" in cleaned:
        cleaned = cleaned.split("```")[1].split("```")[0].strip()
    
    try:
        parsed = json_repair.loads(cleaned)
        return parsed
    except Exception as e:
        logger.error(f"Failed to parse LLM JSON output: {e}, Raw: {raw_text[:200]}")
        raise HTTPException(status_code=500, detail="AI returned invalid structured output. Please retry.")

@app.get("/health")
def health_check():
    return {"status": "ok", "engine": "python-fastapi", "model": DEFAULT_MODEL}

@app.post("/api/python/extract-text", response_model=TextExtractResponse)
async def extract_text(file: UploadFile = File(...)):
    """
    Parses PDF, DOCX, TXT, and Image files with error recovery.
    """
    try:
        content = await file.read()
        filename = file.filename.lower()
        content_type = file.content_type.lower() if file.content_type else ""
        extracted_text = ""

        if filename.endswith(".pdf") or "pdf" in content_type:
            pdf_file = io.BytesIO(content)
            reader = PdfReader(pdf_file)
            text_parts = []
            for i, page in enumerate(reader.pages):
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)
            extracted_text = "\n\n".join(text_parts)
            if not extracted_text.strip():
                extracted_text = "[PDF Document uploaded — empty or image-only scanned document]"

        elif filename.endswith(".docx") or "wordprocessingml" in content_type:
            docx_file = io.BytesIO(content)
            doc = docx.Document(docx_file)
            extracted_text = "\n".join([p.text for p in doc.paragraphs if p.text.strip()])

        elif content_type.startswith("image/") or any(filename.endswith(ext) for ext in [".png", ".jpg", ".jpeg", ".webp"]):
            try:
                img = Image.open(io.BytesIO(content))
                extracted_text = f"[Uploaded Image Note ({img.size[0]}x{img.size[1]} px, {img.format}) — Image note captured for AI Tutor query]"
            except Exception:
                extracted_text = "[Image note uploaded]"

        else:
            # Fallback to UTF-8 plain text decoding
            extracted_text = content.decode("utf-8", errors="ignore")

        return TextExtractResponse(extractedText=extracted_text[:30000])

    except Exception as err:
        logger.error(f"Error processing file upload: {err}")
        raise HTTPException(status_code=500, detail=f"Failed to extract document text: {str(err)}")

@app.post("/api/python/summarize", response_model=SummaryResponse)
def summarize_text(payload: TextPayload):
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text field cannot be empty.")

    client = get_anthropic_client()
    try:
        message = client.messages.create(
            model=DEFAULT_MODEL,
            max_tokens=800,
            system="You are an expert AI study companion for university students. Create clear, highly structured, well-organized summaries with key takeaways, definitions, and high-yield concepts.",
            messages=[{"role": "user", "content": f"Summarize this study material clearly:\n\n{payload.text[:25000]}"}]
        )
        summary_text = "".join([block.text for block in message.content if block.type == "text"])
        return SummaryResponse(summary=summary_text)
    except Exception as e:
        logger.error(f"Summarize API error: {e}")
        raise HTTPException(status_code=500, detail=f"AI Summarization failed: {str(e)}")

@app.post("/api/python/flashcards", response_model=FlashcardsResponse)
def generate_flashcards(payload: TextPayload):
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text field cannot be empty.")

    count = payload.count or 10
    client = get_anthropic_client()
    prompt = (
        f"Generate exactly {count} high-quality flashcards based on this university study material.\n"
        "Return ONLY a JSON array, with no markdown formatting or intro text.\n"
        'Format: [{"question": "...", "answer": "..."}]\n\n'
        f"Material:\n{payload.text[:25000]}"
    )

    try:
        message = client.messages.create(
            model=DEFAULT_MODEL,
            max_tokens=2500,
            system="You generate rigorous, concept-focused flashcards for university students. Respond with ONLY valid JSON.",
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = "".join([block.text for block in message.content if block.type == "text"])
        cards_data = parse_llm_json(raw_text)
        
        if isinstance(cards_data, dict) and "cards" in cards_data:
            cards_data = cards_data["cards"]
            
        validated_cards = []
        if isinstance(cards_data, list):
            for item in cards_data:
                if isinstance(item, dict) and "question" in item and "answer" in item:
                    validated_cards.append(Flashcard(question=str(item["question"]), answer=str(item["answer"])))
                    
        return FlashcardsResponse(cards=validated_cards)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Flashcards generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Flashcard generation failed: {str(e)}")

@app.post("/api/python/quiz", response_model=QuizResponse)
def generate_quiz(payload: TextPayload):
    if not payload.text or not payload.text.strip():
        raise HTTPException(status_code=400, detail="Text field cannot be empty.")

    count = payload.count or 8
    client = get_anthropic_client()
    prompt = (
        f"Generate {count} multiple-choice quiz questions based on this study material.\n"
        "Return ONLY a JSON array of questions, with no preamble or code fence.\n"
        'Format: [{"question": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0, "explanation": "..."}]\n\n'
        f"Material:\n{payload.text[:25000]}"
    )

    try:
        message = client.messages.create(
            model=DEFAULT_MODEL,
            max_tokens=3000,
            system="You are an exam generator creating multiple-choice questions for university students. Respond ONLY with valid JSON.",
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = "".join([block.text for block in message.content if block.type == "text"])
        quiz_data = parse_llm_json(raw_text)

        if isinstance(quiz_data, dict) and "questions" in quiz_data:
            quiz_data = quiz_data["questions"]

        validated_questions = []
        if isinstance(quiz_data, list):
            for item in quiz_data:
                if isinstance(item, dict) and "question" in item and "options" in item and "correctIndex" in item:
                    options = [str(opt) for opt in item["options"]]
                    idx = int(item["correctIndex"]) if str(item["correctIndex"]).isdigit() else 0
                    idx = max(0, min(idx, len(options) - 1)) if options else 0
                    explanation = str(item.get("explanation", "Correct choice based on material."))
                    validated_questions.append(
                        QuizQuestion(
                            question=str(item["question"]),
                            options=options,
                            correctIndex=idx,
                            explanation=explanation
                        )
                    )

        return QuizResponse(questions=validated_questions)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Quiz generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Quiz generation failed: {str(e)}")

@app.post("/api/python/ask", response_model=AskResponse)
def ask_tutor(payload: AskPayload):
    if not payload.question or not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    client = get_anthropic_client()
    context_str = (payload.context or "")[:10000]
    
    system_prompt = (
        "You are Varsity AI — an encouraging, super-intelligent university study tutor. "
        "Explain concepts simply using clear formatting, markdown bolding, and bullet points. "
    )
    if context_str:
        system_prompt += f"\n\nGround your answers in this study document when relevant:\n{context_str}"

    messages = []
    if payload.history:
        for h in payload.history[-6:]:
            role = "assistant" if h.role in ["ai", "assistant"] else "user"
            if h.text and h.text.strip():
                messages.append({"role": role, "content": h.text})

    messages.append({"role": "user", "content": payload.question})

    try:
        message = client.messages.create(
            model=DEFAULT_MODEL,
            max_tokens=800,
            system=system_prompt,
            messages=messages
        )
        answer_text = "".join([block.text for block in message.content if block.type == "text"])
        return AskResponse(answer=answer_text)
    except Exception as e:
        logger.error(f"Ask Tutor API error: {e}")
        raise HTTPException(status_code=500, detail=f"Tutor interaction failed: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PYTHON_PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
