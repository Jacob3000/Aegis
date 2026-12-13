"""Per-record ingestion validation (DATA_STRATEGY §4).

Schema/shape checks live in the parser; these helpers cover the invariants that
the source archive does not guarantee: timestamps, numeric coercion, known
units and physically plausible ranges. Invalid values are reported to the
quarantine stream — never silently dropped or coerced to a default.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any

# Operational channel units (extend the web `KNOWN_UNITS` set with the units
# present in the Hill of Towie SCADA export).
NORMALISED_UNITS = (
    "%",
    "\u00b0C",
    "mm/s",
    "RPM",
    "MPa",
    "kW",
    "wear_index",
    "mm",
    "bar",
    "Hz",
    "V",
    "A",
    "kWh",
    "h",
    "s",
    "days",
    "ppm",
    "m/s^2",
    "m/s",
    "deg",
    "kVar",
    "kVarh",
    "MW",
    "MWh",
    "MVar",
    "kV",
    "unitless",
)

_UNIT_SET = frozenset(NORMALISED_UNITS)

# Map raw metadata unit spellings to the normalised set.
_UNIT_ALIASES = {
    "": "unitless",
    "1": "unitless",
    "-": "unitless",
    "\ufffdc": "\u00b0C",
    "\u00bac": "\u00b0C",
    "degc": "\u00b0C",
    "c": "\u00b0C",
    "rpm": "RPM",
    "second": "s",
    "seconds": "s",
    "sec": "s",
    "hr": "h",
    "hrs": "h",
    "hours": "h",
    "hour": "h",
}

# Plausible operational ranges per unit. Values outside these are quarantined
# (DATA_STRATEGY §4: unit and physically plausible range). Ranges are
# deliberately wide — they catch corrupt/placeholder values, not outliers.
RANGE_BY_UNIT = {
    "\u00b0C": (-60.0, 250.0),
    "bar": (-5.0, 500.0),
    "kW": (-10000.0, 10000.0),
    "kVar": (-10000.0, 10000.0),
    "V": (0.0, 2000.0),
    "A": (0.0, 5000.0),
    "Hz": (0.0, 70.0),
    "RPM": (0.0, 5000.0),
    "m/s": (0.0, 80.0),
    "deg": (-360.0, 360.0),
    "s": (0.0, 86400.0),
    "unitless": (-1.0e6, 1.0e6),
}


class ValidationError(ValueError):
    """A single field failed ingestion validation."""


def normalise_unit(raw: str) -> str:
    text = (raw or "").strip()
    lowered = text.lower()
    if text in _UNIT_SET:
        return text
    if lowered in _UNIT_ALIASES:
        return _UNIT_ALIASES[lowered]
    if text in _UNIT_ALIASES:
        return _UNIT_ALIASES[text]
    # Unknown units are preserved verbatim so lineage is not lost.
    return text if text else "unitless"


def is_known_unit(unit: str) -> bool:
    return unit in _UNIT_SET


def parse_timestamp(value: Any) -> int:
    """Parse an event timestamp to UTC Unix milliseconds.

    The Hill of Towie 2024 tables are timezone-naive and are interpreted as
    UTC (project decision); `ShutdownDuration` carries an explicit ``+00:00``.
    """

    if isinstance(value, (int, float)):
        if not math.isfinite(value) or value <= 0:
            raise ValidationError("timestamp must be a positive number")
        return int(value)
    text = str(value or "").strip()
    if not text:
        raise ValidationError("timestamp is empty")
    candidate = text.replace("Z", "+00:00")
    parsed: datetime
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError:
        parsed = datetime.strptime(text, "%Y-%m-%d %H:%M:%S")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    else:
        parsed = parsed.astimezone(timezone.utc)
    millis = int(parsed.timestamp() * 1000)
    if millis <= 0:
        raise ValidationError("timestamp must be after the Unix epoch")
    return millis


def parse_float(value: Any) -> float:
    text = str(value if value is not None else "").strip()
    if text == "":
        raise ValidationError("value is empty")
    try:
        number = float(text)
    except (TypeError, ValueError):
        raise ValidationError("value is not numeric")
    if not math.isfinite(number):
        raise ValidationError("value is not finite")
    return number


def check_range(value: float, unit: str) -> None:
    bounds = RANGE_BY_UNIT.get(unit)
    if bounds is None:
        return
    low, high = bounds
    if value < low or value > high:
        raise ValidationError(
            f"value {value} outside plausible range [{low}, {high}] for unit {unit}"
        )


def floor_to_hour(timestamp_ms: int) -> int:
    return (timestamp_ms // 3_600_000) * 3_600_000


def floor_to_day(timestamp_ms: int) -> int:
    return (timestamp_ms // 86_400_000) * 86_400_000


def quality_for_sample_count(count: int, expected: int = 6) -> str:
    """Quality from how many 10-minute samples contributed to the aggregate."""

    if count >= expected:
        return "high"
    if count >= max(1, expected // 2):
        return "medium"
    if count >= 1:
        return "low"
    return "unavailable"
