"""Manifest and split validation matching @aegis/core learning manifest.

Splits are leakage-safe by construction: only asset/grouped/temporal splits are
representable. A random row-level split is rejected.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Literal

from .canonical import content_checksum

DataDomain = Literal["Operational", "Simulation", "Research"]
DatasetRole = Literal["training", "validation", "test", "operational"]
DATA_DOMAINS = ("Operational", "Simulation", "Research")
DATASET_ROLES = ("training", "validation", "test", "operational")


@dataclass(frozen=True)
class SplitStrategy:
    kind: Literal["asset", "grouped", "temporal"]
    description: str
    group_by: str | None = None
    cutoff: int | None = None

    def to_dict(self) -> dict[str, Any]:
        if self.kind == "temporal":
            return {
                "kind": "temporal",
                "cutoff": self.cutoff,
                "description": self.description,
            }
        return {
            "kind": self.kind,
            "groupBy": self.group_by,
            "description": self.description,
        }

    @staticmethod
    def from_dict(value: dict[str, Any]) -> "SplitStrategy":
        return validate_split_strategy(value)


def _require_non_empty(value: Any, name: str) -> str:
    if not isinstance(value, str) or value.strip() == "":
        raise ValueError(f"{name} must be a non-empty string")
    return value.strip()


def validate_split_strategy(split: Any) -> SplitStrategy:
    if not isinstance(split, dict):
        raise ValueError("A leakage-safe split strategy is required (DATA_STRATEGY §7)")
    kind = split.get("kind")
    description = _require_non_empty(split.get("description"), "split.description")
    if kind in ("asset", "grouped"):
        return SplitStrategy(
            kind=kind,
            group_by=_require_non_empty(split.get("groupBy"), "split.groupBy"),
            description=description,
        )
    if kind == "temporal":
        cutoff = split.get("cutoff")
        if not isinstance(cutoff, (int, float)) or not math.isfinite(cutoff) or cutoff <= 0:
            raise ValueError("split.cutoff must be a positive timestamp for a temporal split")
        return SplitStrategy(kind="temporal", cutoff=int(cutoff), description=description)
    raise ValueError(
        'split.kind must be "asset", "grouped" or "temporal" — random row-level '
        "splits leak correlated observations (DATA_STRATEGY §7)"
    )


def build_dataset_manifest(
    *,
    name: str,
    data_role: DatasetRole,
    schema_version: str,
    label_definition: str,
    source_records: list[str],
    source_domain: DataDomain,
    source_versions: list[str],
    feature_schema: list[str],
    row_count: int,
    generation_method: str,
    generated_at: int,
    split: SplitStrategy | dict[str, Any] | None = None,
    limitations: list[str] | None = None,
) -> dict[str, Any]:
    name = _require_non_empty(name, "name")
    schema_version = _require_non_empty(schema_version, "schemaVersion")
    label_definition = _require_non_empty(label_definition, "labelDefinition")
    generation_method = _require_non_empty(generation_method, "generationMethod")
    if data_role not in DATASET_ROLES:
        raise ValueError(f'Unknown dataRole "{data_role}"')
    if source_domain not in DATA_DOMAINS:
        raise ValueError(f'Unknown sourceDomain "{source_domain}"')
    if not source_records:
        raise ValueError("sourceRecords must not be empty (governed dataset required)")
    if not source_versions:
        raise ValueError("sourceVersions must not be empty — dataset lineage must be traceable")
    if not feature_schema:
        raise ValueError("featureSchema must not be empty")
    if not isinstance(row_count, int) or row_count <= 0:
        raise ValueError("rowCount must be a positive integer")
    if not isinstance(generated_at, (int, float)) or not math.isfinite(generated_at) or generated_at <= 0:
        raise ValueError("generatedAt must be a positive timestamp")

    split_obj = (
        validate_split_strategy(split)
        if isinstance(split, dict)
        else split
    )
    manifest: dict[str, Any] = {
        "sourceDomain": source_domain,
        "sourceVersions": list(source_versions),
        "featureSchema": list(feature_schema),
        "rowCount": row_count,
        "generationMethod": generation_method,
        "generatedAt": int(generated_at),
    }
    if split_obj is not None:
        manifest["split"] = split_obj.to_dict()
    if limitations:
        manifest["limitations"] = list(limitations)

    checksum = content_checksum(
        {
            "name": name,
            "dataRole": data_role,
            "schemaVersion": schema_version,
            "labelDefinition": label_definition,
            "sourceRecords": list(source_records),
            "manifest": manifest,
        }
    )
    manifest["checksum"] = checksum
    return manifest
