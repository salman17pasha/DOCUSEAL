# DocuSeal Sentinel — Hybrid Forensics Backend & VLM Training Pipeline

## 1. Python FastAPI Hybrid Forensics Backend (`backend/`)
Runs deterministic PDF/image pre-checks (metadata, embedded fonts, QR codes/URLs, incremental `%%EOF` revisions, and Error Level Analysis heatmaps) plus multimodal LLM verification using the Questioned Document Examination system prompt.

```bash
cd backend
pip install -r requirements.txt
# Optional: configure multimodal LLM credentials (falls back to deterministic QDE synthesis if unset)
export LLM_API_KEY="your-api-key"
export LLM_MODEL="gpt-4o-mini"
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## 2. Synthetic Tampering Data Generator (`scripts/generate_synthetic_tampering.py`)
Generates clean and tampered Offer Letters, Approval Documents, and Invoices modeled on Kaggle's Synthetic Contracts and Synthetic Employee Details templates.

```bash
cd scripts
pip install -r requirements.txt
python generate_synthetic_tampering.py --out-dir ../data/synthetic_tampering --count-per-variant 5
```

## 3. Public Dataset Loaders (`scripts/datasets/loaders.py`)
Supports:
- `vankey/RealText-V2` & `Jason37437/RealText-V2-Syn25k` (Hugging Face)
- `Find it again!` (L3i / Kaggle `nikita2998/find-it-again-dataset`)
- `DocTamper` (`qcf-568/DocTamper`)
- `awesome-tampered-text-detection` (`SDFD` `T-CERT`, `T-FUNSD`, and `Payslip Forgery`)

## 4. QLoRA / LoRA VLM Fine-Tuning & Evaluation
```bash
# Dry-run schema check
python train_vlm_lora.py --train-jsonl ../data/synthetic_tampering/synthetic_sft.jsonl --dry-run

# QLoRA fine-tuning (Qwen2.5-VL or PaliGemma)
python train_vlm_lora.py --model-family qwen2_5_vl --model-id Qwen/Qwen2.5-VL-7B-Instruct --train-jsonl ../data/synthetic_tampering/synthetic_sft.jsonl
```
