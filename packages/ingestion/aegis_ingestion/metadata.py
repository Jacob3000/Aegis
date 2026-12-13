"""Parse the Hill of Towie metadata files into the ingestion registry.

The metadata directory is the authoritative source for the asset registry, the
field (manufacturer name -> description/unit) dictionary, the alarm dictionary
and the AeroUp maintenance windows. Units are normalised here so downstream
model code never sees encoding-dependent spellings (the degree symbol is
Windows-1252, not UTF-8).
"""

from __future__ import annotations

import csv
import hashlib
import io
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .validate import ValidationError, normalise_unit

TURBINE_METADATA = "Hill_of_Towie_turbine_metadata.csv"
TURBINE_FIELDS = "Hill_of_Towie_turbine_fields_description.csv"
GRID_FIELDS = "Hill_of_Towie_grid_fields_description.csv"
TABLE_DESCRIPTIONS = "Hill_of_Towie_tables_description.csv"
ALARM_DESCRIPTIONS = "Hill_of_Towie_alarms_description.csv"
AEROUP_DATES = "Hill_of_Towie_AeroUp_install_dates.csv"

_REQUIRED = (
    TURBINE_METADATA,
    TURBINE_FIELDS,
    GRID_FIELDS,
    TABLE_DESCRIPTIONS,
    ALARM_DESCRIPTIONS,
    AEROUP_DATES,
)


