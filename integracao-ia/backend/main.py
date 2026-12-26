"""Prototipo local da API Walace Bot; não registra conteúdo enviado por usuários."""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path
from typing import Literal

_VENDOR = Path(__file__).resolve().parent / "vendor"
if _VENDOR.is_dir():
    sys.path.insert(0, str(_VENDOR))

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field

BASE_DIR = Path(__file__).resolve().parent

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
POSES = ("idle", "happy", "think", "oops", "wave")


def _load_knowledge() -> dict:
    import base64, gzip
    parts = sorted(BASE_DIR.glob("conhecimento.part*.txt"))
    if not parts:
        raise RuntimeError("Catálogo ausente")
    raw = base64.b64decode("".join(p.read_text(encoding="ascii") for p in parts), validate=True)
    data = json.loads(gzip.decompress(raw))
    for key in ("licoes", "cartelas", "audios_offline", "falas_fixas"):
        if not isinstance(data.get(key), list):
            raise RuntimeError(f"Catálogo inválido: {key}")
    return data


KNOWLEDGE = _load_knowledge()


def normalize_player(value: str) -> str:
    """Replica JS lower().replace(/[^a-z0-9 ]/g,'').trim(); sem colapsar espaços/acentos."""
    return re.sub(r"[^a-z0-9 ]", "", value.lower()).strip()


def _unique_map(values: list[str]) -> dict[str, str]:
    """Only unique player-normalized keys are usable; ambiguous collisions fail closed."""
    found: dict[str, str] = {}
    collisions: set[str] = set()
    for value in values:
        key = normalize_player(value)
        if not key:
            continue
        if key in found and found[key] != value:
            collisions.add(key)
        else:
            found[key] = value
    return {key: value for key, value in found.items() if key not in collisions}


def _flatten_words(data: dict) -> list[str]:
    words: list[str] = []
    for lesson in data["licoes"]:
        for pair in lesson.get("w", []):
            if isinstance(pair, list):
                words.extend(x for x in pair[:2] if isinstance(x, str))
    for deck in data["cartelas"]:
        for item in deck.get("items", []):
            if isinstance(item, list):
                words.extend(x for x in item[:2] if isinstance(x, str))
    return words


AUDIO_BY_PLAYER_KEY = _unique_map([x for x in KNOWLEDGE["audios_offline"] if isinstance(x, str)])
WORD_BY_PLAYER_KEY = _unique_map(_flatten_words(KNOWLEDGE))
LESSON_BY_PLAYER_KEY = _unique_map(
    [x["t"] for x in KNOWLEDGE["licoes"] if isinstance(x.get("t"), str)]
    + [label for deck in KNOWLEDGE["cartelas"] for label in (deck.get("id"), deck.get("title")) if isinstance(label, str)]
)


class FalaRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    contexto: str = Field(max_length=120)
    acao: str = Field(max_length=60)
    palavra: str = Field(max_length=100)
    resposta_usuario: str = Field(max_length=400)


class GeminiOutput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    fala_pt: str = Field(min_length=1, max_length=240)
    frase_en: str = Field(min_length=1, max_length=240)
    pose: Literal["idle", "happy", "think", "oops", "wave"]
    audio_key: str | None = Field(default=None, max_length=120)


class FalaResponse(BaseModel):
    fala_pt: str
    frase_en: str
    pose: Literal["idle", "happy", "think", "oops", "wave"]
    audio_key: str | None
    tem_audio_offline: bool


