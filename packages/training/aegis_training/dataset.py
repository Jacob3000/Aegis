"""Governed simulation dataset generation, validation and leakage-safe splits."""

from __future__ import annotations

import random
from typing import Any

from .canonical import fnv1a32
from .manifest import SplitStrategy

FEATURE_SCHEMA = ("vibration", "temperature", "load", "speed")
TARGET_FIELD = "degradation_h14"
NOW_FIELD = "degradation_now"
LABEL_FIELD = "label"
GROUP_FIELD = "asset_id"
RECORD_ID_FIELD = "record_id"
TIMESTAMP_FIELD = "timestamp"

REQUIRED_FIELDS = (
    RECORD_ID_FIELD,
    GROUP_FIELD,
    "asset_type",
    TIMESTAMP_FIELD,
    "regime",
    "quality",
    *FEATURE_SCHEMA,
    NOW_FIELD,
    TARGET_FIELD,
    LABEL_FIELD,
)

HORIZON_DAYS = 14
DAY_MS = 86_400_000
DEGRADED_THRESHOLD = 0.6


def degradation_band(value: float) -> str:
    if value < 0.2:
        return "healthy"
    if value < 0.4:
        return "early"
    if value < 0.6:
        return "moderate"
    if value < 0.8:
        return "severe"
    return "critical"


def generate_records(
    *,
    assets: int,
    days_per_asset: int,
    seed: int,
    base_timestamp: int = 1_700_000_000_000,
) -> list[dict[str, Any]]:
    """Deterministic wind-turbine degradation window with a 14-day target.

    Features are observed on day ``t``; ``degradation_h14`` is the degradation
    index at day ``t + 14``. The extra horizon days are used only to form
    labels, never as input rows, so no future signal leaks into features.
    """

    if assets <= 0 or days_per_asset <= 0 or seed < 0:
        raise ValueError("assets and days_per_asset must be positive; seed non-negative")

    rng = random.Random(seed)
    records: list[dict[str, Any]] = []
    for asset_index in range(assets):
        asset_id = f"turbine-{asset_index + 1:03d}"
        asset_type = "wind_turbine" if asset_index % 2 == 0 else "rotating_machinery"
        asset_start = base_timestamp + asset_index * days_per_asset * DAY_MS // 2
        start = 0.05 + rng.random() * 0.15
        slope = 0.0015 + rng.random() * 0.0025
        trajectory: dict[int, float] = {}
        for day in range(days_per_asset + HORIZON_DAYS):
            noise = rng.gauss(0, 0.004)
            trajectory[day] = min(1.0, max(0.0, start + slope * day + noise))

        for day in range(days_per_asset):
            current = trajectory[day]
            future = trajectory[day + HORIZON_DAYS]
            regime = "high_load" if day % 3 == 0 else "normal"
            quality = "warn" if (asset_index + day) % 11 == 0 else "ok"
            records.append(
                {
                    RECORD_ID_FIELD: f"obs-{asset_index + 1:03d}-{day + 1:04d}",
                    GROUP_FIELD: asset_id,
                    "asset_type": asset_type,
                    TIMESTAMP_FIELD: asset_start + day * DAY_MS,
                    "regime": regime,
                    "quality": quality,
                    "vibration": round(0.4 + 3.2 * current + rng.gauss(0, 0.02), 6),
                    "temperature": round(20 + 28 * current + rng.gauss(0, 0.3), 6),
                    "load": round(0.45 + 0.35 * rng.random(), 6),
                    "speed": round(1380 + 90 * rng.random(), 6),
                    NOW_FIELD: round(current, 6),
                    TARGET_FIELD: round(future, 6),
                    LABEL_FIELD: degradation_band(future),
                }
            )
    return records


def _sorted_groups(groups: list[str]) -> list[str]:
    return sorted(groups, key=lambda group: (int(fnv1a32(group), 16), group))


