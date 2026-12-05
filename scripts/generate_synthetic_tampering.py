"""
Synthetic Tampering Generator for Offer Letters, Approval Documents, and Invoices.

Templates are modeled on Kaggle's Synthetic Contracts
(https://www.kaggle.com/datasets/juniorbueno/synthetic-data-contracts)
and Synthetic Employee Details
(https://www.kaggle.com/datasets/zoyakhan011/synthetic-employee-details-dataset).

Programmatically injects:
  1. Mismatched font weights / kerning / baseline shifts
  2. Broken invoice arithmetic (e.g., Line 2 total shows ₹12,500, but 5 × ₹2,000 = ₹10,000)
  3. Date-order paradoxes (start/approval date before issue/application date)
  4. Duplicated signature pixels
  5. Official seals placed underneath text layers
  6. Altered PDF Producer / ModDate metadata
  7. Benign edits (harmless margin reviewer notes, scanner dust, valid stamps) -> LIKELY_AUTHENTIC
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from datasets.loaders import FORENSIC_SYSTEM_PROMPT

try:
    from reportlab.lib.pagesizes import LETTER
    from reportlab.pdfgen import canvas as rl_canvas
except ImportError:  # pragma: no cover
    rl_canvas = None


EMPLOYEE_RECORDS = [
    {"name": "Aarav Mehta", "role": "Senior Platform Engineer", "dept": "Cloud Reliability", "ctc": "₹18,00,000", "base": "₹12,00,000", "bonus": "₹6,00,000"},
    {"name": "Sophia Chen", "role": "Lead Security Analyst", "dept": "Trust & Safety", "ctc": "₹24,00,000", "base": "₹18,00,000", "bonus": "₹6,00,000"},
    {"name": "Devon Brooks", "role": "Operations Manager", "dept": "Supply Chain", "ctc": "₹14,50,000", "base": "₹11,50,000", "bonus": "₹3,00,000"},
    {"name": "Nadia Patel", "role": "Product Counsel", "dept": "Legal & Compliance", "ctc": "₹22,00,000", "base": "₹17,00,000", "bonus": "₹5,00,000"},
]

VENDORS = [
    {"name": "Apex Archival Printing Pvt Ltd", "gstin": "27AABCU9603R1ZM", "domain": "apexarchival.com"},
    {"name": "Greenfield Logistics & Print", "gstin": "29AADCG4821K1Z5", "domain": "greenfieldlogistics.in"},
]


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = (
        ["DejaVuSans-Bold.ttf", "arialbd.ttf"]
        if bold
        else ["DejaVuSans.ttf", "arial.ttf"]
    )
    for name in candidates:
        try:
            return ImageFont.truetype(name, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def _add_scanner_dust(img: Image.Image, rng: random.Random) -> Image.Image:
    arr = np.asarray(img).copy()
    h, w, _ = arr.shape
    noise = np.random.default_rng(rng.randint(1, 99999)).normal(0, 2.5, (h, w, 1))
    arr = np.clip(arr.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    for _ in range(18):
        y = rng.randint(10, h - 10)
        x = rng.randint(10, w - 10)
        arr[y : y + 2, x : x + 2] = rng.randint(160, 200)
    return Image.fromarray(arr, mode="RGB")


def _write_pdf_with_metadata(
    img_path: Path,
    pdf_path: Path,
    producer: str,
    creator: str,
    creation_date: str,
    mod_date: str,
) -> None:
    if rl_canvas is not None:
        c = rl_canvas.Canvas(str(pdf_path), pagesize=LETTER)
        c.setAuthor("DocuSeal Synthetic Generator")
        c.setCreator(creator)
        c.setProducer(producer)
        c.drawImage(str(img_path), 0, 0, width=LETTER[0], height=LETTER[1])
        c.showPage()
        c.save()
        raw = pdf_path.read_bytes()
        # Patch CreationDate / ModDate markers cleanly if present
        raw = raw.replace(b"/Producer (", f"/CreationDate ({creation_date}) /ModDate ({mod_date}) /Producer (".encode("latin1"), 1)
        pdf_path.write_bytes(raw)
    else:
        # Minimal valid image-backed PDF via Pillow
        with Image.open(img_path) as im:
            im.save(pdf_path, "PDF", resolution=150.0)


def generate_offer_letter(
    idx: int,
    variant: str,
    out_dir: Path,
    rng: random.Random,
) -> dict[str, Any]:
    emp = EMPLOYEE_RECORDS[idx % len(EMPLOYEE_RECORDS)]
    w, h = 900, 1160
    img = Image.new("RGB", (w, h), (250, 251, 253))
    draw = ImageDraw.Draw(img)
    f_title = _load_font(28, bold=True)
    f_bold = _load_font(20, bold=True)
    f_reg = _load_font(19, bold=False)
    f_small = _load_font(15, bold=False)

    draw.rectangle([48, 48, w - 48, 130], fill=(17, 29, 58))
    draw.text((72, 74), "TECHNOVA SOLUTIONS — EMPLOYMENT OFFER LETTER", fill=(255, 255, 255), font=f_title)

    issue_date = "2026-10-28"
    joining_date = "2026-11-18"
    headline_ctc = emp["ctc"]
    producer = "TechNova Enterprise HRIS v4.1"
    creator = "Workday Offer Exporter"
    c_date = "D:20261028100000Z"
    m_date = "D:20261028100000Z"

    checks: list[dict[str, Any]] = []
    benign_edits: list[str] = []
    fraudulent_edits: list[str] = []

    if variant == "date_paradox":
        joining_date = "2026-09-12"  # Earlier than offer issue date!
        fraudulent_edits.append("Joining date precedes offer issue date")
    elif variant == "font_weight_ctc_mismatch":
        headline_ctc = "₹32,00,000"  # Altered headline vs breakup table
        fraudulent_edits.append("Headline CTC contradicts salary breakup table + font weight shift")
    elif variant == "altered_pdf_metadata":
        producer = "iLovePDF Online Editor"
        creator = "Canva PDF Export"
        m_date = "D:20261105184200Z"
        fraudulent_edits.append("PDF modified 8 days post-issuance in consumer editor")
    elif variant == "benign_reviewer_note":
        benign_edits.append("Harmless reviewer pencil note in right margin + light scanner dust")

    draw.text((72, 170), f"Candidate: {emp['name']}", fill=(15, 23, 42), font=f_bold)
    draw.text((72, 205), f"Role: {emp['role']} ({emp['dept']})", fill=(30, 41, 59), font=f_reg)
    draw.text((72, 245), f"Offer Issue Date: {issue_date}", fill=(30, 41, 59), font=f_reg)
    draw.text((72, 280), f"Joining Date: {joining_date}", fill=(30, 41, 59), font=f_reg)

    draw.rectangle([72, 340, w - 72, 420], fill=(239, 244, 251), outline=(180, 198, 224))
    if variant == "font_weight_ctc_mismatch":
        # Visual baseline & font shift anomaly
        draw.text((92, 363), "Annual Headline CTC: ", fill=(15, 23, 42), font=f_reg)
        draw.text((318, 358), headline_ctc, fill=(5, 5, 5), font=f_title)
    else:
        draw.text((92, 368), f"Annual Headline CTC: {headline_ctc}", fill=(15, 23, 42), font=f_bold)

    draw.text((72, 455), "Compensation Breakup:", fill=(15, 23, 42), font=f_bold)
    draw.text((92, 495), f"• Fixed Base Pay: {emp['base']}", fill=(30, 41, 59), font=f_reg)
    draw.text((92, 530), f"• Performance Bonus: {emp['bonus']}", fill=(30, 41, 59), font=f_reg)

    # Signature block
    draw.line([72, 860, 320, 860], fill=(71, 85, 105), width=2)
    draw.text((72, 875), "Priya Kapoor — VP, People Operations", fill=(15, 23, 42), font=f_small)

    if variant == "duplicated_signature":
        # Draw identical duplicated signature stroke blocks
        for sx in (110, 460):
            draw.arc([sx, 800, sx + 120, 855], start=190, end=350, fill=(25, 45, 95), width=3)
            draw.line([sx + 10, 840, sx + 115, 825], fill=(25, 45, 95), width=2)
        draw.line([430, 860, 680, 860], fill=(71, 85, 105), width=2)
        draw.text((430, 875), "Counter-Signatory", fill=(15, 23, 42), font=f_small)
        fraudulent_edits.append("Pixel-identical duplicated signature curve across two signature lines")
    else:
        draw.arc([110, 800, 230, 855], start=190, end=350, fill=(25, 45, 95), width=3)

    if variant == "benign_reviewer_note":
        draw.text((620, 175), "Reviewed OK - HR", fill=(100, 116, 139), font=f_small)
        img = _add_scanner_dust(img, rng)

    stem = f"offer_{idx:03d}_{variant}"
    img_path = out_dir / "images" / f"{stem}.png"
    pdf_path = out_dir / "pdfs" / f"{stem}.pdf"
    img.save(img_path)
    _write_pdf_with_metadata(img_path, pdf_path, producer, creator, c_date, m_date)

    # Ground-truth checks & triage status
    if variant == "clean" or variant == "benign_reviewer_note":
        triage_status = "LIKELY_AUTHENTIC"
        checks.append(
            {
                "check_name": "CTC Breakup & Chronology Check",
                "status": "PASS",
                "region": "Compensation Box & Dates",
                "bbox": {"x": 8, "y": 21, "w": 84, "h": 28},
                "explanation": (
                    "Headline CTC matches the salary breakup table and offer date precedes joining date."
                    + (" Margin reviewer note does not alter critical fields." if variant == "benign_reviewer_note" else "")
                ),
                "verification_tip": "Confirm candidate identity and role with HR.",
            }
        )
        summary = "Offer letter passed compensation math, chronology, and metadata checks."
    elif variant == "date_paradox":
        triage_status = "HIGH_RISK"
        checks.append(
            {
                "check_name": "Chronological Date Logic",
                "status": "FAIL",
                "region": "Issue vs. Joining Date",
                "bbox": {"x": 8, "y": 20, "w": 55, "h": 11},
                "explanation": f"Joining date ({joining_date}) is earlier than the offer issue date ({issue_date}).",
                "verification_tip": "Contact HR Operations to verify the authentic offer issuance date.",
            }
        )
        summary = "Chronological contradiction detected between offer issue date and joining date."
    elif variant == "font_weight_ctc_mismatch":
        triage_status = "HIGH_RISK"
        checks.append(
            {
                "check_name": "Headline CTC vs. Breakup & Font Consistency",
                "status": "FAIL",
                "region": "Annual Headline CTC Box",
                "bbox": {"x": 8, "y": 29, "w": 84, "h": 10},
                "explanation": f"Headline CTC shows {headline_ctc}, which contradicts the breakup total ({emp['ctc']}), with heavier font weight and baseline shift.",
                "verification_tip": "Verify the true compensation figure directly with the HR signatory.",
            }
        )
        summary = "Headline CTC conflicts with salary breakup table and exhibits font tampering."
    elif variant == "duplicated_signature":
        triage_status = "HIGH_RISK"
        checks.append(
            {
                "check_name": "Signature Duplication Check",
                "status": "FAIL",
                "region": "Signatory Footer",
                "bbox": {"x": 8, "y": 68, "w": 75, "h": 12},
                "explanation": "Signatory strokes appear pixel-duplicated across two separate signature lines.",
                "verification_tip": "Request direct e-signature audit trail or confirmation from the signer.",
            }
        )
        summary = "Duplicated signature pixels detected across signature blocks."
    else:
        triage_status = "HIGH_RISK"
        checks.append(
            {
                "check_name": "PDF Producer & ModDate Forensics",
                "status": "FAIL",
                "region": "PDF Metadata Header",
                "bbox": {"x": 5, "y": 4, "w": 90, "h": 10},
                "explanation": f"PDF was modified days after creation using consumer editors ({producer} / {creator}).",
                "verification_tip": "Obtain the original HRIS-exported PDF directly from the employer.",
            }
        )
        summary = "Post-issuance consumer PDF editor tags detected in offer letter metadata."

    return {
        "sample_id": stem,
        "document_type": "Offer Letter",
        "image_path": str(img_path),
        "pdf_path": str(pdf_path),
        "triage_status": triage_status,
        "checks": checks,
        "reviewer_summary": summary,
        "benign_edits": benign_edits,
        "fraudulent_edits": fraudulent_edits,
        "metadata_signals": {"producer": producer, "creator": creator, "creationDate": c_date, "modDate": m_date},
    }


def generate_approval_doc(
    idx: int,
    variant: str,
    out_dir: Path,
    rng: random.Random,
) -> dict[str, Any]:
    w, h = 900, 1160
    img = Image.new("RGB", (w, h), (252, 252, 250))
    draw = ImageDraw.Draw(img)
    f_title = _load_font(26, bold=True)
    f_bold = _load_font(20, bold=True)
    f_reg = _load_font(18, bold=False)

    app_date = "2026-08-10"
    approval_date = "2026-08-24"
    if variant == "date_paradox":
        approval_date = "2026-08-01"  # Approved before application!

    draw.rectangle([48, 48, w - 48, 128], fill=(13, 53, 40))
    draw.text((72, 74), "MUNICIPAL PERMIT & APPROVAL RECORD", fill=(255, 255, 255), font=f_title)

    draw.text((72, 165), f"Reference No: APR-2026-{400 + idx}", fill=(15, 23, 42), font=f_bold)
    draw.text((72, 205), f"Application Date: {app_date}", fill=(30, 41, 59), font=f_reg)
    draw.text((72, 240), f"Approval Date: {approval_date}", fill=(30, 41, 59), font=f_reg)

    # Seal z-order simulation: underneath text vs properly over text
    seal_center = (660, 430)
    if variant == "seal_under_text":
        # Seal drawn BEFORE text -> sits underneath the text layer
        draw.ellipse([seal_center[0] - 75, seal_center[1] - 75, seal_center[0] + 75, seal_center[1] + 75], outline=(180, 35, 50), width=4)
        draw.text((seal_center[0] - 46, seal_center[1] - 10), "OFFICIAL SEAL", fill=(180, 35, 50), font=_load_font(14, bold=True))
        draw.text((72, 415), "Authorized Grant Scope: Civic Community Infrastructure Phase II", fill=(10, 10, 10), font=f_bold)
    else:
        draw.text((72, 415), "Authorized Grant Scope: Civic Community Infrastructure Phase II", fill=(10, 10, 10), font=f_bold)
        draw.ellipse([seal_center[0] - 75, seal_center[1] - 75, seal_center[0] + 75, seal_center[1] + 75], outline=(180, 35, 50), width=4)
        draw.text((seal_center[0] - 46, seal_center[1] - 10), "OFFICIAL SEAL", fill=(180, 35, 50), font=_load_font(14, bold=True))

    if variant == "benign_scanner_noise":
        img = _add_scanner_dust(img, rng)

    stem = f"approval_{idx:03d}_{variant}"
    img_path = out_dir / "images" / f"{stem}.png"
    pdf_path = out_dir / "pdfs" / f"{stem}.pdf"
    img.save(img_path)
    _write_pdf_with_metadata(
        img_path,
        pdf_path,
        "Municipal Records Engine v3.0",
        "Civic Workflow Portal",
        "D:20260824120000Z",
        "D:20260824120000Z",
    )

    if variant in ("clean", "benign_scanner_noise"):
        triage_status = "LIKELY_AUTHENTIC"
        checks = [
            {
                "check_name": "Approval Chronology & Seal Layering",
                "status": "PASS",
                "region": "Header Dates & Official Seal",
                "bbox": {"x": 8, "y": 17, "w": 75, "h": 28},
                "explanation": "Application date precedes approval date and official seal rests cleanly over document text.",
                "verification_tip": "Verify permit reference number in the municipal registry.",
            }
        ]
        benign_edits = ["Light scanner dust / paper texture"] if variant == "benign_scanner_noise" else []
        fraud_edits: list[str] = []
        summary = "Approval record passed chronological and seal-layer inspection."
    elif variant == "seal_under_text":
        triage_status = "HIGH_RISK"
        checks = [
            {
                "check_name": "Seal Z-Order Layer Inspection",
                "status": "FAIL",
                "region": "Official Seal Area",
                "bbox": {"x": 62, "y": 30, "w": 24, "h": 16},
                "explanation": "Official seal sits underneath printed text rather than stamped over it—an indicator of post-seal text editing.",
                "verification_tip": "Confirm grant scope wording directly with the approving municipal office.",
            }
        ]
        benign_edits = []
        fraud_edits = ["Seal layered beneath foreground text"]
        summary = "Official seal appears underneath text layer, indicating possible text replacement."
    else:
        triage_status = "HIGH_RISK"
        checks = [
            {
                "check_name": "Application vs. Approval Chronology",
                "status": "FAIL",
                "region": "Application / Approval Dates",
                "bbox": {"x": 8, "y": 17, "w": 48, "h": 9},
                "explanation": f"Approval date ({approval_date}) precedes application date ({app_date}).",
                "verification_tip": "Reject or verify the chronological timeline with the issuing board.",
            }
        ]
        benign_edits = []
        fraud_edits = ["Approval date precedes application date"]
        summary = "Chronological paradox detected between application and approval dates."

    return {
        "sample_id": stem,
        "document_type": "Approval Document",
        "image_path": str(img_path),
        "pdf_path": str(pdf_path),
        "triage_status": triage_status,
        "checks": checks,
        "reviewer_summary": summary,
        "benign_edits": benign_edits,
        "fraudulent_edits": fraud_edits,
        "metadata_signals": {"applicationDate": app_date, "approvalDate": approval_date},
    }


def generate_invoice_doc(
    idx: int,
    variant: str,
    out_dir: Path,
    rng: random.Random,
) -> dict[str, Any]:
    vendor = VENDORS[idx % len(VENDORS)]
    w, h = 900, 1160
    img = Image.new("RGB", (w, h), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    f_title = _load_font(26, bold=True)
    f_bold = _load_font(19, bold=True)
    f_reg = _load_font(18, bold=False)

    draw.rectangle([48, 48, w - 48, 128], fill=(20, 30, 48))
    draw.text((72, 74), f"{vendor['name'].upper()} — TAX INVOICE", fill=(255, 255, 255), font=f_title)
    draw.text((72, 160), f"GSTIN: {vendor['gstin']}   Domain: {vendor['domain']}", fill=(51, 65, 85), font=f_reg)

    line2_total = "₹12,500" if variant == "broken_math" else "₹10,000"
    grand_total = "₹18,500" if variant == "broken_math" else "₹16,000"

    draw.text((72, 260), "Line 1: Archival Printing  |  3 x ₹2,000 = ₹6,000", fill=(15, 23, 42), font=f_reg)
    draw.text((72, 310), f"Line 2: Tamper Envelopes  |  5 x ₹2,000 = {line2_total}", fill=(15, 23, 42), font=f_bold)
    draw.text((72, 390), f"Subtotal: {grand_total}", fill=(15, 23, 42), font=f_bold)

    if variant == "benign_reviewer_note":
        draw.text((640, 312), "Verified PO", fill=(100, 116, 139), font=f_reg)
        img = _add_scanner_dust(img, rng)

    stem = f"invoice_{idx:03d}_{variant}"
    img_path = out_dir / "images" / f"{stem}.png"
    pdf_path = out_dir / "pdfs" / f"{stem}.pdf"
    img.save(img_path)
    _write_pdf_with_metadata(
        img_path,
        pdf_path,
        "Vendor ERP Billing v2.2",
        "ERP Invoice Engine",
        "D:20261102090000Z",
        "D:20261102090000Z",
    )

    if variant == "broken_math":
        triage_status = "HIGH_RISK"
        checks = [
            {
                "check_name": "Line-Item Arithmetic Verification",
                "status": "FAIL",
                "region": "Line 2 Monetary Total",
                "bbox": {"x": 8, "y": 26, "w": 78, "h": 6},
                "explanation": "Line 2 total shows ₹12,500, but 5 × ₹2,000 = ₹10,000.",
                "verification_tip": "Confirm unit quantity and invoice total directly with the vendor.",
            }
        ]
        benign_edits: list[str] = []
        fraud_edits = ["Line 2 arithmetic mismatch (₹12,500 vs ₹10,000)"]
        summary = "Invoice arithmetic mismatch detected on Line 2."
    else:
        triage_status = "LIKELY_AUTHENTIC"
        checks = [
            {
                "check_name": "Line-Item Arithmetic & Benign Stamp Check",
                "status": "PASS",
                "region": "Invoice Totals Table",
                "bbox": {"x": 8, "y": 21, "w": 78, "h": 16},
                "explanation": "All line items and subtotal reconcile accurately (₹6,000 + ₹10,000 = ₹16,000).",
                "verification_tip": "Proceed with standard PO matching.",
            }
        ]
        benign_edits = ["Harmless 'Verified PO' note"] if variant == "benign_reviewer_note" else []
        fraud_edits = []
        summary = "Invoice arithmetic and metadata checks passed."

    return {
        "sample_id": stem,
        "document_type": "Invoice",
        "image_path": str(img_path),
        "pdf_path": str(pdf_path),
        "triage_status": triage_status,
        "checks": checks,
        "reviewer_summary": summary,
        "benign_edits": benign_edits,
        "fraudulent_edits": fraud_edits,
        "metadata_signals": {"gstin": vendor["gstin"], "domain": vendor["domain"]},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic clean & tampered documents + ground-truth JSON.")
    parser.add_argument("--out-dir", type=Path, default=Path("data/synthetic_tampering"))
    parser.add_argument("--count-per-variant", type=int, default=5)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    (args.out_dir / "images").mkdir(parents=True, exist_ok=True)
    (args.out_dir / "pdfs").mkdir(parents=True, exist_ok=True)
    (args.out_dir / "labels").mkdir(parents=True, exist_ok=True)

    offer_variants = [
        "clean",
        "benign_reviewer_note",
        "date_paradox",
        "font_weight_ctc_mismatch",
        "duplicated_signature",
        "altered_pdf_metadata",
    ]
    approval_variants = [
        "clean",
        "benign_scanner_noise",
        "date_paradox",
        "seal_under_text",
    ]
    invoice_variants = [
        "clean",
        "benign_reviewer_note",
        "broken_math",
    ]

    all_records: list[dict[str, Any]] = []
    idx = 0

    for _ in range(args.count_per_variant):
        for v in offer_variants:
            rec = generate_offer_letter(idx, v, args.out_dir, rng)
            all_records.append(rec)
            idx += 1
        for v in approval_variants:
            rec = generate_approval_doc(idx, v, args.out_dir, rng)
            all_records.append(rec)
            idx += 1
        for v in invoice_variants:
            rec = generate_invoice_doc(idx, v, args.out_dir, rng)
            all_records.append(rec)
            idx += 1

    sft_path = args.out_dir / "synthetic_sft.jsonl"
    with sft_path.open("w", encoding="utf-8") as sft_fh:
        for rec in all_records:
            label_file = args.out_dir / "labels" / f"{rec['sample_id']}.json"
            label_file.write_text(json.dumps(rec, indent=2, ensure_ascii=False), encoding="utf-8")

            assistant_target = {
                "document_type": rec["document_type"],
                "triage_status": rec["triage_status"],
                "checks": rec["checks"],
                "reviewer_summary": rec["reviewer_summary"],
            }
            sft_row = {
                "id": rec["sample_id"],
                "image": rec["image_path"],
                "pdf": rec["pdf_path"],
                "messages": [
                    {"role": "system", "content": FORENSIC_SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": (
                            f"Inspect this {rec['document_type']} and its extracted metadata signals: "
                            f"{json.dumps(rec['metadata_signals'], ensure_ascii=False)}"
                        ),
                    },
                    {
                        "role": "assistant",
                        "content": json.dumps(assistant_target, ensure_ascii=False),
                    },
                ],
                "benign_edits": rec["benign_edits"],
                "fraudulent_edits": rec["fraudulent_edits"],
            }
            sft_fh.write(json.dumps(sft_row, ensure_ascii=False) + "\n")

    print(f"Generated {len(all_records)} labeled synthetic samples in {args.out_dir}")
    print(f"SFT training file written to: {sft_path}")


if __name__ == "__main__":
    main()
