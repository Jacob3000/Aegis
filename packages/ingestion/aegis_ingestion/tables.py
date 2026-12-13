"""Source-table layout and curated channel selection (DATA_STRATEGY §9).

The Hill of Towie export is wide (one column per channel/statistic) and one
row per turbine per 10-minute interval. Rather than explode every
``_min/_max/_mean/_stddev`` cell into an observation (hundreds of millions of
rows), ingestion curates a documented condition-monitoring subset at a chosen
time resolution and archives the original zip as the full-fidelity record.
"""

from __future__ import annotations

import re
from typing import Dict, Iterable, List, Optional, Sequence, Set

from .metadata import load_metadata  # re-exported for callers/tests

_PARTITION = re.compile(r"^(?P<table>tbl[A-Za-z0-9]+)_(?P<year>\d{4})_(?P<month>\d{2})\.csv$")

# Column that identifies the turbine for each table family.
TABLE_ID_COLUMN: Dict[str, str] = {
    "tblSCTurbine": "StationId",
    "tblSCTurGrid": "StationId",
    "tblSCTurTemp": "StationId",
    "tblSCTurPress": "StationId",
    "tblSCTurIntern": "StationId",
    "tblSCTurCount": "StationId",
    "tblSCTurDigiIn": "StationId",
    "tblSCTurDigiOut": "StationId",
    "tblSCTurFlag": "StationId",
    "tblDailySummary": "StationId",
    "tblGrid": "Station",
    "tblGridScientific": "Station",
    "tblAlarmLog": "StationNr",
}

# Tables that carry per-turbine telemetry usable for condition monitoring.
TELEMETRY_TABLES: Sequence[str] = (
    "tblSCTurbine",
    "tblSCTurGrid",
    "tblSCTurTemp",
    "tblSCTurPress",
    "tblSCTurIntern",
)

# Core condition-monitoring channels (documented `_mean` columns). Kept small
# so the curated Convex subset stays tractable; `extended` widens it to every
# documented `_mean` channel in the telemetry tables.
CORE_CHANNELS: Sequence[tuple] = (
    ("tblSCTurGrid", "wtc_ActPower_mean"),
    ("tblSCTurGrid", "wtc_GridFreq_mean"),
    ("tblSCTurGrid", "wtc_VoltPhR_mean"),
    ("tblSCTurGrid", "wtc_AmpPhR_mean"),
    ("tblSCTurbine", "wtc_GenRpm_mean"),
    ("tblSCTurbine", "wtc_MainSRpm_mean"),
    ("tblSCTurbine", "wtc_PrWindSp_mean"),
    ("tblSCTurbine", "wtc_AcWindSp_mean"),
    ("tblSCTurTemp", "wtc_GeOilTmp_mean"),
    ("tblSCTurTemp", "wtc_MainBTmp_mean"),
    ("tblSCTurTemp", "wtc_GenBeGTm_mean"),
    ("tblSCTurTemp", "wtc_GenBeRTm_mean"),
    ("tblSCTurTemp", "wtc_AmbieTmp_mean"),
    ("tblSCTurTemp", "wtc_NacelTmp_mean"),
    ("tblSCTurPress", "wtc_GearPres_mean"),
    ("tblSCTurPress", "wtc_BrakPres_mean"),
)


class ChannelSpec:
    __slots__ = ("table", "column", "description", "unit")

    def __init__(self, table: str, column: str, description: str, unit: str) -> None:
        self.table = table
        self.column = column
        self.description = description
        self.unit = unit

    def as_dict(self) -> Dict[str, str]:
        return {
            "table": self.table,
            "column": self.column,
            "description": self.description,
            "unit": self.unit,
        }

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"ChannelSpec({self.table!r}, {self.column!r}, {self.unit!r})"


def parse_partition(filename: str) -> Optional[Dict[str, object]]:
    match = _PARTITION.match(filename)
    if not match:
        return None
    return {
        "table": match.group("table"),
        "year": int(match.group("year")),
        "month": int(match.group("month")),
    }


def _spec_for(
    catalog: Dict[str, Dict[str, str]], table: str, column: str
) -> Optional[ChannelSpec]:
    entry = catalog.get(column)
    if entry is None:
        return None
    if entry.get("table") and entry["table"] != table:
        return None
    return ChannelSpec(
        table=table,
        column=column,
        description=entry.get("description") or column,
        unit=entry.get("unit") or "unitless",
    )


def select_channels(
    catalog: Dict[str, Dict[str, str]], channel_set: str
) -> List[ChannelSpec]:
    """Return documented channel specs for the requested set.

    ``core`` uses the fixed condition-monitoring list; ``extended`` uses every
    documented ``_mean`` column in the telemetry tables.
    """

    if channel_set == "core":
        specs: List[ChannelSpec] = []
        for table, column in CORE_CHANNELS:
            spec = _spec_for(catalog, table, column)
            if spec is not None:
                specs.append(spec)
        return specs
    if channel_set == "extended":
        specs = []
        for column, entry in sorted(catalog.items()):
            table = entry.get("table", "")
            if table not in TELEMETRY_TABLES:
                continue
            if not column.endswith("_mean"):
                continue
            specs.append(
                ChannelSpec(
                    table=table,
                    column=column,
                    description=entry.get("description") or column,
                    unit=entry.get("unit") or "unitless",
                )
            )
        return specs
    raise ValueError(f'Unknown channel set "{channel_set}" (use "core" or "extended")')


def channels_by_table(specs: Iterable[ChannelSpec]) -> Dict[str, List[ChannelSpec]]:
    grouped: Dict[str, List[ChannelSpec]] = {}
    for spec in specs:
        grouped.setdefault(spec.table, []).append(spec)
    for table in grouped:
        grouped[table].sort(key=lambda item: item.column)
    return grouped


def required_tables(specs: Iterable[ChannelSpec]) -> Set[str]:
    return {spec.table for spec in specs}
