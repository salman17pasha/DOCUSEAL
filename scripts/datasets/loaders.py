"""
Unified dataset loaders for Vision-Language Model fine-tuning on explainable document tampering:
  - vankey/RealText-V2 (Hugging Face)
  - Jason37437/RealText-V2-Syn25k (Hugging Face)
  - Find it again! (L3i / Kaggle nikita2998/find-it-again-dataset)
  - DocTamper (https://github.com/qcf-568/DocTamper)
  - awesome-tampered-text-detection subsets: SDFD (T-CERT, T-FUNSD) & Payslip Forgery
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

FORENSIC_SYSTEM_PROMPT = """You are an explainable document forensics assistant modeled on Questioned Document Examination principles. Inspect uploaded documents (Certificates, Invoices, Offer Letters, or Approval Documents) alongside extracted PDF metadata/OCR signals, identify potential tampering patterns, and give a human reviewer clear, plain-English reasons to decide whether manual verification is needed.

Evaluate the document using these category-specific checks:
1. Certificates: Check for font, weight, kerning, or baseline shifts on names, grades, or dates; copy-paste noise blocks; invalid serial/roll numbers or suspicious QR URLs; low-res pasted seals or duplicated signatures.
2. Invoices: Verify line-item math (Qty × Unit Price = Line Total), subtotals, and tax percentages; check invoice date vs. PO/service date order; flag altered bank/GSTIN/tax IDs or lookalike vendor domains; note compression/PDF-layer anomalies around monetary figures.
3. Offer Letters: Cross-check headline CTC against salary breakup tables; verify offer issue date precedes joining date; check for mixed fonts, outdated logos, white-box text overwrites, or mismatched signatory titles.
4. Approval Documents: Verify reference numbers and chronological logic (application date before approval date); inspect whether official seals/watermarks sit properly over text rather than underneath; flag missing counter-signatures or altered validity windows.