def split_records(
    records: list[dict[str, Any]],
    strategy: SplitStrategy,
    *,
    group_field: str = GROUP_FIELD,
    test_fraction: float = 0.3,
    validation_fraction: float = 0.15,
) -> dict[str, list[dict[str, Any]]]:
    """Split whole assets/groups or whole-group time windows — never rows."""

    if not records:
        raise ValueError("Cannot split an empty dataset")
    if not 0 < test_fraction < 1 or not 0 <= validation_fraction < 1 - test_fraction:
        raise ValueError("Invalid split fractions")

    groups: list[str] = []
    if group_field in records[0]:
        missing = [r[RECORD_ID_FIELD] for r in records if group_field not in r]
        if missing:
            raise ValueError(f"{group_field} missing from some records: {missing[:3]}")
        groups = sorted({str(record[group_field]) for record in records})
    elif strategy.kind != "temporal":
        raise ValueError(f"{group_field} is required for a {strategy.kind} split")

    assignment: dict[str, str] = {}
    if strategy.kind == "temporal":
        if strategy.cutoff is None:
            raise ValueError("A temporal split requires a cutoff timestamp")
        cutoff = strategy.cutoff
        if groups:
            by_group_time: dict[str, int] = {}
            for record in records:
                group = str(record[group_field])
                timestamp = record[TIMESTAMP_FIELD]
                by_group_time[group] = min(by_group_time.get(group, timestamp), timestamp)
            for group in groups:
                if by_group_time[group] < cutoff:
                    assignment[group] = "training"
                else:
                    assignment[group] = (
                        "validation" if int(fnv1a32(group), 16) % 2 == 0 else "test"
                    )
        else:
            for record in records:
                assignment[record[RECORD_ID_FIELD]] = (
                    "training"
                    if record[TIMESTAMP_FIELD] < cutoff
                    else "validation"
                    if int(fnv1a32(record[RECORD_ID_FIELD]), 16) % 2 == 0
                    else "test"
                )
            groups = []
    else:
        if len(groups) < 3:
            raise ValueError("An asset/grouped split needs at least three groups")
        test_count = max(1, round(len(groups) * test_fraction))
        validation_count = max(1, round(len(groups) * validation_fraction))
        if test_count + validation_count >= len(groups):
            test_count = max(1, len(groups) // 3)
            validation_count = max(1, len(groups) // 4)
        for index, group in enumerate(_sorted_groups(groups)):
            assignment[group] = (
                "test"
                if index < test_count
                else "validation"
                if index < test_count + validation_count
                else "training"
            )

    role_key = group_field if groups else RECORD_ID_FIELD
    splits: dict[str, list[dict[str, Any]]] = {"training": [], "validation": [], "test": []}
    for record in records:
        key = str(record[role_key])
        if key not in assignment:
            raise ValueError(f"No split assignment for {role_key}={key}")
        splits[assignment[key]].append(record)

    assert_no_leakage(splits, group_field=group_field if groups else None)
    for role in ("training", "test"):
        if not splits[role]:
            raise ValueError(f"Leakage-safe split produced no {role} records")
    return splits


def assert_no_leakage(
    splits: dict[str, list[dict[str, Any]]], *, group_field: str | None
) -> None:
    if group_field is None:
        return
    ownership: dict[str, str] = {}
    for role, role_records in splits.items():
        for record in role_records:
            key = str(record[group_field])
            if key in ownership and ownership[key] != role:
                raise ValueError(
                    f"Leakage detected: group {key} appears in {ownership[key]} and {role}"
                )
            ownership[key] = role


def quality_checks(
    records: list[dict[str, Any]],
    splits: dict[str, list[dict[str, Any]]] | None,
    *,
    group_field: str = GROUP_FIELD,
) -> list[dict[str, str]]:
    """DATA_STRATEGY §4 checks as status/detail evidence, never data deletion."""

    checks: list[dict[str, str]] = []

    missing_fields = sorted(
        {
            field
            for record in records
            for field in REQUIRED_FIELDS
            if field not in record
        }
    )
    checks.append(
        {
            "kind": "schema",
            "status": "fail" if missing_fields else "pass",
            "detail": (
                f"Missing required fields: {', '.join(missing_fields)}"
                if missing_fields
                else f"All {len(REQUIRED_FIELDS)} required fields present on every record"
            ),
        }
    )

    missing_values = [
        record[RECORD_ID_FIELD]
        for record in records
        if any(record.get(field) is None for field in REQUIRED_FIELDS)
    ]
    checks.append(
        {
            "kind": "missingness",
            "status": "fail" if missing_values else "pass",
            "detail": (
                f"Null values in {len(missing_values)} record(s)"
                if missing_values
                else "No missing values in required fields"
            ),
        }
    )

    record_ids = [record[RECORD_ID_FIELD] for record in records]
    duplicates = len(record_ids) - len(set(record_ids))
    checks.append(
        {
            "kind": "duplicates",
            "status": "fail" if duplicates else "pass",
            "detail": (
                f"{duplicates} duplicate record id(s)"
                if duplicates
                else f"{len(record_ids)} unique record ids"
            ),
        }
    )

    out_of_range = [
        record[RECORD_ID_FIELD]
        for record in records
        if not (0 <= record[TARGET_FIELD] <= 1)
        or not (0 <= record[NOW_FIELD] <= 1)
        or not (-50 <= record["temperature"] <= 150)
        or record["vibration"] < 0
    ]
    checks.append(
        {
            "kind": "unit_range",
            "status": "fail" if out_of_range else "pass",
            "detail": (
                f"Out-of-range values in {len(out_of_range)} record(s)"
                if out_of_range
                else "Degradation in [0,1], temperature and vibration within plausible ranges"
            ),
        }
    )

    if splits is None:
        leakage_status, leakage_detail = "warn", "No split supplied; leakage not checked"
    else:
        try:
            assert_no_leakage(splits, group_field=group_field)
            leakage_status, leakage_detail = "pass", f"No {group_field} crosses a split"
        except ValueError as error:
            leakage_status, leakage_detail = "fail", str(error)
    checks.append({"kind": "leakage", "status": leakage_status, "detail": leakage_detail})

    bad_labels = [
        record[RECORD_ID_FIELD]
        for record in records
        if record[LABEL_FIELD] != degradation_band(record[TARGET_FIELD])
    ]
    checks.append(
        {
            "kind": "label",
            "status": "fail" if bad_labels else "pass",
            "detail": (
                f"{len(bad_labels)} label(s) inconsistent with the 14-day degradation target"
                if bad_labels
                else "All labels match the defined 14-day degradation bands"
            ),
        }
    )
    return checks


def review_status(checks: list[dict[str, str]]) -> str:
    statuses = {check["status"] for check in checks}
    if "fail" in statuses:
        return "fail"
    if "warn" in statuses:
        return "warn"
    return "pass"
