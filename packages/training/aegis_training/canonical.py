"""Deterministic canonical JSON and checksums matching @aegis/core.

The TypeScript core (packages/core/src/learning/canonical.ts) sorts object keys
recursively, preserves array order, drops undefined values (Python callers omit
keys instead of passing null) and hashes the resulting JSON string with FNV-1a
over UTF-16 code units. Replicating it here lets an offline Python run prove the
exact dataset snapshot it consumed.
"""

from __future__ import annotations

import json
import math
import struct
from typing import Any

FNV_OFFSET = 0x811C9DC5
FNV_PRIME = 0x01000193


def _canonicalise(value: Any) -> Any:
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("Cannot canonicalise a non-finite number")
        return value
    if isinstance(value, (list, tuple)):
        return [_canonicalise(entry) for entry in value]
    if isinstance(value, dict):
        return {
            key: _canonicalise(item)
            for key, item in sorted(value.items(), key=lambda pair: str(pair[0]))
        }
    raise TypeError(f"Unsupported canonicalisation type: {type(value).__name__}")


def _json_string(value: Any) -> str:
    encoded = json.dumps(
        _canonicalise(value),
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    )
    out: list[str] = []
    index = 0
    while index < len(encoded):
        char = encoded[index]
        code = ord(char)
        if 0xD800 <= code <= 0xDBFF and index + 1 < len(encoded):
            following = ord(encoded[index + 1])
            if 0xDC00 <= following <= 0xDFFF:
                out.append(char)
                out.append(encoded[index + 1])
                index += 2
                continue
        if 0xD800 <= code <= 0xDFFF:
            out.append(f"\\u{code:04x}")
        else:
            out.append(char)
        index += 1
    return "".join(out)


def canonical_stringify(value: Any) -> str:
    """JSON.stringify of a recursively key-sorted copy of ``value``."""

    return _json_string(value)


def fnv1a32(text: str) -> str:
    """FNV-1a over UTF-16 code units, rendered as 8 lowercase hex characters."""

    raw = text.encode("utf-16-le", errors="surrogatepass")
    if len(raw) % 2 != 0:
        raise ValueError("UTF-16 encoding produced an odd number of bytes")
    units = struct.unpack(f"<{len(raw) // 2}H", raw)
    hash_value = FNV_OFFSET
    for unit in units:
        hash_value ^= unit
        hash_value = (hash_value * FNV_PRIME) & 0xFFFFFFFF
    return f"{hash_value:08x}"


def content_checksum(value: Any) -> str:
    """Content checksum compatible with the TypeScript core."""

    return f"fnv1a32:{fnv1a32(canonical_stringify(value))}"
