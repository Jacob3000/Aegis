"""Load a governed ingestion bundle into Convex via the ingestion mutations.

The loader deliberately goes through server-side mutations rather than raw
`convex import`: authorisation, unit/quality validation and audit events are
kept intact. Assets and sensors are idempotent; observation batches are
validate-then-insert and audit once per batch.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, Iterator, List, Optional, Tuple

DEFAULT_WEB_DIR = Path(__file__).resolve().parents[3] / "apps" / "web"
DEFAULT_BATCH_SIZE = 400
DEFAULT_MAX_OBSERVATIONS = 50_000
DEFAULT_MAX_LABEL_REVIEWS = 25

Runner = Callable[[str, Dict[str, Any]], Any]


def read_jsonl(path: Path) -> Iterator[Dict[str, Any]]:
    with Path(path).open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if line:
                yield json.loads(line)


def _strip_none(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: _strip_none(item) for key, item in value.items() if item is not None}
    if isinstance(value, list):
        return [_strip_none(item) for item in value]
    return value


def iter_batches(
    items: Iterable[Dict[str, Any]], size: int
) -> Iterator[List[Dict[str, Any]]]:
    batch: List[Dict[str, Any]] = []
    for item in items:
        batch.append(item)
        if len(batch) >= size:
            yield batch
            batch = []
    if batch:
        yield batch


def build_asset_payloads(rows: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    payloads: List[Dict[str, Any]] = []
    for row in rows:
        context = {
            key: row.get(key)
            for key in (
                "windFarm",
                "country",
                "latitude",
                "longitude",
                "hubHeightM",
                "rotorDiameterM",
                "ratedPowerKw",
                "stationId",
            )
            if row.get(key) is not None
        }
        payload = {
                "externalId": row["externalId"],
                "name": row["name"],
                "assetType": row["assetType"],
                "manufacturer": row.get("manufacturer"),
                "model": row.get("model"),
                "configuration": {
                    "externalId": row["externalId"],
                    "stationId": row.get("stationId"),
                    "windFarm": row.get("windFarm"),
                },
                "installationDate": row.get("commercialOperationsAt"),
                "operatingContext": context,
                "criticality": "high",
                "lifecycleStatus": "operational",
                "sourceType": "Operational",
            }
        payloads.append(_strip_none(payload))
    return payloads


def build_sensor_payloads(
    rows: Iterable[Dict[str, Any]], asset_map: Dict[str, str]
) -> List[Dict[str, Any]]:
    payloads: List[Dict[str, Any]] = []
    for row in rows:
        asset_id = asset_map.get(row["externalAssetId"])
        if asset_id is None:
            continue
        payloads.append(
            _strip_none(
                {
                    "assetId": asset_id,
                    "channel": row["channel"],
                    "unit": row["unit"],
                }
            )
        )
    return payloads


def transform_observation(
    observation: Dict[str, Any],
    asset_map: Dict[str, str],
    sensor_map: Dict[Tuple[str, str], str],
) -> Optional[Dict[str, Any]]:
    asset_id = asset_map.get(observation["externalAssetId"])
    if asset_id is None:
        return None
    sensor_id = sensor_map.get((asset_id, observation["channel"]))
    if sensor_id is None:
        return None
    return {
        "assetId": asset_id,
        "sensorId": sensor_id,
        "observedAt": observation["observedAt"],
        "recordedAt": observation["recordedAt"],
        "value": observation["value"],
        "unit": observation["unit"],
        "quality": observation["quality"],
        "provenance": _strip_none(observation["provenance"]),
    }


def build_dataset_version_args(
    dataset_input: Dict[str, Any],
    row_count: int,
    quality: Dict[str, Any],
    name: str,
    organisation_id: str,
) -> Dict[str, Any]:
    manifest = dataset_input.get("manifest") or {}
    split = dataset_input.get("split") or manifest.get("split")
    return {
        "organisationId": organisation_id,
        "name": name,
        "sourceRecords": dataset_input["sourceRecords"],
        "schemaVersion": dataset_input["schemaVersion"],
        "labelDefinition": dataset_input["labelDefinition"],
        "dataRole": dataset_input["dataRole"],
        "split": split,
        "qualityReport": {
            "status": quality.get("status"),
            "checks": quality.get("checks", []),
            "source": "aegis-ingest",
        },
        "manifest": {
            "sourceDomain": dataset_input.get("sourceDomain")
            or manifest.get("sourceDomain"),
            "sourceVersions": dataset_input.get("sourceVersions")
            or manifest.get("sourceVersions"),
            "featureSchema": dataset_input.get("featureSchema")
            or manifest.get("featureSchema"),
            "rowCount": row_count,
            "generationMethod": dataset_input.get("generationMethod")
            or manifest.get("generationMethod"),
            "generatedAt": dataset_input.get("generatedAt")
            or manifest.get("generatedAt"),
            "splitStrategy": split,
            "limitations": dataset_input.get("limitations")
            or manifest.get("limitations"),
        },
    }


def _parse_json_output(text: str) -> Any:
    text = text.strip()
    if not text:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    decoder = json.JSONDecoder()
    for index, character in enumerate(text):
        if character in "[{":
            try:
                value, _end = decoder.raw_decode(text[index:])
                return value
            except json.JSONDecodeError:
                continue
    raise ValueError(f"Could not parse Convex output as JSON: {text[:200]!r}")


def make_runner(web_dir: Path, identity_subject: str) -> Runner:
    def runner(function: str, args: Dict[str, Any]) -> Any:
        payload = json.dumps(args, separators=(",", ":"))
        command = [
            "npx",
            "--no-install",
            "convex",
            "run",
            "--typecheck",
            "disable",
            "--codegen",
            "disable",
            "--identity",
            json.dumps({"subject": identity_subject}),
            function,
            payload,
        ]
        completed = subprocess.run(
            command,
            cwd=str(web_dir),
            capture_output=True,
            text=True,
        )
        if completed.returncode != 0:
            raise RuntimeError(
                f"convex run {function} failed: "
                f"{completed.stderr.strip() or completed.stdout.strip()}"
            )
        return _parse_json_output(completed.stdout)

    return runner


def _planned_observation_count(
    bundle_dir: Path,
    asset_ids: Dict[str, str],
    sensor_keys: Dict[Tuple[str, str], str],
    max_observations: int,
) -> int:
    count = 0
    for observation in read_jsonl(bundle_dir / "observations.jsonl"):
        if transform_observation(observation, asset_ids, sensor_keys) is None:
            continue
        count += 1
        if count >= max_observations:
            break
    return count


def load_bundle(
    *,
    bundle_dir: Path,
    organisation_id: str,
    identity_subject: str,
    web_dir: Path = DEFAULT_WEB_DIR,
    dataset_name: Optional[str] = None,
    max_observations: int = DEFAULT_MAX_OBSERVATIONS,
    batch_size: int = DEFAULT_BATCH_SIZE,
    max_label_reviews: int = DEFAULT_MAX_LABEL_REVIEWS,
    dry_run: bool = False,
    force: bool = False,
    resume_from: int = 0,
    allow_partial: bool = False,
    runner: Optional[Runner] = None,
) -> Dict[str, Any]:
    bundle_dir = Path(bundle_dir)
    if not 1 <= batch_size <= 1000:
        raise ValueError("batch_size must be between 1 and 1000")
    if max_observations <= 0:
        raise ValueError("max_observations must be positive")
    if max_label_reviews < 0:
        raise ValueError("max_label_reviews must not be negative")
    if resume_from < 0:
        raise ValueError("resume_from must not be negative")

    dataset_input = json.loads(
        (bundle_dir / "dataset_input.json").read_text(encoding="utf-8")
    )
    dataset_manifest = json.loads(
        (bundle_dir / "dataset_manifest.json").read_text(encoding="utf-8")
    )
    quality = json.loads(
        (bundle_dir / "quality_checks.json").read_text(encoding="utf-8")
    )
    name = dataset_name or dataset_input["name"]
    bundle_row_count = dataset_input.get("rowCount")
    if (
        isinstance(bundle_row_count, int)
        and bundle_row_count > 0
        and not allow_partial
        and bundle_row_count - resume_from > max_observations
    ):
        raise ValueError(
            f"Bundle has {bundle_row_count} rows; resume_from={resume_from} and "
            f"max_observations={max_observations} would import only "
            f"{max_observations}. Produce a smaller bundle with `aegis-ingest "
            "ingest --turbines/--months`, raise --max-observations, or pass "
            "--allow-partial."
        )

    asset_payloads = build_asset_payloads(read_jsonl(bundle_dir / "assets.jsonl"))
    sensor_rows = list(read_jsonl(bundle_dir / "sensors.jsonl"))

    if dry_run:
        asset_ids = {payload["externalId"]: payload["externalId"] for payload in asset_payloads}
        sensor_keys = {
            (row["externalAssetId"], row["channel"]): row["channel"]
            for row in sensor_rows
            if row["externalAssetId"] in asset_ids
        }
        planned = _planned_observation_count(
            bundle_dir, asset_ids, sensor_keys, max_observations + resume_from
        )
        return {
            "dryRun": True,
            "organisationId": organisation_id,
            "datasetName": name,
            "assets": len(asset_payloads),
            "sensors": len(sensor_keys),
            "observationsPlanned": max(0, planned - resume_from),
            "resumeFrom": resume_from,
            "bundleRowCount": bundle_row_count,
        }

    if runner is None:
        runner = make_runner(Path(web_dir), identity_subject)

    asset_results = runner(
        "ingestion:importAssets",
        {"organisationId": organisation_id, "assets": asset_payloads},
    )
    asset_map = {
        result["externalId"]: result["assetId"] for result in (asset_results or [])
    }
    if len(asset_map) != len(asset_payloads):
        raise RuntimeError("Convex did not return an asset id for every imported asset")

    sensor_payloads = build_sensor_payloads(sensor_rows, asset_map)
    sensor_results = runner(
        "ingestion:importSensors",
        {"organisationId": organisation_id, "sensors": sensor_payloads},
    )
    sensor_map = {
        (result["assetId"], result["channel"]): result["sensorId"]
        for result in (sensor_results or [])
    }
    if len(sensor_map) != len(sensor_payloads):
        raise RuntimeError(
            "Convex did not return a sensor id for every imported sensor"
        )

    existing_datasets = runner(
        "datasetVersions:listByOrg", {"organisationId": organisation_id}
    )
    if any(dataset.get("name") == name for dataset in (existing_datasets or [])):
        if not force:
            raise RuntimeError(
                f'Dataset "{name}" already exists in this organisation; '
                "pass force to import again"
            )
    if resume_from == 0:
        preflight = runner(
            "ingestion:hasObservations",
            {"organisationId": organisation_id, "assetIds": list(asset_map.values())},
        )
        if preflight and preflight.get("hasObservations") and not force:
            raise RuntimeError(
                "Target assets already hold observations; pass force to import again"
            )

    imported = 0
    skipped = 0
    resumed = 0
    batch: List[Dict[str, Any]] = []
    for observation in read_jsonl(bundle_dir / "observations.jsonl"):
        if imported + len(batch) >= max_observations:
            break
        transformed = transform_observation(observation, asset_map, sensor_map)
        if transformed is None:
            skipped += 1
            continue
        if resumed < resume_from:
            resumed += 1
            continue
        batch.append(transformed)
        if len(batch) >= batch_size:
            result = runner(
                "ingestion:importObservationBatch",
                {"organisationId": organisation_id, "records": batch},
            )
            imported += int(result.get("inserted", 0) if result else len(batch))
            batch = []

    if batch:
        batch = batch[: max_observations - imported]
        result = runner(
            "ingestion:importObservationBatch",
            {"organisationId": organisation_id, "records": batch},
        )
        imported += int(result.get("inserted", 0) if result else len(batch))

    total_observations = resume_from + imported
    if (
        not allow_partial
        and isinstance(bundle_row_count, int)
        and bundle_row_count > 0
        and total_observations != bundle_row_count
    ):
        raise RuntimeError(
            f"Imported {total_observations} of {bundle_row_count} rows. "
            f"Resume with --resume-from {total_observations}; no dataset version "
            "was registered. Pass --allow-partial to register a partial dataset."
        )
    dataset_args = build_dataset_version_args(
        dataset_input, total_observations, quality, name, organisation_id
    )
    dataset_version_id = runner("datasetVersions:create", dataset_args)
    dataset_version = (
        runner("datasetVersions:get", {"datasetVersionId": dataset_version_id})
        if dataset_version_id
        else None
    )
    expected_checksum = dataset_manifest.get("checksum")
    actual_checksum = None
    if isinstance(dataset_version, dict):
        actual_checksum = (dataset_version.get("manifest") or {}).get("checksum")

    quality_review_id = runner(
        "datasetReviews:createQualityReview",
        {
            "datasetVersionId": dataset_version_id,
            "checks": quality.get("checks", []),
            "notes": "Imported by aegis-ingest from the offline operational bundle.",
        },
    )

    label_candidates: List[Dict[str, Any]] = []
    for candidate in read_jsonl(bundle_dir / "label_candidates.jsonl"):
        if candidate.get("externalAssetId") not in asset_map:
            continue
        payload = {
            "recordRef": candidate["recordRef"],
            "proposedLabel": candidate["proposedLabel"],
            "confidence": candidate["confidence"],
            "rationale": candidate["rationale"],
        }
        if candidate.get("previousLabel") is not None:
            payload["previousLabel"] = candidate["previousLabel"]
        label_candidates.append(payload)
        if len(label_candidates) >= max_label_reviews:
            break
    label_result = (
        runner(
            "ingestion:importLabelCandidates",
            {
                "organisationId": organisation_id,
                "datasetVersionId": dataset_version_id,
                "candidates": label_candidates,
            },
        )
        if label_candidates and dataset_version_id
        else {"inserted": 0}
    )

    return {
        "dryRun": False,
        "organisationId": organisation_id,
        "datasetVersionId": dataset_version_id,
        "datasetName": name,
        "assets": len(asset_map),
        "sensors": len(sensor_map),
        "observationsImported": imported,
        "observationsTotal": total_observations,
        "resumeFrom": resume_from,
        "allowPartial": allow_partial,
        "observationsSkipped": skipped,
        "bundleRowCount": bundle_row_count,
        "qualityReviewId": quality_review_id,
        "labelReviews": int(label_result.get("inserted", 0) if label_result else 0),
        "expectedChecksum": expected_checksum,
        "actualChecksum": actual_checksum,
        "checksumMatches": (
            actual_checksum == expected_checksum if actual_checksum is not None else None
        ),
    }
