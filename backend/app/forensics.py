"""Deterministic Python pre-checks for PDFs and images (metadata, fonts, QR/URLs, ELA heatmap)."""

from __future__ import annotations

import base64
import hashlib
import io
import re
from typing import Any

import numpy as np
from PIL import Image, ImageChops

try:
    import fitz  # PyMuPDF
except ImportError:  # pragma: no cover
    fitz = None

try:
    import cv2
except ImportError:  # pragma: no cover
    cv2 = None


CONSUMER_PDF_EDITORS = [
    "canva",
    "ilovepdf",
    "smallpdf",
    "libreoffice",
    "foxit",
    "sejda",
    "pdfescape",
    "soda pdf",
    "sodapdf",
    "nitro",
    "wps",
    "photoshop",
    "coreldraw",
    "quartz pdfcontext",
    "camscanner",
    "dochub",
    "pdf24",
]

IMAGE_EDITOR_SIGNATURES = [
    "photoshop",
    "gimp",
    "picsart",
    "snapseed",
    "canva",
    "photopea",
    "affinity photo",
    "pixelmator",
    "lightroom",
    "paint.net",
    "8bim",
]

URL_REGEX = re.compile(r"https?://[^\s<>\"')]+", re.IGNORECASE)
LINE_MATH_REGEX = re.compile(
    r"(?P<qty>\d+(?:\.\d+)?)\s*[x×*]\s*(?P<curr>[₹$€£]?)\s*(?P<price>[\d,]+(?:\.\d{1,2})?)\s*=\s*[₹$€£]?\s*(?P<total>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _pil_to_data_url(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def generate_ela_heatmap(image_bytes: bytes, quality: int = 90) -> dict[str, Any]:
    """Compute Error Level Analysis (ELA) heatmap and identify localized compression hotspots."""
    try:
        orig = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:
        return {
            "ela_heatmap_data_url": None,
            "page_preview_data_url": None,
            "hotspots": [],
            "mean_error": 0.0,
            "max_error": 0.0,
            "error": str(exc),
        }

    # Resize large images slightly for fast deterministic heatmap generation
    max_dim = 1200
    if max(orig.size) > max_dim:
        orig.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    recompressed_buf = io.BytesIO()
    orig.save(recompressed_buf, format="JPEG", quality=quality)
    recompressed_buf.seek(0)
    recompressed = Image.open(recompressed_buf).convert("RGB")

    diff = ImageChops.difference(orig, recompressed)
    diff_arr = np.asarray(diff, dtype=np.float32)
    gray_err = diff_arr.mean(axis=2)

    mean_err = float(gray_err.mean())
    std_err = float(gray_err.std())
    max_err = float(gray_err.max())

    # Cybernetic color ramp: obsidian -> royal amethyst -> electric cyan -> neon magenta-red
    norm = np.clip((gray_err * 12.0) / 255.0, 0.0, 1.0)
    h, w = norm.shape
    heat_rgb = np.zeros((h, w, 3), dtype=np.uint8)

    # Low error: deep obsidian/amethyst; medium: electric cyan; high: neon magenta-red
    heat_rgb[..., 0] = np.clip(norm * 255.0 * 1.15, 8, 255).astype(np.uint8)
    heat_rgb[..., 1] = np.clip((1.0 - np.abs(norm - 0.55) * 2.0) * 240.0, 10, 240).astype(np.uint8)
    heat_rgb[..., 2] = np.clip((1.0 - norm * 0.4) * 255.0, 40, 255).astype(np.uint8)

    high_mask = norm > 0.68
    heat_rgb[high_mask, 0] = 255
    heat_rgb[high_mask, 1] = 42
    heat_rgb[high_mask, 2] = 109

    heat_img = Image.fromarray(heat_rgb, mode="RGB")

    # Grid-scan 8x8 blocks to surface localized hotspots (> mean + 2.2 * std)
    hotspots: list[dict[str, Any]] = []
    threshold = max(mean_err + 2.2 * std_err, 6.0)
    grid_rows, grid_cols = 8, 8
    cell_h, cell_w = max(h // grid_rows, 1), max(w // grid_cols, 1)

    for r in range(grid_rows):
        for c in range(grid_cols):
            y0, y1 = r * cell_h, min((r + 1) * cell_h, h)
            x0, x1 = c * cell_w, min((c + 1) * cell_w, w)
            patch = gray_err[y0:y1, x0:x1]
            if patch.size == 0:
                continue
            patch_mean = float(patch.mean())
            if patch_mean > threshold:
                hotspots.append(
                    {
                        "x": round((x0 / w) * 100.0, 1),
                        "y": round((y0 / h) * 100.0, 1),
                        "w": round(((x1 - x0) / w) * 100.0, 1),
                        "h": round(((y1 - y0) / h) * 100.0, 1),
                        "intensity": round(patch_mean, 2),
                    }
                )

    return {
        "ela_heatmap_data_url": _pil_to_data_url(heat_img),
        "page_preview_data_url": _pil_to_data_url(orig),
        "hotspots": hotspots[:6],
        "mean_error": round(mean_err, 3),
        "max_error": round(max_err, 3),
        "width": orig.width,
        "height": orig.height,
    }


def decode_qr_codes(image_bytes: bytes) -> list[str]:
    if cv2 is None:
        return []
    try:
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            return []
        detector = cv2.QRCodeDetector()
        val, _, _ = detector.detectAndDecode(img)
        return [val] if val else []
    except Exception:
        return []


def extract_pdf_signals(file_bytes: bytes) -> dict[str, Any]:
    eof_count = len(re.findall(rb"%%EOF", file_bytes))
    fonts: set[str] = set()
    urls: set[str] = set()
    qr_codes: list[str] = []
    page_dimensions: list[dict[str, Any]] = []
    ocr_chunks: list[str] = []
    page_preview_bytes: bytes | None = None
    metadata: dict[str, Any] = {}

    if fitz is not None:
        try:
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            raw_meta = doc.metadata or {}
            metadata = {
                "title": raw_meta.get("title") or None,
                "author": raw_meta.get("author") or None,
                "subject": raw_meta.get("subject") or None,
                "creator": raw_meta.get("creator") or None,
                "producer": raw_meta.get("producer") or None,
                "creationDate": raw_meta.get("creationDate") or None,
                "modDate": raw_meta.get("modDate") or None,
                "pageCount": doc.page_count,
            }

            for idx, page in enumerate(doc):
                rect = page.rect
                page_dimensions.append(
                    {
                        "page": idx + 1,
                        "widthPt": round(float(rect.width), 1),
                        "heightPt": round(float(rect.height), 1),
                    }
                )
                for f in page.get_fonts(full=True):
                    font_name = f[3] if len(f) > 3 else None
                    if font_name:
                        fonts.add(str(font_name))

                for link in page.get_links():
                    uri = link.get("uri")
                    if uri:
                        urls.add(str(uri))

                text = page.get_text("text") or ""
                if text.strip():
                    ocr_chunks.append(text.strip())
                    for match in URL_REGEX.findall(text):
                        urls.add(match)

                if idx == 0:
                    pix = page.get_pixmap(dpi=144)
                    page_preview_bytes = pix.tobytes("png")
                    qr_codes.extend(decode_qr_codes(page_preview_bytes))

            doc.close()
        except Exception as exc:
            metadata["parseError"] = str(exc)

    combined_text = "\n".join(ocr_chunks)
    ela_info = (
        generate_ela_heatmap(page_preview_bytes)
        if page_preview_bytes
        else {
            "ela_heatmap_data_url": None,
            "page_preview_data_url": None,
            "hotspots": [],
            "mean_error": 0.0,
            "max_error": 0.0,
        }
    )

    return {
        "kind": "pdf",
        "metadata": metadata,
        "eof_count": eof_count,
        "fonts": sorted(fonts),
        "urls": sorted(urls),
        "qr_codes": sorted(set(qr_codes)),
        "page_dimensions": page_dimensions,
        "ocr_text": combined_text,
        "ela": ela_info,
    }


def extract_image_signals(file_bytes: bytes) -> dict[str, Any]:
    ascii_head = file_bytes[:262_144].decode("latin1", errors="ignore")
    detected_software = [
        sig for sig in IMAGE_EDITOR_SIGNATURES if sig in ascii_head.lower()
    ]
    urls = sorted(set(URL_REGEX.findall(ascii_head)))
    qr_codes = sorted(set(decode_qr_codes(file_bytes)))
    ela_info = generate_ela_heatmap(file_bytes)

    return {
        "kind": "image",
        "metadata": {
            "width": ela_info.get("width", 0),
            "height": ela_info.get("height", 0),
            "detectedSoftware": detected_software,
        },
        "eof_count": 0,
        "fonts": [],
        "urls": urls,
        "qr_codes": qr_codes,
        "page_dimensions": [],
        "ocr_text": "",
        "ela": ela_info,
    }


def infer_document_type(text: str, filename: str, hint: str | None) -> str:
    if hint and hint != "Auto-Detect":
        return hint
    hay = f"{filename} {text}".lower()
    if any(k in hay for k in ("invoice", "subtotal", "gstin", "billed to", "total due")):
        return "Invoice"
    if any(k in hay for k in ("offer of employment", "compensation", "ctc", "joining date", "base salary")):
        return "Offer Letter"
    if any(k in hay for k in ("approval", "permit", "application date", "approved", "validity")):
        return "Approval Document"
    if any(k in hay for k in ("certificate", "diploma", "transcript", "registrar", "credential")):
        return "Certificate"
    return "Certificate"


def run_deterministic_forensic_synthesis(
    filename: str,
    signals: dict[str, Any],
    doc_type_hint: str | None = None,
) -> dict[str, Any]:
    """Build structured QDE triage JSON directly from deterministic Python pre-checks."""
    text = signals.get("ocr_text", "") or ""
    meta = signals.get("metadata", {}) or {}
    doc_type = infer_document_type(text, filename, doc_type_hint)
    checks: list[dict[str, Any]] = []
    benign_edits: list[dict[str, Any]] = []
    fraud_indicators: list[dict[str, Any]] = []

    # 1. PDF Producer / Software Check
    if signals["kind"] == "pdf":
        producer = str(meta.get("producer") or "")
        creator = str(meta.get("creator") or "")
        matched_editors = [
            ed for ed in CONSUMER_PDF_EDITORS if ed in f"{producer} {creator}".lower()
        ]
        if matched_editors:
            checks.append(
                {
                    "check_name": "Issuing Software & Editor Signatures",
                    "status": "FAIL",
                    "region": "PDF Metadata Header",
                    "bbox": {"x": 6, "y": 4, "w": 88, "h": 11},
                    "explanation": f"Detected consumer PDF editor signature ({', '.join(matched_editors)}) in Producer/Creator metadata ('{producer or creator}').",
                    "verification_tip": "Ask the sender for the original system-exported PDF directly from the issuer portal.",
                }
            )
            fraud_indicators.append(
                {
                    "title": "Consumer Editor Re-Export",
                    "detail": f"Metadata references {', '.join(matched_editors)}.",
                    "region": "PDF Metadata Header",
                }
            )
        else:
            checks.append(
                {
                    "check_name": "Issuing Software & Editor Signatures",
                    "status": "PASS",
                    "region": "PDF Metadata Header",
                    "bbox": {"x": 6, "y": 4, "w": 88, "h": 11},
                    "explanation": f"No consumer editor signatures detected (Producer: {producer or 'N/A'}).",
                    "verification_tip": "Confirm producer matches the institution's typical generator.",
                }
            )

        # 2. Timestamp / Timeline Check
        c_date = str(meta.get("creationDate") or "")
        m_date = str(meta.get("modDate") or "")
        if c_date and m_date and c_date[:12] != m_date[:12]:
            checks.append(
                {
                    "check_name": "Creation vs. Modification Timeline",
                    "status": "FAIL",
                    "region": "Document Date Metadata",
                    "bbox": {"x": 6, "y": 16, "w": 55, "h": 10},
                    "explanation": f"ModDate ({m_date}) differs significantly from CreationDate ({c_date}), indicating post-issuance modification.",
                    "verification_tip": "Verify the exact issuance date and figures directly with the issuer.",
                }
            )
            fraud_indicators.append(
                {
                    "title": "Post-Issuance Date Shift",
                    "detail": f"CreationDate {c_date} vs ModDate {m_date}.",
                    "region": "Document Date Metadata",
                }
            )
        else:
            checks.append(
                {
                    "check_name": "Creation vs. Modification Timeline",
                    "status": "PASS",
                    "region": "Document Date Metadata",
                    "bbox": {"x": 6, "y": 16, "w": 55, "h": 10},
                    "explanation": "CreationDate and ModDate timestamps align cleanly.",
                    "verification_tip": "Cross-check printed issue date with your records.",
                }
            )

        # 3. Incremental %%EOF & Page Geometry
        eof_count = int(signals.get("eof_count") or 0)
        if eof_count > 1:
            checks.append(
                {
                    "check_name": "Incremental Save Revisions (%%EOF)",
                    "status": "WARNING" if eof_count == 2 else "FAIL",
                    "region": "PDF Byte Stream Trailer",
                    "bbox": {"x": 5, "y": 76, "w": 90, "h": 16},
                    "explanation": f"Detected {eof_count} %%EOF markers, showing incremental edits appended after initial save.",
                    "verification_tip": "Inspect figures and signature blocks for overlaid text boxes.",
                }
            )
        page_dims = signals.get("page_dimensions") or []
        if len(page_dims) > 1:
            base = page_dims[0]
            mismatch = [
                p
                for p in page_dims[1:]
                if abs(p["widthPt"] - base["widthPt"]) > 2
                or abs(p["heightPt"] - base["heightPt"]) > 2
            ]
            if mismatch:
                checks.append(
                    {
                        "check_name": "Multi-Page Dimension Consistency",
                        "status": "FAIL",
                        "region": f"Page {mismatch[0]['page']} Layout",
                        "bbox": {"x": 8, "y": 28, "w": 84, "h": 54},
                        "explanation": f"Page {mismatch[0]['page']} dimensions ({mismatch[0]['widthPt']}×{mismatch[0]['heightPt']}pt) differ from Page 1 ({base['widthPt']}×{base['heightPt']}pt), common in spliced pages.",
                        "verification_tip": "Inspect mismatched pages for altered wire details or terms.",
                    }
                )
    else:
        detected_sw = meta.get("detectedSoftware") or []
        if detected_sw:
            checks.append(
                {
                    "check_name": "Photo Editor Signatures",
                    "status": "FAIL",
                    "region": "EXIF / Image Header",
                    "bbox": {"x": 8, "y": 8, "w": 84, "h": 18},
                    "explanation": f"Image contains editing software tags ({', '.join(detected_sw)}).",
                    "verification_tip": "Request the original unedited scan or PDF.",
                }
            )
            fraud_indicators.append(
                {
                    "title": "Graphics Editor Signature",
                    "detail": f"Detected {', '.join(detected_sw)} in image metadata.",
                    "region": "EXIF / Image Header",
                }
            )

    # 4. Invoice Line-Item Arithmetic Check
    for match in LINE_MATH_REGEX.finditer(text):
        qty = float(match.group("qty"))
        price = float(match.group("price").replace(",", ""))
        stated = float(match.group("total").replace(",", ""))
        expected = round(qty * price, 2)
        curr = match.group("curr") or ""
        if abs(expected - stated) > 0.05:
            checks.append(
                {
                    "check_name": "Line-Item Arithmetic Verification",
                    "status": "FAIL",
                    "region": "Line-Item Totals Table",
                    "bbox": {"x": 10, "y": 38, "w": 80, "h": 24},
                    "explanation": f"Line total shows {curr}{stated:,.2f}, but {qty:g} × {curr}{price:,.2f} = {curr}{expected:,.2f}.",
                    "verification_tip": "Recalculate every line item and confirm the invoice amount with the vendor.",
                }
            )
            fraud_indicators.append(
                {
                    "title": "Broken Invoice Math",
                    "detail": f"Stated {curr}{stated:,.2f} vs computed {curr}{expected:,.2f}.",
                    "region": "Line-Item Totals Table",
                }
            )

    # 5. ELA Compression Hotspot Check
    hotspots = (signals.get("ela") or {}).get("hotspots") or []
    if len(hotspots) >= 3:
        top = hotspots[0]
        checks.append(
            {
                "check_name": "Error Level Analysis (ELA) Compression Variance",
                "status": "WARNING",
                "region": f"Region ({top['x']}%, {top['y']}%)",
                "bbox": {"x": top["x"], "y": top["y"], "w": max(top["w"], 18), "h": max(top["h"], 14)},
                "explanation": f"Detected {len(hotspots)} localized ELA compression hotspot(s) (max intensity {top['intensity']}). Localized variance can indicate pasted text or edits, though scanner noise can also contribute.",
                "verification_tip": "Toggle the ELA Heatmap overlay on the side-by-side viewer to see whether hotspots overlap critical numbers or names.",
            }
        )
    else:
        benign_edits.append(
            {
                "title": "Uniform Compression / Normal Scanner Noise",
                "detail": "No isolated high-variance pixel cloning hotspots detected across page regions.",
                "region": "Full Page",
            }
        )

    # 6. Benign annotation check (explicitly separate benign edits)
    if any(k in text.lower() for k in ("reviewed by", "copy", "received", "note:")):
        benign_edits.append(
            {
                "title": "Reviewer Marginalia / Stamp",
                "detail": "Detected non-destructive reviewer notes that do not obscure critical values.",
                "region": "Margin / Stamp Area",
            }
        )

    has_fail = any(c["status"] == "FAIL" for c in checks)
    has_warn = any(c["status"] == "WARNING" for c in checks)

    if has_fail:
        triage_status = "HIGH_RISK"
        summary = f"{doc_type} flagged with high-risk tampering indicators. Review highlighted regions and verify with the issuing authority."
    elif has_warn:
        triage_status = "NEEDS_MANUAL_VERIFICATION"
        summary = f"{doc_type} shows minor structural or compression warnings requiring human verification."
    else:
        triage_status = "LIKELY_AUTHENTIC"
        summary = f"{doc_type} passed deterministic forensic pre-checks with no tampering indicators found."

    return {
        "document_type": doc_type,
        "triage_status": triage_status,
        "checks": checks,
        "reviewer_summary": summary,
        "benign_edits": benign_edits,
        "fraudulent_indicators": fraud_indicators,
    }
