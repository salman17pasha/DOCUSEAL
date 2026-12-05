"""
Evaluate fine-tuned VLM or hybrid pipeline predictions against ground-truth tampering labels.
Measures:
  - Strict JSON schema compliance
  - 3-class triage_status accuracy & macro-F1
  - Benign-edit false-positive rate (FPR)
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from sklearn.metrics import classification_report

VALID_STATUSES = {"LIKELY_AUTHENTIC", "NEEDS_MANUAL_VERIFICATION", "HIGH_RISK"}


def validate_prediction_schema(pred: dict[str, Any]) -> bool:
    if not isinstance(pred, dict):
        return False
    required = {"document_type", "triage_status", "checks", "reviewer_summary"}
    if not required.issubset(pred.keys()):
        return False
    if pred["triage_status"] not in VALID_STATUSES:
        return False
    if not isinstance(pred["checks"], list):
        return False
    for chk in pred["checks"]:
        if not isinstance(chk, dict):
            return False
        if not {"check_name", "status", "region", "explanation", "verification_tip"}.issubset(chk.keys()):
            return False
    return True


def evaluate(ground_truth_jsonl: Path, predictions_jsonl: Path) -> dict[str, Any]:
    gt_map: dict[str, dict[str, Any]] = {}
    with ground_truth_jsonl.open("r", encoding="utf-8") as fh:
        for line in fh:
            row = json.loads(line)
            target = json.loads(row["messages"][-1]["content"])
            gt_map[row["id"]] = {
                "target": target,
                "has_benign_only": bool(row.get("benign_edits")) and not bool(row.get("fraudulent_edits")),
            }

    y_true: list[str] = []
    y_pred: list[str] = []
    schema_valid = 0
    benign_total = 0
    benign_false_positives = 0
    total = 0

    with predictions_jsonl.open("r", encoding="utf-8") as fh:
        for line in fh:
            row = json.loads(line)
            sid = row["id"]
            if sid not in gt_map:
                continue
            total += 1
            pred = row["prediction"] if isinstance(row["prediction"], dict) else json.loads(row["prediction"])
            if validate_prediction_schema(pred):
                schema_valid += 1

            gt_status = gt_map[sid]["target"]["triage_status"]
            pred_status = pred.get("triage_status", "NEEDS_MANUAL_VERIFICATION")
            y_true.append(gt_status)
            y_pred.append(pred_status)

            if gt_map[sid]["has_benign_only"]:
                benign_total += 1
                if pred_status == "HIGH_RISK":
                    benign_false_positives += 1

    metrics = {
        "total_evaluated": total,
        "json_schema_validity_rate": round(schema_valid / max(total, 1), 4),
        "benign_edit_false_positive_rate": round(benign_false_positives / max(benign_total, 1), 4),
        "classification_report": classification_report(y_true, y_pred, output_dict=True, zero_division=0)
        if total > 0
        else {},
    }
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate DocuSeal VLM / hybrid pipeline outputs.")
    parser.add_argument("--gt", type=Path, required=True)
    parser.add_argument("--preds", type=Path, required=True)
    args = parser.parse_args()

    results = evaluate(args.gt, args.preds)
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
