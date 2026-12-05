"""Multimodal LLM verification route using the exact embedded forensic system prompt."""

from __future__ import annotations

import json
import os
from typing import Any

import httpx

from .forensics import run_deterministic_forensic_synthesis
from .prompts import FORENSIC_SYSTEM_PROMPT

VALID_STATUSES = {"LIKELY_AUTHENTIC", "NEEDS_MANUAL_VERIFICATION", "HIGH_RISK"}
VALID_CHECK_STATUSES = {"PASS", "WARNING", "FAIL"}


def _normalize_llm_payload(
    raw: dict[str, Any], fallback: dict[str, Any]
) -> dict[str, Any]:
    doc_type = str(raw.get("document_type") or fallback["document_type"])
    triage_status = str(raw.get("triage_status") or fallback["triage_status"])
    if triage_status not in VALID_STATUSES:
        triage_status = fallback["triage_status"]

    normalized_checks: list[dict[str, Any]] = []
    for idx, ch in enumerate(raw.get("checks") or []):
        if not isinstance(ch, dict):
            continue
        st = str(ch.get("status") or "WARNING").upper()
        if st not in VALID_CHECK_STATUSES:
            st = "WARNING"
        normalized_checks.append(
            {
                "check_name": str(ch.get("check_name") or f"Forensic Check #{idx + 1}"),
                "status": st,
                "region": str(ch.get("region") or "Document Body"),
                "bbox": ch.get("bbox") if isinstance(ch.get("bbox"), dict) else None,
                "explanation": str(ch.get("explanation") or ""),
                "verification_tip": str(
                    ch.get("verification_tip")
                    or "Verify this field directly against the issuer's official record."
                ),
            }
        )

    if not normalized_checks:
        normalized_checks = fallback["checks"]

    return {
        "document_type": doc_type,
        "triage_status": triage_status,
        "checks": normalized_checks,
        "reviewer_summary": str(
            raw.get("reviewer_summary") or fallback["reviewer_summary"]
        ),
        "benign_edits": raw.get("benign_edits") or fallback.get("benign_edits", []),
        "fraudulent_indicators": raw.get("fraudulent_indicators")
        or fallback.get("fraudulent_indicators", []),
    }


async def verify_with_multimodal_llm(
    filename: str,
    signals: dict[str, Any],
    doc_type_hint: str | None = None,
) -> tuple[dict[str, Any], str]:
    """
    Send page image, OCR text, and extracted metadata signals to the configured multimodal LLM
    using FORENSIC_SYSTEM_PROMPT. Falls back cleanly to deterministic synthesis if no API key
    is configured.
    """
    fallback = run_deterministic_forensic_synthesis(filename, signals, doc_type_hint)

    api_key = os.getenv("LLM_API_KEY") or os.getenv("OPENAI_API_KEY")
    if not api_key:
        return fallback, "PYTHON_FASTAPI_DETERMINISTIC"

    base_url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("LLM_MODEL", "gpt-4o-mini")

    user_context = {
        "filename": filename,
        "document_type_hint": doc_type_hint or "Auto-Detect",
        "metadata": signals.get("metadata"),
        "fonts": signals.get("fonts", [])[:30],
        "urls": signals.get("urls", [])[:20],
        "qr_codes": signals.get("qr_codes", []),
        "eof_count": signals.get("eof_count", 0),
        "page_dimensions": signals.get("page_dimensions", []),
        "ela_summary": {
            "mean_error": (signals.get("ela") or {}).get("mean_error"),
            "max_error": (signals.get("ela") or {}).get("max_error"),
            "hotspots": (signals.get("ela") or {}).get("hotspots"),
        },
        "ocr_text_excerpt": (signals.get("ocr_text") or "")[:4000],
    }

    content_parts: list[dict[str, Any]] = [
        {
            "type": "text",
            "text": (
                "Inspect this document and its extracted metadata/OCR signals. "
                "Return valid JSON only.\n\n"
                f"EXTRACTED_SIGNALS:\n{json.dumps(user_context, ensure_ascii=False)}"
            ),
        }
    ]

    preview_url = (signals.get("ela") or {}).get("page_preview_data_url")
    if preview_url:
        content_parts.append(
            {"type": "image_url", "image_url": {"url": preview_url, "detail": "high"}}
        )

    ela_url = (signals.get("ela") or {}).get("ela_heatmap_data_url")
    if ela_url:
        content_parts.append(
            {"type": "image_url", "image_url": {"url": ela_url, "detail": "low"}}
        )

    payload = {
        "model": model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": FORENSIC_SYSTEM_PROMPT},
            {"role": "user", "content": content_parts},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["choices"][0]["message"]["content"]
            parsed = json.loads(raw_text)
            return _normalize_llm_payload(parsed, fallback), "PYTHON_FASTAPI_LLM"
    except Exception:
        return fallback, "PYTHON_FASTAPI_DETERMINISTIC"
