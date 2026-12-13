"""Bridge to the sibling `aegis_training` package.

Dataset manifests and content checksums must agree byte-for-byte with
`packages/core` (via `aegis_training.canonical` / `aegis_training.manifest`).
Rather than duplicate that hashing logic, the ingestion package re-uses the
training implementation. In the monorepo the sibling package is not installed,
so it is added to `sys.path` on first import; when both packages are installed
normally this is a no-op.
"""

from __future__ import annotations

import sys
from pathlib import Path


def _ensure_training_on_path() -> None:
    packages_dir = Path(__file__).resolve().parents[2]
    candidate = packages_dir / "training"
    if (candidate / "aegis_training").is_dir() and str(candidate) not in sys.path:
        sys.path.insert(0, str(candidate))


_ensure_training_on_path()

from aegis_training.canonical import content_checksum, fnv1a32  # noqa: E402
from aegis_training.manifest import (  # noqa: E402
    DATA_DOMAINS,
    DATASET_ROLES,
    SplitStrategy,
    build_dataset_manifest,
    validate_split_strategy,
)

__all__ = [
    "DATA_DOMAINS",
    "DATASET_ROLES",
    "SplitStrategy",
    "build_dataset_manifest",
    "content_checksum",
    "fnv1a32",
    "validate_split_strategy",
]