def extract_context(request: FalaRequest) -> dict[str, str]:
    """Somente catálogo validado e enums curtos; resposta livre desconhecida é descartada."""
    context_label = LESSON_BY_PLAYER_KEY.get(normalize_player(request.contexto), "")
    # Preserve underscore in explicit action enums; the player normalization is only for audio/catalog matching.
    action_key = request.acao.lower().strip()
    allowed_actions = {
        "learn": "learn", "practice": "practice", "quiz": "quiz",
        "repeat": "repeat", "check": "check", "answer": "answer",
        "aprender": "learn", "praticar": "practice", "repetir": "repeat",
        "responder": "answer", "verificar": "check",
        "acerto": "acerto", "erro": "erro",
        "quiz acerto": "quiz_acerto", "quiz tentativa": "quiz_tentativa",
        "quiz_acerto": "quiz_acerto", "quiz_tentativa": "quiz_tentativa",
    }
    action = allowed_actions.get(action_key, "practice")
    word = WORD_BY_PLAYER_KEY.get(normalize_player(request.palavra), "")
    # Nenhum texto livre do aluno é encaminhado ao provedor; só uma resposta canonical do catálogo.
    answer = WORD_BY_PLAYER_KEY.get(normalize_player(request.resposta_usuario), "")
    return {
        "contexto": context_label[:80],
        "acao": action,
        "palavra": word[:80],
        "resposta_usuario": answer[:80],
    }


def _matching_audio(phrase_en: str) -> str | None:
    """Return only an offline clip that the frontend's player resolves as this phrase."""
    canonical = AUDIO_BY_PLAYER_KEY.get(normalize_player(phrase_en))
    if canonical is None or normalize_player(canonical) != normalize_player(phrase_en):
        return None
    return canonical


def _fallback(context: dict[str, str]) -> FalaResponse:
    phrase = context["palavra"] or "Hello"
    audio_key = _matching_audio(phrase)
    return FalaResponse(
        fala_pt="Vamos praticar juntos!",
        frase_en=phrase,
        pose="happy",
        audio_key=audio_key,
        tem_audio_offline=audio_key is not None,
    )


async def _call_gemini(context: dict[str, str], api_key: str) -> dict:
    prompt = (
        "Você é o tutor infantil de inglês Walace Bot. Produza JSON somente com fala_pt, frase_en, pose, audio_key. "
        "Respostas curtas, seguras e adequadas a crianças. pose deve ser idle, happy, think, oops ou wave. "
        "audio_key deve corresponder à frase_en e ser uma chave exata do catálogo ou null. "
        "O contexto contém apenas dados de catálogo validados; nunca peça nem revele dados pessoais. Contexto: "
        + json.dumps(context, ensure_ascii=False)
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "fala_pt": {"type": "STRING"},
                    "frase_en": {"type": "STRING"},
                    "pose": {"type": "STRING", "enum": list(POSES)},
                    "audio_key": {"type": "STRING", "nullable": True},
                },
                "required": ["fala_pt", "frase_en", "pose", "audio_key"],
            },
        },
    }
    timeout = httpx.Timeout(8.0, connect=3.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(url, headers={"x-goog-api-key": api_key}, json=payload)
        response.raise_for_status()
        body = response.json()
    text = body["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)


app = FastAPI(title="Walace Bot API prototype", version="0.2.0")


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "provider_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "counts": {
            "licoes": len(KNOWLEDGE["licoes"]),
            "cartelas": len(KNOWLEDGE["cartelas"]),
            "audios_offline": len(KNOWLEDGE["audios_offline"]),
            "falas_fixas": len(KNOWLEDGE["falas_fixas"]),
        },
    }


@app.post("/api/fala", response_model=FalaResponse)
async def fala(request: FalaRequest):
    context = extract_context(request)
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return _fallback(context)
    try:
        raw = await _call_gemini(context, api_key)
        result = GeminiOutput.model_validate(raw)
        matching = _matching_audio(result.frase_en)
        # Reject a model's offered clip unless it resolves to the exact spoken phrase.
        model_audio = _matching_audio(result.audio_key) if result.audio_key else None
        audio_key = matching if model_audio is not None and normalize_player(model_audio) == normalize_player(matching or "") else None
        return FalaResponse(
            fala_pt=result.fala_pt,
            frase_en=result.frase_en,
            pose=result.pose,
            audio_key=audio_key,
            tem_audio_offline=audio_key is not None,
        )
    except Exception:
        return _fallback(context)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8000")), log_level="warning")
