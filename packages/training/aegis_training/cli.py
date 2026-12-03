"""Command line entry point for the offline training workspace."""

from __future__ import annotations

import argparse
import json
import statistics
from pathlib import Path
from typing import Any

from .dataset import GROUP_FIELD, RECORD_ID_FIELD, TIMESTAMP_FIELD, generate_records
from .run import RUN_SCHEMA_VERSION, run_pipeline

DEFAULT_NAME = "Bearing degradation labels"
DEFAULT_LABEL = "Degradation index at a 14-day horizon (0-1), banded healthy|early|moderate|severe|critical"
DEFAULT_SCHEMA_VERSION = "dataset-schema-v1"
DEFAULT_GENERATION_METHOD = "offline-simulation-window-v1"
DEFAULT_BASE_TIMESTAMP = 1_700_000_000_000


def _dump(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, sort_keys=True, indent=2) + "\n", encoding="utf-8")


def _write_jsonl(path: Path, records: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(record, sort_keys=True) + "\n" for record in records),
        encoding="utf-8",
    )


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            records.append(json.loads(line))
    return records


def _split_config(records: list[dict[str, Any]], kind: str) -> dict[str, Any]:
    if kind == "temporal":
        first_times: dict[str, int] = {}
        for record in records:
            group = str(record[GROUP_FIELD])
            timestamp = record[TIMESTAMP_FIELD]
            first_times[group] = min(first_times.get(group, timestamp), timestamp)
        cutoff = int(statistics.median(sorted(first_times.values())))
        return {
            "kind": "temporal",
            "cutoff": cutoff,
            "description": (
                "Train on assets observed before the cutoff; validate/test on later "
                "asset windows so no asset crosses the split"
            ),
        }
    return {
        "kind": kind,
        "groupBy": GROUP_FIELD,
        "description": (
            "Hold out whole assets so correlated reads never cross the split"
            if kind == "asset"
            else "Hold out whole correlated groups so related records never cross the split"
        ),
    }


def command_generate(args: argparse.Namespace) -> int:
    out_dir = Path(args.out_dir)
    records = generate_records(
        assets=args.assets,
        days_per_asset=args.days,
        seed=args.seed,
        base_timestamp=DEFAULT_BASE_TIMESTAMP,
    )
    source_records = [str(record[RECORD_ID_FIELD]) for record in records]
    dataset_input = {
        "name": args.name,
        "dataRole": "training",
        "schemaVersion": args.schema_version,
        "labelDefinition": args.label_definition,
        "sourceRecords": source_records,
        "sourceDomain": "Simulation",
        "sourceVersions": list(args.source_version) or ["simulation-v0.1"],
        "featureSchema": list(
            ("vibration", "temperature", "load", "speed")
        ),
        "rowCount": len(records),
        "generationMethod": args.generation_method,
        "generatedAt": DEFAULT_BASE_TIMESTAMP + args.seed,
        "split": _split_config(records, args.split_kind),
        "limitations": list(args.limitation),
    }
    _write_jsonl(out_dir / "records.jsonl", records)
    _dump(out_dir / "dataset_input.json", dataset_input)
    print(f"Generated {len(records)} simulation records in {out_dir}")
    return 0


def command_train(args: argparse.Namespace) -> int:
    out_dir = Path(args.out_dir)
    records = _read_jsonl(Path(args.records))
    dataset_input = json.loads(Path(args.dataset_input).read_text(encoding="utf-8"))
    output = run_pipeline(
        records=records,
        dataset_input=dataset_input,
        seed=args.seed,
        code_version=args.code_version,
        out_dir=out_dir,
        l2=args.l2,
    )
    _dump(out_dir / "run.json", output)
    print(f"Run {output['trainingRun']['reproducibilityHash']} written to {out_dir}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="aegis-training",
        description="Reproducible offline dataset generation and training evaluation (Stage 6)",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    generate = subparsers.add_parser("generate", help="Generate a governed simulation dataset")
    generate.add_argument("--out-dir", required=True)
    generate.add_argument("--assets", type=int, default=8)
    generate.add_argument("--days", type=int, default=60)
    generate.add_argument("--seed", type=int, default=7)
    generate.add_argument("--name", default=DEFAULT_NAME)
    generate.add_argument("--schema-version", default=DEFAULT_SCHEMA_VERSION)
    generate.add_argument("--label-definition", default=DEFAULT_LABEL)
    generate.add_argument("--source-version", action="append", default=[])
    generate.add_argument("--generation-method", default=DEFAULT_GENERATION_METHOD)
    generate.add_argument("--split-kind", choices=("asset", "grouped", "temporal"), default="asset")
    generate.add_argument(
        "--limitation",
        action="append",
        default=[
            "Simulation-only data — no operational validation",
            "Small sample; metrics are illustrative",
        ],
    )
    generate.set_defaults(handler=command_generate)

    train = subparsers.add_parser("train", help="Train, evaluate and emit Convex-ready metadata")
    train.add_argument("--records", required=True, help="JSONL records from the generate command")
    train.add_argument("--dataset-input", required=True, help="dataset_input.json from generate")
    train.add_argument("--out-dir", required=True)
    train.add_argument("--seed", type=int, default=7)
    train.add_argument("--code-version", default="aegis-training-local")
    train.add_argument("--l2", type=float, default=0.01)
    train.set_defaults(handler=command_train)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.handler(args))
