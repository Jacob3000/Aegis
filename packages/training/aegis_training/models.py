"""Deterministic stdlib baseline and candidate models.

No network dependency and no framework coupling: the candidate is a pinned
L2-regularised linear model so a clean Python 3.9 environment can reproduce a
run. Framework candidates can be added behind the same predict contract.
"""

from __future__ import annotations

import math
from typing import Sequence


def fit_persistence(points: Sequence[tuple[float, float]]) -> dict:
    if not points:
        raise ValueError("Persistence requires at least one point")
    ordered = sorted(points, key=lambda point: point[0])
    last_x, last_y = ordered[-1]
    return {
        "kind": "persistence",
        "lastX": last_x,
        "lastY": last_y,
        "trainingPoints": len(ordered),
    }


def fit_linear_trend(points: Sequence[tuple[float, float]]) -> dict:
    if not points:
        raise ValueError("Linear trend requires at least one point")
    count = len(points)
    mean_x = sum(x for x, _ in points) / count
    mean_y = sum(y for _, y in points) / count
    numerator = sum((x - mean_x) * (y - mean_y) for x, y in points)
    denominator = sum((x - mean_x) ** 2 for x, _ in points)
    slope = 0.0 if denominator == 0 else numerator / denominator
    return {
        "kind": "linear_trend",
        "intercept": mean_y - slope * mean_x,
        "slope": slope,
        "trainingPoints": count,
    }


def predict_linear(model: dict, x: float) -> float:
    if not math.isfinite(x):
        raise ValueError("Prediction x must be finite")
    if model["kind"] == "persistence":
        return float(model["lastY"])
    return float(model["intercept"]) + float(model["slope"]) * x


def _solve(matrix: list[list[float]], vector: list[float]) -> list[float]:
    size = len(vector)
    augmented = [list(row) + [vector[index]] for index, row in enumerate(matrix)]
    for column in range(size):
        pivot = max(range(column, size), key=lambda row: abs(augmented[row][column]))
        if abs(augmented[pivot][column]) < 1e-12:
            raise ValueError("Singular matrix — check feature collinearity")
        augmented[column], augmented[pivot] = augmented[pivot], augmented[column]
        pivot_value = augmented[column][column]
        for row in range(column + 1, size):
            factor = augmented[row][column] / pivot_value
            if factor == 0:
                continue
            for index in range(column, size + 1):
                augmented[row][index] -= factor * augmented[column][index]
    solution = [0.0] * size
    for row in range(size - 1, -1, -1):
        total = augmented[row][size] - sum(
            augmented[row][index] * solution[index] for index in range(row + 1, size)
        )
        solution[row] = total / augmented[row][row]
    return solution


def fit_ridge(
    rows: Sequence[Sequence[float]], targets: Sequence[float], *, l2: float = 0.01
) -> dict:
    """Fit y = b0 + Xb using standardised training features and L2 penalty."""

    if not rows or len(rows) != len(targets):
        raise ValueError("Ridge fit requires matching non-empty rows and targets")
    width = len(rows[0])
    if width == 0 or any(len(row) != width for row in rows):
        raise ValueError("All ridge rows must have the same non-zero width")
    if l2 < 0:
        raise ValueError("l2 must be non-negative")

    means = [sum(row[index] for row in rows) / len(rows) for index in range(width)]
    stds = [
        math.sqrt(sum((row[index] - means[index]) ** 2 for row in rows) / len(rows))
        for index in range(width)
    ]
    safe_stds = [std if std > 1e-12 else 1.0 for std in stds]
    scaled = [
        [(row[index] - means[index]) / safe_stds[index] for index in range(width)]
        for row in rows
    ]

    matrix = [[0.0] * width for _ in range(width)]
    vector = [0.0] * width
    for row, target in zip(scaled, targets):
        for i in range(width):
            vector[i] += row[i] * target
            for j in range(width):
                matrix[i][j] += row[i] * row[j]
    for index in range(width):
        matrix[index][index] += l2
    coefficients = _solve(matrix, vector)
    return {
        "kind": "ridge",
        "means": means,
        "stds": safe_stds,
        "coefficients": coefficients,
        "intercept": sum(targets) / len(targets),
        "trainingPoints": len(rows),
        "l2": l2,
    }


def predict_ridge(model: dict, row: Sequence[float]) -> float:
    if len(row) != len(model["means"]):
        raise ValueError("Prediction row width does not match the fitted model")
    scaled = [
        (value - model["means"][index]) / model["stds"][index]
        for index, value in enumerate(row)
    ]
    return float(
        model["intercept"]
        + sum(coefficient * value for coefficient, value in zip(model["coefficients"], scaled))
    )
