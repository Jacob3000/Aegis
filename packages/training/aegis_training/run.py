"""Orchestrate a reproducible offline run and emit Convex-ready metadata.

The output is metadata and an artefact checksum only. Nothing here approves,
promotes or deploys a model (AI_ML_LEARNING_SPEC §7).
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from .canonical import content_checksum
from .dataset import (
    FEATURE_SCHEMA,
    GROUP_FIELD,
    NOW_FIELD,
    RECORD_ID_FIELD,
    TARGET_FIELD,
    TIMESTAMP_FIELD,
    quality_checks,
    review_status,
    split_records,
)
from .manifest import SplitStrategy, build_dataset_manifest
from .metrics import (
    calibration_report,
    compare_to_baseline,
    regression_metrics,
    subgroup_metrics,
)
from .models import fit_linear_trend, fit_persistence, fit_ridge, predict_linear, predict_ridge

DEGRADED_THRESHOLD = 0.6
MODEL_TYPE = "ridge_regressor"
FEATURE_SCHEMA_VERSION = "features-v1"
LIBRARY_VERSIONS = ["aegis-training@0.1.0", "python-stdlib"]
DEFAULT_LIMITATIONS = [
    "Simulation-only data — not real-world operational validation",
    "14-day degradation target from a deterministic synthetic generator",
    "Candidate is a linear ridge model; tree/boosting candidates require an approved environment",
]
RUN_SCHEMA_VERSION = "aegis-offline-run-v1"


def _features(record: dict[str, Any], feature_schema: list[str]) -> list[float]:
    return [float(record[field]) for field in feature_schema]


def _day_index(record: dict[str, Any], base_timestamp: int) -> float:
    return (record[TIMESTAMP_FIELD] - base_timestamp) / 86_400_000


def _probability(value: float) -> float:
    return 1 / (1 + math.exp(-8 * (value - DEGRADED_THRESHOLD)))


def _metric_block(
    actual: list[float], predicted: list[float]
) -> dict[str, float]:
    return regression_metrics(actual, predicted)


def run_pipeline(
    *,
    records: list[dict[str, Any]],
    dataset_input: dict[str, Any],
    seed: int,
    code_version: str,
    out_dir: Path,
    l2: float = 0.01,
) -> dict[str, Any]:
    """Train and evaluate offline; write deterministic JSON artefacts."""

    if not records:
        raise ValueError("No records supplied to the training pipeline")
    feature_schema = list(dataset_input.get("featureSchema") or FEATURE_SCHEMA)
    strategy = SplitStrategy.from_dict(dataset_input["split"])
    source_records = dataset_input.get("sourceRecords") or [
        str(record[RECORD_ID_FIELD]) for record in records
    ]
    if len(source_records) != len(records):
        raise ValueError("datasetInput.sourceRecords must match the record count")
    if dataset_input.get("rowCount") not in (None, len(records)):
        raise ValueError("datasetInput.rowCount does not match the record count")

    splits = split_records(records, strategy, group_field=GROUP_FIELD)
    checks = quality_checks(records, splits)

    role_manifests: dict[str, dict[str, Any]] = {}
    for role in ("training", "validation", "test"):
        role_manifests[role] = build_dataset_manifest(
            name=dataset_input["name"],
            data_role=role,
            schema_version=dataset_input["schemaVersion"],
            label_definition=dataset_input["labelDefinition"],
            source_records=[str(record[RECORD_ID_FIELD]) for record in splits[role]],
            source_domain=dataset_input["sourceDomain"],
            source_versions=list(dataset_input["sourceVersions"]),
            feature_schema=feature_schema,
            row_count=len(splits[role]),
            generation_method=dataset_input["generationMethod"],
            generated_at=dataset_input["generatedAt"],
            split=strategy,
            limitations=list(dataset_input.get("limitations") or []),
        )
    base_timestamp = min(record[TIMESTAMP_FIELD] for record in records)

    training = splits["training"]
    validation = splits["validation"]
    test = splits["test"]

    baseline_points = [
        (_day_index(record, base_timestamp), float(record[NOW_FIELD])) for record in training
    ]
    baseline = fit_linear_trend(baseline_points)
    persistence = fit_persistence(baseline_points)

    ridge = fit_ridge(
        [_features(record, feature_schema) for record in training],
        [float(record[TARGET_FIELD]) for record in training],
        l2=l2,
    )

    def candidate_predict(record: dict[str, Any]) -> float:
        return predict_ridge(ridge, _features(record, feature_schema))

    def baseline_predict(record: dict[str, Any]) -> float:
        return predict_linear(baseline, _day_index(record, base_timestamp))

    def evaluate(rows: list[dict[str, Any]]) -> dict[str, list[float]]:
        return {
            "actual": [float(record[TARGET_FIELD]) for record in rows],
            "baseline": [baseline_predict(record) for record in rows],
            "candidate": [candidate_predict(record) for record in rows],
        }

    test_eval = evaluate(test)
    validation_eval = evaluate(validation)
    candidate_metrics = _metric_block(test_eval["actual"], test_eval["candidate"])
    baseline_metrics = _metric_block(test_eval["actual"], test_eval["baseline"])

    subgroup_points: list[dict[str, Any]] = []
    for record, actual, predicted in zip(test, test_eval["actual"], test_eval["candidate"]):
        for dimension in ("asset_type", "regime", "quality"):
            subgroup_points.append(
                {
                    "group": f"{dimension}:{record[dimension]}",
                    "actual": actual,
                    "predicted": predicted,
                }
            )
    subgroups = subgroup_metrics(subgroup_points)

    calibration_points = [
        (_probability(predicted), 1 if actual >= DEGRADED_THRESHOLD else 0)
        for actual, predicted in zip(test_eval["actual"], test_eval["candidate"])
    ]
    calibration = calibration_report(calibration_points)

    errors = sorted(
        (
            (abs(actual - predicted), record[RECORD_ID_FIELD], actual, predicted)
            for record, actual, predicted in zip(
                test, test_eval["actual"], test_eval["candidate"]
            )
        ),
        key=lambda item: (-item[0], item[1]),
    )
    failure_cases = [
        (
            f"{record_id}: actual {actual:.4f}, predicted {predicted:.4f}, "
            f"absolute error {error:.4f}"
        )
        for error, record_id, actual, predicted in errors[:3]
    ]

    hyperparameters = {"l2": l2, "featureSchema": feature_schema, "targetField": TARGET_FIELD}
    role_checksums = {role: value["checksum"] for role, value in role_manifests.items()}
    dataset_checksums = [role_checksums[role] for role in ("training", "validation", "test")]
    dataset_roles = ["training", "validation", "test"]

    signature = {
        "modelType": MODEL_TYPE,
        "targetDefinition": dataset_input["labelDefinition"],
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "datasetChecksums": dataset_checksums,
        "datasetRoles": dataset_roles,
        "split": strategy.to_dict(),
        "seed": seed,
        "codeVersion": code_version,
        "hyperparameters": hyperparameters,
        "libraryVersions": LIBRARY_VERSIONS,
    }
    reproducibility_hash = content_checksum(signature)

    artefact_payload = {
        "model": ridge,
        "baselines": {"linearTrend": baseline, "persistence": persistence},
        "featureSchema": feature_schema,
        "targetField": TARGET_FIELD,
        "split": strategy.to_dict(),
        "predictions": {
            "validation": [
                {
                    "recordId": record[RECORD_ID_FIELD],
                    "actual": actual,
                    "predicted": predicted,
                }
                for record, actual, predicted in zip(
                    validation, validation_eval["actual"], validation_eval["candidate"]
                )
            ],
            "test": [
                {
                    "recordId": record[RECORD_ID_FIELD],
                    "actual": actual,
                    "predicted": predicted,
                }
                for record, actual, predicted in zip(
                    test, test_eval["actual"], test_eval["candidate"]
                )
            ],
        },
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    artefact_path = out_dir / "artefact.json"
    artefact_bytes = json.dumps(artefact_payload, sort_keys=True, indent=2).encode("utf-8")
    artefact_path.write_bytes(artefact_bytes)
    artefact = {
        "location": str(artefact_path),
        "checksum": content_checksum(artefact_payload),
        "byteSize": len(artefact_bytes),
    }

    limitations = list(dataset_input.get("limitations") or DEFAULT_LIMITATIONS)

    def dataset_create_args(role: str) -> dict[str, Any]:
        role_manifest = role_manifests[role]
        manifest_args: dict[str, Any] = {
            "sourceDomain": role_manifest["sourceDomain"],
            "sourceVersions": role_manifest["sourceVersions"],
            "featureSchema": role_manifest["featureSchema"],
            "rowCount": role_manifest["rowCount"],
            "generationMethod": role_manifest["generationMethod"],
            "generatedAt": role_manifest["generatedAt"],
            "splitStrategy": strategy.to_dict(),
        }
        if role_manifest.get("limitations"):
            manifest_args["limitations"] = role_manifest["limitations"]
        return {
            "name": dataset_input["name"],
            "sourceRecords": [str(record[RECORD_ID_FIELD]) for record in splits[role]],
            "schemaVersion": dataset_input["schemaVersion"],
            "labelDefinition": dataset_input["labelDefinition"],
            "dataRole": role,
            "split": strategy.to_dict(),
            "manifest": manifest_args,
        }

    output = {
        "schemaVersion": RUN_SCHEMA_VERSION,
        "dataset": {
            "requiredIdsPerRole": ["organisationId"],
            "createArgsByRole": {
                role: dataset_create_args(role)
                for role in ("training", "validation", "test")
            },
            "manifests": role_manifests,
            "checksumsByRole": role_checksums,
            "splitCounts": {role: len(rows) for role, rows in splits.items()},
        },
        "qualityReview": {
            "requiredIds": ["datasetVersionId"],
            "args": {
                "checks": checks,
                "notes": (
                    "Offline pipeline evidence (DATA_STRATEGY §4). Simulation labels "
                    "require review before operational use."
                ),
            },
            "status": review_status(checks),
        },
        "trainingRun": {
            "requiredIds": [
                "organisationId",
                "trainingDatasetVersionId",
                "validationDatasetVersionId",
                "testDatasetVersionId",
            ],
            "createArgs": {
                "name": dataset_input["name"],
                "modelType": MODEL_TYPE,
                "targetDefinition": dataset_input["labelDefinition"],
                "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
                "splitStrategy": strategy.to_dict(),
                "seed": seed,
                "codeVersion": code_version,
                "hyperparameters": hyperparameters,
                "libraryVersions": LIBRARY_VERSIONS,
                "limitations": limitations,
            },
            "completeArgs": {
                "metrics": candidate_metrics,
                "baseline": {"name": "linear_trend_14d", "metrics": baseline_metrics},
                "subgroupMetrics": subgroups,
                "calibrationReport": calibration,
                "artefact": artefact,
                "failureCases": failure_cases,
            },
            "signature": signature,
            "reproducibilityHash": reproducibility_hash,
            "comparison": compare_to_baseline(candidate_metrics, baseline_metrics),
        },
        "persistenceBaseline": {
            "name": "persistence_last_observation",
            "metrics": _metric_block(
                test_eval["actual"],
                [float(persistence["lastY"])] * len(test),
            ),
        },
        "warnings": [
            "Simulation data is not real-world validation (DATA_STRATEGY §8).",
            "Test data was untouched by fitting; subgroup and calibration reports are mandatory.",
            "No promotion, approval, deployment or online update is performed by this pipeline.",
        ],
    }
    return output
