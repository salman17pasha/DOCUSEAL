"""
QLoRA / LoRA Fine-Tuning Script for Qwen2.5-VL or PaliGemma on Document Tampering Triage.

Trains the model to emit the exact Questioned Document Examination JSON schema
using FORENSIC_SYSTEM_PROMPT and pairs of (document image + metadata signals -> explanation JSON).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import torch
from PIL import Image


def load_sft_records(jsonl_path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    with jsonl_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                records.append(json.loads(line))
    return records


def build_lora_model(model_family: str, model_id: str, use_4bit: bool):
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import AutoProcessor, BitsAndBytesConfig

    bnb_config = (
        BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=torch.bfloat16,
        )
        if use_4bit
        else None
    )

    processor = AutoProcessor.from_pretrained(model_id)

    if model_family == "qwen2_5_vl":
        from transformers import Qwen2_5_VLForConditionalGeneration

        model = Qwen2_5_VLForConditionalGeneration.from_pretrained(
            model_id,
            quantization_config=bnb_config,
            torch_dtype=torch.bfloat16,
            device_map="auto",
        )
        target_modules = [
            "q_proj",
            "k_proj",
            "v_proj",
            "o_proj",
            "gate_proj",
            "up_proj",
            "down_proj",
        ]
    elif model_family == "paligemma":
        from transformers import PaliGemmaForConditionalGeneration

        model = PaliGemmaForConditionalGeneration.from_pretrained(
            model_id,
            quantization_config=bnb_config,
            torch_dtype=torch.bfloat16,
            device_map="auto",
        )
        target_modules = ["q_proj", "k_proj", "v_proj", "o_proj"]
    else:
        raise ValueError(f"Unsupported model_family: {model_family}")

    if use_4bit:
        model = prepare_model_for_kbit_training(model)

    lora_cfg = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=target_modules,
    )
    model = get_peft_model(model, lora_cfg)
    model.print_trainable_parameters()
    return model, processor


def main() -> None:
    parser = argparse.ArgumentParser(description="Fine-tune Qwen2.5-VL or PaliGemma via QLoRA/LoRA.")
    parser.add_argument("--train-jsonl", type=Path, default=Path("data/synthetic_tampering/synthetic_sft.jsonl"))
    parser.add_argument("--model-family", choices=["qwen2_5_vl", "paligemma"], default="qwen2_5_vl")
    parser.add_argument("--model-id", type=str, default="Qwen/Qwen2.5-VL-7B-Instruct")
    parser.add_argument("--output-dir", type=Path, default=Path("checkpoints/docuseal-vlm-lora"))
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--no-4bit", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="Validate JSONL schema and image paths without GPU training.")
    args = parser.parse_args()

    records = load_sft_records(args.train_jsonl)
    if not records:
        raise RuntimeError(f"No training records found in {args.train_jsonl}")

    if args.dry_run:
        valid_images = sum(1 for r in records if Path(r["image"]).exists())
        print(f"[DRY-RUN] Loaded {len(records)} SFT records ({valid_images} image paths verified).")
        print(f"[DRY-RUN] Sample system prompt prefix: {records[0]['messages'][0]['content'][:100]}...")
        return

    from transformers import TrainingArguments
    from trl import SFTTrainer

    model, processor = build_lora_model(
        model_family=args.model_family,
        model_id=args.model_id,
        use_4bit=not args.no_4bit,
    )

    def collate_fn(batch: list[dict[str, Any]]) -> dict[str, torch.Tensor]:
        texts: list[str] = []
        images: list[Image.Image] = []
        for item in batch:
            img = Image.open(item["image"]).convert("RGB")
            images.append(img)
            text = processor.apply_chat_template(item["messages"], tokenize=False)
            texts.append(text)

        inputs = processor(text=texts, images=images, padding=True, return_tensors="pt")
        labels = inputs["input_ids"].clone()
        labels[labels == processor.tokenizer.pad_token_id] = -100
        inputs["labels"] = labels
        return inputs

    training_args = TrainingArguments(
        output_dir=str(args.output_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=4,
        learning_rate=args.lr,
        bf16=torch.cuda.is_available(),
        logging_steps=10,
        save_strategy="epoch",
        remove_unused_columns=False,
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        args=training_args,
        train_dataset=records,
        data_collator=collate_fn,
    )
    trainer.train()
    model.save_pretrained(str(args.output_dir))
    processor.save_pretrained(str(args.output_dir))
    print(f"Saved LoRA adapter and processor to {args.output_dir}")


if __name__ == "__main__":
    main()