Rules:
- Separate Benign vs. Fraudulent Edits: Do not flag normal reviewer annotations, scanner dust, or legitimate stamps as fraud unless they obscure critical fields.
- Never output a black-box score alone. Return valid JSON with keys: `document_type`, `triage_status` ("LIKELY_AUTHENTIC" | "NEEDS_MANUAL_VERIFICATION" | "HIGH_RISK"), `checks` (array of objects with `check_name`, `status` ["PASS" | "WARNING" | "FAIL"], `region`, `explanation`, and `verification_tip`), and `reviewer_summary`."""


@dataclass
class TamperCheckLabel:
    check_name: str
    status: str  # PASS | WARNING | FAIL
    region: str
    explanation: str
    verification_tip: str
    bbox: dict[str, float] | None = None


@dataclass
class TamperSample:
    sample_id: str
    source_dataset: str
    document_type: str  # Certificate | Invoice | Offer Letter | Approval Document
    image_path: str
    triage_status: str  # LIKELY_AUTHENTIC | NEEDS_MANUAL_VERIFICATION | HIGH_RISK
    checks: list[TamperCheckLabel] = field(default_factory=list)
    reviewer_summary: str = ""
    benign_edits: list[str] = field(default_factory=list)
    fraudulent_edits: list[str] = field(default_factory=list)
    mask_path: str | None = None
    metadata_signals: dict[str, Any] = field(default_factory=dict)

    def to_target_json(self) -> dict[str, Any]:
        return {
            "document_type": self.document_type,
            "triage_status": self.triage_status,
            "checks": [asdict(c) for c in self.checks],
            "reviewer_summary": self.reviewer_summary,
        }


def mask_to_normalized_bboxes(mask_image: Image.Image, min_area_px: int = 36) -> list[dict[str, float]]:
    """Extract normalized [x, y, w, h] percentage boxes from a binary tampering mask."""
    arr = np.asarray(mask_image.convert("L"))
    binary = arr > 127
    if not binary.any():
        return []

    h, w = binary.shape
    ys, xs = np.where(binary)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    if (x1 - x0 + 1) * (y1 - y0 + 1) < min_area_px:
        return []

    return [
        {
            "x": round((x0 / w) * 100.0, 2),
            "y": round((y0 / h) * 100.0, 2),
            "w": round(((x1 - x0 + 1) / w) * 100.0, 2),
            "h": round(((y1 - y0 + 1) / h) * 100.0, 2),
        }
    ]


def load_realtext_v2(
    dataset_name: str = "vankey/RealText-V2",
    split: str = "train",
    cache_images_dir: Path = Path("data/cache/realtext_v2"),
    max_samples: int | None = None,
) -> list[TamperSample]:
    """
    Load vankey/RealText-V2 or Jason37437/RealText-V2-Syn25k from Hugging Face
    and convert pixel-level tampering masks into structured explanation reports.
    """
    from datasets import load_dataset

    cache_images_dir.mkdir(parents=True, exist_ok=True)
    ds = load_dataset(dataset_name, split=split)
    samples: list[TamperSample] = []

    for idx, row in enumerate(ds):
        if max_samples is not None and idx >= max_samples:
            break

        img = row.get("image")
        mask = row.get("mask") or row.get("label_mask")
        is_tampered = bool(row.get("is_tampered", row.get("label", 1)))

        img_path = cache_images_dir / f"{dataset_name.replace('/', '_')}_{split}_{idx}.png"
        mask_path: Path | None = None
        if isinstance(img, Image.Image):
            img.save(img_path)

        bboxes: list[dict[str, float]] = []
        if isinstance(mask, Image.Image):
            mask_path = cache_images_dir / f"{dataset_name.replace('/', '_')}_{split}_{idx}_mask.png"
            mask.save(mask_path)
            bboxes = mask_to_normalized_bboxes(mask)
            if bboxes:
                is_tampered = True

        region_label = (
            f"Masked Tamper Region ({bboxes[0]['x']}%, {bboxes[0]['y']}%)"
            if bboxes
            else "Certificate Text Fields"
        )
        checks = [
            TamperCheckLabel(
                check_name="Text Consistency & Copy-Paste Noise",
                status="FAIL" if is_tampered else "PASS",
                region=region_label,
                bbox=bboxes[0] if bboxes else None,
                explanation=(
                    row.get("explanation")
                    or (
                        "Pixel-level tampering mask indicates localized font/baseline shift or splicing artifacts around text fields."
                        if is_tampered
                        else "Text strokes, kerning, and background grain remain uniform across the certificate."
                    )
                ),
                verification_tip=(
                    "Cross-check the highlighted name, grade, or serial number with the issuing registrar."
                    if is_tampered
                    else "Verify serial number against the official registry."
                ),
            )
        ]

        samples.append(
            TamperSample(
                sample_id=f"{dataset_name}:{split}:{idx}",
                source_dataset=dataset_name,
                document_type="Certificate",
                image_path=str(img_path),
                mask_path=str(mask_path) if mask_path else None,
                triage_status="HIGH_RISK" if is_tampered else "LIKELY_AUTHENTIC",
                checks=checks,
                fraudulent_edits=["Text splice / pixel mask anomaly"] if is_tampered else [],
                reviewer_summary=(
                    "Tampered text regions detected in document scan; manual verification against issuer records required."
                    if is_tampered
                    else "No pixel-level text tampering indicators found."
                ),
            )
        )

    return samples


def load_realtext_v2_syn25k(
    split: str = "train",
    cache_images_dir: Path = Path("data/cache/realtext_v2_syn25k"),
    max_samples: int | None = None,
) -> list[TamperSample]:
    return load_realtext_v2(
        dataset_name="Jason37437/RealText-V2-Syn25k",
        split=split,
        cache_images_dir=cache_images_dir,
        max_samples=max_samples,
    )


def load_find_it_again(root_dir: Path) -> list[TamperSample]:
    """
    Load the 'Find it again!' receipt/invoice dataset (https://l3i-share.univ-lr.fr/2023Finditagain/index.html
    | Kaggle: nikita2998/find-it-again-dataset), separating benign annotations from fraudulent price/item edits.
    """
    samples: list[TamperSample] = []
    annotations_file = root_dir / "annotations.json"
    if not annotations_file.exists():
        # Support per-split CSV/JSON directories if unpacked directly
        json_candidates = list(root_dir.glob("**/*.json"))
        if not json_candidates:
            return samples
        annotations_file = json_candidates[0]

    records = json.loads(annotations_file.read_text(encoding="utf-8"))
    if isinstance(records, dict):
        records = records.get("images") or records.get("samples") or []

    for idx, rec in enumerate(records):
        img_rel = rec.get("image") or rec.get("filename") or f"{idx}.png"
        img_path = root_dir / img_rel
        forged_regions = rec.get("forged_regions") or rec.get("fraudulent_regions") or []
        benign_regions = rec.get("benign_annotations") or rec.get("harmless_notes") or []

        is_forged = bool(rec.get("is_forged", len(forged_regions) > 0))
        checks: list[TamperCheckLabel] = []

        if is_forged:
            checks.append(
                TamperCheckLabel(
                    check_name="Invoice Monetary & Item Integrity",
                    status="FAIL",
                    region=str(forged_regions[0].get("label", "Line-Item Totals"))
                    if forged_regions and isinstance(forged_regions[0], dict)
                    else "Line-Item Totals",
                    explanation="Localized price or quantity alteration detected on receipt/invoice fields.",
                    verification_tip="Recompute Qty × Unit Price = Line Total and compare with vendor ledger.",
                )
            )
        if benign_regions:
            checks.append(
                TamperCheckLabel(
                    check_name="Benign Annotation Separation",
                    status="PASS",
                    region="Margin / Stamp Area",
                    explanation="Handwritten reviewer tick marks or margin notes do not alter critical monetary figures.",
                    verification_tip="Ignore harmless reviewer notes when triaging invoice fraud.",
                )
            )
        if not checks:
            checks.append(
                TamperCheckLabel(
                    check_name="Receipt Surface & Totals Check",
                    status="PASS",
                    region="Full Invoice",
                    explanation="No fraudulent monetary alterations detected.",
                    verification_tip="Proceed with standard accounts-payable approval.",
                )
            )

        samples.append(
            TamperSample(
                sample_id=f"find-it-again:{idx}",
                source_dataset="FindItAgain",
                document_type="Invoice",
                image_path=str(img_path),
                triage_status="HIGH_RISK" if is_forged else "LIKELY_AUTHENTIC",
                checks=checks,
                benign_edits=["Harmless handwritten annotation"] if benign_regions else [],
                fraudulent_edits=["Altered monetary/item field"] if is_forged else [],
                reviewer_summary=(
                    "Fraudulent price/item edits detected; separate from any harmless margin annotations."
                    if is_forged
                    else "Only benign annotations or clean invoice print detected."
                ),
            )
        )

    return samples


def load_doctamper(root_dir: Path, split: str = "train") -> list[TamperSample]:
    """
    Loader for DocTamper (https://github.com/qcf-568/DocTamper) contracts/receipts/forms.
    Expects unpacked image + binary mask directories (`images/`, `masks/`).
    """
    images_dir = root_dir / split / "images"
    masks_dir = root_dir / split / "masks"
    if not images_dir.exists():
        return []

    samples: list[TamperSample] = []
    for img_path in sorted(images_dir.glob("*.*")):
        mask_path = masks_dir / f"{img_path.stem}.png"
        bboxes: list[dict[str, float]] = []
        is_tampered = False

        if mask_path.exists():
            with Image.open(mask_path) as m:
                bboxes = mask_to_normalized_bboxes(m)
                is_tampered = len(bboxes) > 0

        samples.append(
            TamperSample(
                sample_id=f"doctamper:{split}:{img_path.stem}",
                source_dataset="DocTamper",
                document_type="Approval Document",
                image_path=str(img_path),
                mask_path=str(mask_path) if mask_path.exists() else None,
                triage_status="HIGH_RISK" if is_tampered else "LIKELY_AUTHENTIC",
                checks=[
                    TamperCheckLabel(
                        check_name="Document Layer & Text Forgery Check",
                        status="FAIL" if is_tampered else "PASS",
                        region="Form / Contract Body",
                        bbox=bboxes[0] if bboxes else None,
                        explanation=(
                            "Localized tampered text block detected against surrounding document compression noise."
                            if is_tampered
                            else "Consistent compression and glyph alignment across document fields."
                        ),
                        verification_tip="Verify dates, reference IDs, and approvals directly with the issuing desk.",
                    )
                ],
                reviewer_summary=(
                    "DocTamper mask indicates tampered form fields."
                    if is_tampered
                    else "Clean contract/form scan."
                ),
            )
        )

    return samples


def load_awesome_tampered_subset(
    root_dir: Path,
    subset_name: str,  # "SDFD-T-CERT" | "SDFD-T-FUNSD" | "Payslip-Forgery"
) -> list[TamperSample]:
    """
    Loader for datasets indexed in awesome-tampered-text-detection
    (https://github.com/ailensgroup/awesome-tampered-text-detection):
      - SDFD (T-CERT certificates, T-FUNSD forms)
      - Payslip Forgery (salary/offer compensation statements)
    """
    doc_type_map = {
        "SDFD-T-CERT": "Certificate",
        "SDFD-T-FUNSD": "Approval Document",
        "Payslip-Forgery": "Offer Letter",
    }
    doc_type = doc_type_map.get(subset_name, "Certificate")
    samples: list[TamperSample] = []

    images_dir = root_dir / "images"
    masks_dir = root_dir / "masks"
    if not images_dir.exists():
        return samples

    for img_path in sorted(images_dir.glob("*.*")):
        mask_candidate = masks_dir / f"{img_path.stem}.png"
        bboxes: list[dict[str, float]] = []
        is_tampered = "tamper" in img_path.stem.lower() or "fake" in img_path.stem.lower()
        if mask_candidate.exists():
            with Image.open(mask_candidate) as m:
                bboxes = mask_to_normalized_bboxes(m)
                is_tampered = is_tampered or len(bboxes) > 0

        samples.append(
            TamperSample(
                sample_id=f"{subset_name}:{img_path.stem}",
                source_dataset=subset_name,
                document_type=doc_type,
                image_path=str(img_path),
                mask_path=str(mask_candidate) if mask_candidate.exists() else None,
                triage_status="HIGH_RISK" if is_tampered else "LIKELY_AUTHENTIC",
                checks=[
                    TamperCheckLabel(
                        check_name=f"{subset_name} Field Integrity Check",
                        status="FAIL" if is_tampered else "PASS",
                        region="Primary Credential / Amount Fields",
                        bbox=bboxes[0] if bboxes else None,
                        explanation=(
                            f"Tampered text or numeric overwrite detected in {subset_name} sample."
                            if is_tampered
                            else f"No field-level forgery artifacts observed in {subset_name} sample."
                        ),
                        verification_tip="Cross-check named recipient, dates, and salary/grade totals with issuer.",
                    )
                ],
                reviewer_summary=(
                    f"{doc_type} shows forgery indicators requiring manual confirmation."
                    if is_tampered
                    else f"{doc_type} appears structurally consistent."
                ),
            )
        )

    return samples


def export_sft_jsonl(samples: list[TamperSample], output_jsonl: Path) -> int:
    """Export unified TamperSample records to Qwen2.5-VL / PaliGemma instruction-tuning JSONL."""
    output_jsonl.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with output_jsonl.open("w", encoding="utf-8") as fh:
        for sample in samples:
            user_prompt = (
                f"Inspect this {sample.document_type} image and its extracted signals: "
                f"{json.dumps(sample.metadata_signals, ensure_ascii=False)}. "
                "Return the structured Questioned Document Examination JSON."
            )
            record = {
                "id": sample.sample_id,
                "source_dataset": sample.source_dataset,
                "image": sample.image_path,
                "messages": [
                    {"role": "system", "content": FORENSIC_SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                    {
                        "role": "assistant",
                        "content": json.dumps(sample.to_target_json(), ensure_ascii=False),
                    },
                ],
                "benign_edits": sample.benign_edits,
                "fraudulent_edits": sample.fraudulent_edits,
            }
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
            count += 1
    return count