def detect_encoding(sample: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8"):
        try:
            sample.decode(encoding)
            return encoding
        except UnicodeDecodeError:
            continue
    return "cp1252"


def read_csv_text(text: str) -> List[Dict[str, str]]:
    reader = csv.DictReader(io.StringIO(text, newline=""))
    rows: List[Dict[str, str]] = []
    for raw in reader:
        cleaned: Dict[str, str] = {}
        for key, value in raw.items():
            if key is None:
                continue
            clean_key = key.lstrip("\ufeff").strip()
            cleaned[clean_key] = (value or "").strip()
        rows.append(cleaned)
    return rows


def read_csv_path(path: Path) -> Tuple[List[Dict[str, str]], str]:
    data = path.read_bytes()
    encoding = detect_encoding(data[:65536])
    text = data.decode(encoding)
    return read_csv_text(text), encoding


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _parse_date(value: str) -> int:
    text = value.strip()
    if not text:
        raise ValidationError("date is empty")
    parsed = datetime.strptime(text, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    return int(parsed.timestamp() * 1000)


def _float(value: str, default: Optional[float] = None) -> Optional[float]:
    text = (value or "").strip()
    if text == "":
        return default
    try:
        return float(text)
    except ValueError:
        return default


def _station(value: str) -> str:
    text = (value or "").strip()
    if text.endswith(".0"):
        text = text[:-2]
    return text


def load_assets(rows: List[Dict[str, str]]) -> Dict[str, Dict[str, Any]]:
    assets: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        station_id = _station(row.get("Station ID", ""))
        name = (row.get("Turbine Name") or "").strip()
        if not station_id or not name:
            continue
        commercial = row.get("Commercial Operations Date", "")
        assets[station_id] = {
            "externalId": name,
            "stationId": station_id,
            "name": name,
            "assetType": "Wind Turbine",
            "manufacturer": (row.get("Manufacturer") or "").strip(),
            "model": (row.get("Model") or "").strip(),
            "ratedPowerKw": _float(row.get("Rated power (kW)", "")),
            "hubHeightM": _float(row.get("Hub Height (m)", "")),
            "rotorDiameterM": _float(row.get("Rotor Diameter (m)", "")),
            "latitude": _float(row.get("Latitude", "")),
            "longitude": _float(row.get("Longitude", "")),
            "country": (row.get("Country") or "").strip(),
            "windFarm": (row.get("Wind Farm") or "").strip(),
            "commercialOperationsAt": _parse_date(commercial) if commercial else None,
            "sourceType": "Operational",
        }
    return assets


def load_field_catalog(
    rows: List[Dict[str, str]],
) -> Dict[str, Dict[str, str]]:
    catalog: Dict[str, Dict[str, str]] = {}
    for row in rows:
        manufacturer = (row.get("Manufacturer Name") or "").strip()
        if not manufacturer:
            continue
        catalog[manufacturer] = {
            "description": (row.get("Field Description") or "").strip(),
            "unit": normalise_unit(row.get("Unit", "")),
            "table": (row.get("Table") or "").strip(),
        }
    return catalog


def load_alarms(rows: List[Dict[str, str]]) -> Dict[str, Dict[str, Any]]:
    alarms: Dict[str, Dict[str, Any]] = {}
    for row in rows:
        code = (row.get("Alarm Code") or "").strip()
        if not code:
            continue
        stopping = (row.get("Stopping") or "").strip() == "1"
        alarms[code] = {
            "description": (row.get("Description") or "").strip(),
            "stopping": stopping,
        }
    return alarms


def load_aeroup(rows: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    windows: List[Dict[str, Any]] = []
    for row in rows:
        turbine = (row.get("Turbine") or "").strip()
        start = (row.get("First date of AeroUp works") or "").strip()
        end = (row.get("Last date of AeroUp works") or "").strip()
        if not turbine or not start:
            continue
        try:
            start_ms = _parse_date(start)
            end_ms = _parse_date(end) if end else None
        except ValidationError:
            continue
        windows.append(
            {
                "externalAssetId": turbine,
                "kind": "AeroUp",
                "startedAt": start_ms,
                "completedAt": end_ms,
                "status": "completed" if end_ms else "in_progress",
            }
        )
    windows.sort(key=lambda item: (item["externalAssetId"], item["startedAt"]))
    return windows


def load_table_descriptions(rows: List[Dict[str, str]]) -> Dict[str, str]:
    descriptions: Dict[str, str] = {}
    for row in rows:
        name = (row.get("Name") or "").strip()
        if name:
            descriptions[name] = (row.get("Description") or "").strip()
    return descriptions


def load_metadata(metadata_dir: Path) -> Dict[str, Any]:
    metadata_dir = Path(metadata_dir)
    missing = [name for name in _REQUIRED if not (metadata_dir / name).is_file()]
    if missing:
        raise FileNotFoundError(
            f"Metadata directory is missing required files: {', '.join(missing)}"
        )

    file_hashes: Dict[str, str] = {}
    parsed: Dict[str, List[Dict[str, str]]] = {}
    encodings: Dict[str, str] = {}
    for name in _REQUIRED:
        path = metadata_dir / name
        rows, encoding = read_csv_path(path)
        parsed[name] = rows
        encodings[name] = encoding
        file_hashes[name] = sha256_file(path)

    assets = load_assets(parsed[TURBINE_METADATA])
    if not assets:
        raise ValueError("Turbine metadata produced an empty asset registry")

    catalog = load_field_catalog(parsed[TURBINE_FIELDS])
    catalog.update(load_field_catalog(parsed[GRID_FIELDS]))

    return {
        "assets": assets,
        "fieldCatalog": catalog,
        "alarms": load_alarms(parsed[ALARM_DESCRIPTIONS]),
        "aeroup": load_aeroup(parsed[AEROUP_DATES]),
        "tableDescriptions": load_table_descriptions(parsed[TABLE_DESCRIPTIONS]),
        "metadataHashes": file_hashes,
        "metadataEncodings": encodings,
        "metadataDir": str(metadata_dir),
    }


def now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


__all__ = [
    "AEROUP_DATES",
    "ALARM_DESCRIPTIONS",
    "GRID_FIELDS",
    "TABLE_DESCRIPTIONS",
    "TURBINE_FIELDS",
    "TURBINE_METADATA",
    "detect_encoding",
    "load_metadata",
    "now_ms",
    "read_csv_path",
    "read_csv_text",
    "sha256_file",
]
