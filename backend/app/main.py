"""FastAPI entrypoint for DocuSeal Sentinel hybrid document forensics & LLM verification."""

from __future__ import annotations

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .forensics import compute_sha256, extract_image_signals, extract_pdf_signals
from .llm_verifier import verify_with_multimodal_llm

app = FastAPI(
    title="DocuSeal Sentinel Hybrid Forensics API",
    version="2.0.0",
    description="Deterministic PDF/image pre-checks (metadata, fonts, QR/URLs, ELA heatmap) + multimodal LLM triage.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "docuseal-sentinel-forensics"}


@app.post("/api/analyze")
async def analyze_document_endpoint(
    file: UploadFile = File(...),
    document_type_hint: str | None = Form(default=None),
) -> dict[str, object]:
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    filename = file.filename or "uploaded_document"
    content_type = (file.content_type or "").lower()
    is_pdf = content_type == "application/pdf" or filename.lower().endswith(".pdf") or file_bytes[:4] == b"%PDF"

    sha256_hex = compute_sha256(file_bytes)
    signals = extract_pdf_signals(file_bytes) if is_pdf else extract_image_signals(file_bytes)

    llm_result, engine_mode = await verify_with_multimodal_llm(
        filename=filename,
        signals=signals,
        doc_type_hint=document_type_hint,
    )

    ela_info = signals.get("ela") or {}

    return {
        "engine": engine_mode,
        "sha256": sha256_hex,
        "llm_result": llm_result,
        "prechecks": {
            "kind": signals.get("kind"),
            "metadata": signals.get("metadata"),
            "fonts": signals.get("fonts", []),
            "urls": signals.get("urls", []),
            "qr_codes": signals.get("qr_codes", []),
            "eof_count": signals.get("eof_count", 0),
            "page_dimensions": signals.get("page_dimensions", []),
            "ocr_text_excerpt": (signals.get("ocr_text") or "")[:1500],
            "ela_heatmap_data_url": ela_info.get("ela_heatmap_data_url"),
            "page_preview_data_url": ela_info.get("page_preview_data_url"),
            "ela_hotspots": ela_info.get("hotspots", []),
            "ela_mean_error": ela_info.get("mean_error", 0.0),
            "ela_max_error": ela_info.get("max_error", 0.0),
        },
    }
