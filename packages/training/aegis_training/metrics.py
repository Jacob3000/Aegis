"""Evaluation metrics aligned with @aegis/core learning metrics."""

from __future__ import annotations

import math
from typing import Any, Sequence


def _round(value: float) -> float:
    return round(float(value), 10)


def _finite(values: Sequence[float], name: str) -> None:
    for value in values:
        if not isinstance(value, (int, float)) or not math.isfinite(value):
            raise ValueError(f"{name} must contain only finite numbers")


def mae(actual: Sequence[float], predicted: Sequence[float]) -> float:
    if not actual or len(actual) != len(predicted):
        raise ValueError("mae requires matching non-empty series")
    _finite(list(actual) + list(predicted), "regression values")
    return _round(sum(abs(a - p) for a, p in zip(actual, predicted)) / len(actual))


def rmse(actual: Sequence[float], predicted: Sequence[float]) -> float:
    if not actual or len(actual) != len(predicted):
        raise ValueError("rmse requires matching non-empty series")
    _finite(list(actual) + list(predicted), "regression values")
    return _round(math.sqrt(sum((a - p) ** 2 for a, p in zip(actual, predicted)) / len(actual)))


def bias(actual: Sequence[float], predicted: Sequence[float]) -> float:
    """Mean signed error, predicted − actual; positive means over-prediction."""

    if not actual or len(actual) != len(predicted):
        raise ValueError("bias requires matching non-empty series")
    _finite(list(actual) + list(predicted), "regression values")
    return _round(sum(p - a for a, p in zip(actual, predicted)) / len(actual))


def regression_metrics(actual: Sequence[float], predicted: Sequence[float]) -> dict[str, float]:
    return {
        "n": len(actual),
        "mae": mae(actual, predicted),
        "rmse": rmse(actual, predicted),
        "bias": bias(actual, predicted),
    }


def calibration_report(
    points: Sequence[tuple[float, int]], bin_count: int = 10
) -> dict[str, Any]:
    if not points:
        raise ValueError("calibrationReport requires at least one point")
    if not isinstance(bin_count, int) or bin_count <= 0:
        raise ValueError("binCount must be a positive integer")
    for probability, observed in points:
        if not math.isfinite(probability) or not 0 <= probability <= 1:
            raise ValueError("predictedProbability must be between 0 and 1")
        if observed not in (0, 1):
            raise ValueError("observed must be 0 or 1")

    width = 1 / bin_count
    bins: list[dict[str, float]] = []
    for index in range(bin_count):
        lower = index * width
        upper = 1 if index == bin_count - 1 else (index + 1) * width
        members = []
        for point in points:
            in_bin = (
                lower <= point[0] <= upper
                if index == bin_count - 1
                else lower <= point[0] < upper
            )
            if in_bin:
                members.append(point)
        if not members:
            continue
        bins.append(
            {
                "lower": _round(lower),
                "upper": _round(upper),
                "count": len(members),
                "meanPredicted": _round(sum(p for p, _ in members) / len(members)),
                "observedRate": _round(sum(o for _, o in members) / len(members)),
            }
        )

    brier = sum((p - o) ** 2 for p, o in points) / len(points)
    ece = sum(
        (bin_["count"] / len(points)) * abs(bin_["observedRate"] - bin_["meanPredicted"])
        for bin_ in bins
    )
    return {
        "bins": bins,
        "brierScore": _round(brier),
        "expectedCalibrationError": _round(ece),
        "observations": len(points),
        "method": "predicted degradation mapped through a logistic curve; observed = degradation >= 0.6",
    }


def subgroup_metrics(points: Sequence[dict[str, Any]]) -> dict[str, dict[str, float]]:
    """Subgroup performance by asset type, regime and data-quality band."""

    if not points:
        raise ValueError("subgroupMetrics requires at least one point")
    groups: dict[str, dict[str, list[float]]] = {}
    for point in points:
        group = point.get("group")
        if not isinstance(group, str) or not group.strip():
            raise ValueError("Every subgroup point must carry a group")
        bucket = groups.setdefault(group, {"actual": [], "predicted": []})
        bucket["actual"].append(point["actual"])
        bucket["predicted"].append(point["predicted"])
    return {
        group: regression_metrics(values["actual"], values["predicted"])
        for group, values in sorted(groups.items())
    }


def compare_to_baseline(
    metrics: dict[str, float], baseline: dict[str, float]
) -> list[dict[str, Any]]:
    differences: list[dict[str, Any]] = []
    for name, candidate in metrics.items():
        if name == "n" or name not in baseline:
            continue
        reference = baseline[name]
        delta = _round(candidate - reference)
        differences.append(
            {
                "metric": name,
                "baseline": reference,
                "candidate": candidate,
                "delta": delta,
                "direction": "unchanged" if delta == 0 else "improved" if delta < 0 else "worse",
            }
        )
    return differences
