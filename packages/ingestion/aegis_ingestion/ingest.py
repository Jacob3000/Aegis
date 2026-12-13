"""Orchestrate operational dataset ingestion into a governed bundle.

Pipeline (DATA_STRATEGY §3/§4/§7, AI_ML_LEARNING_SPEC §2/§5):
  metadata -> asset registry + field/alarm dictionaries
  source zip -> curated observations + alarm events (validated, quarantined)
  shutdown zip -> daily downtime + label candidates
  AeroUp -> intervention candidates
  everything -> manifest (checksum-matched to @aegis/core), report, checksums
"""

from __future__ import annotations

import hashlib
import zipfile
from datetime import datetime, timezone
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

from ._training import build_dataset_manifest
from .archive import iter_csv_rows, list_members, read_header, sha256_path
from .metadata import load_metadata, now_ms
from .output import JsonlWriter, ensure_dir, write_json
from .tables import (
    TABLE_ID_COLUMN,
    ChannelSpec,
    channels_by_table,
    parse_partition,
    required_tables,
    select_channels,
)
from .validate import (
    ValidationError,
    check_range,
    floor_to_day,
    floor_to_hour,
    parse_float,
    parse_timestamp,
    quality_for_sample_count,
)

SCHEMA_VERSION = "hill-of-towie-operational-v1"
DEFAULT_NAME = "Hill of Towie operational telemetry"
LABEL_DEFINITION = (
    "No confirmed failure or degradation labels. Shutdown-duration and stopping "
    "alarm signals are emitted only as pending label-review candidates."
)
GENERATION_PREFIX = "aegis-operational-ingest-v1"
SHUTDOWN_MEMBER = "ShutdownDuration.csv"
LABEL_MIN_SHUTDOWN_SECONDS = 6 * 3600
# Station ids that are farm/grid-level rather than individual turbines.
FARM_STATION_IDS = {"91"}


@dataclass
class IngestOptions:
    metadata_dir: Path
    zip_path: Path
    out_dir: Path
    shutdown_zip: Optional[Path] = None
    resolution: str = "hourly"
    channel_set: str = "core"
    months: Optional[Set[Tuple[int, int]]] = None
    turbines: Optional[Set[str]] = None
    name: Optional[str] = None
    generated_at: Optional[int] = None
    organisation_id: Optional[str] = None


@dataclass
class IngestResult:
    out_dir: Path
    assets: int
    sensors: int
    observations: int
    alarm_events: int
    shutdown_days: int
    interventions: int
    label_candidates: int
    quarantine: int
    manifest: Dict[str, Any]
    report: Dict[str, Any]


def _record_id(kind: str, *parts: Any) -> str:
    raw = "|".join(str(part) for part in parts)
    return f"{kind}-{hashlib.sha1(raw.encode('utf-8')).hexdigest()[:20]}"


def _station(value: str) -> str:
    text = (value or "").strip()
    if text.endswith(".0"):
        text = text[:-2]
    return text


def _bucket(ts: int, resolution: str) -> int:
    if resolution == "hourly":
        return floor_to_hour(ts)
    if resolution == "daily":
        return floor_to_day(ts)
    raise ValueError('resolution must be "hourly" or "daily"')


class _Stats:
    def __init__(self) -> None:
        self.rows_read = 0
        self.cells_read = 0
        self.missing_cells = 0
        self.observations = 0
        self.out_of_partition = 0
        self.duplicates = 0
        self.conflicting_duplicates = 0
        self.quarantine = 0
        self.quarantine_by_reason: Dict[str, int] = {}
        self.per_table: Dict[str, Dict[str, int]] = {}
        self.obs_per_asset: Dict[str, int] = {}
        self.obs_per_channel: Dict[str, int] = {}
        self.missing_channels: List[str] = []
        self.unmapped_stations: Set[str] = set()

    def bump_reason(self, reason: str) -> None:
        self.quarantine_by_reason[reason] = self.quarantine_by_reason.get(reason, 0) + 1

    def table(self, name: str) -> Dict[str, int]:
        return self.per_table.setdefault(
            name,
            {"rowsRead": 0, "cellsRead": 0, "observations": 0, "quarantined": 0},
        )


def _quarantine(
    writer: JsonlWriter,
    stats: _Stats,
    reason: str,
    source_file: str,
    line: int,
    station: str = "",
    column: str = "",
    raw: Any = None,
    detail: str = "",
    observed_at: Optional[int] = None,
) -> None:
    stats.quarantine += 1
    stats.bump_reason(reason)
    writer.write(
        {
            "reason": reason,
            "sourceFile": source_file,
            "line": line,
            "station": station,
            "column": column,
            "rawValue": "" if raw is None else str(raw),
            "observedAt": observed_at,
            "detail": detail,
        }
    )


def _process_telemetry(
    archive: zipfile.ZipFile,
    filename: str,
    table: str,
    specs: Sequence[ChannelSpec],
    assets: Dict[str, Dict[str, Any]],
    options: IngestOptions,
    stats: _Stats,
    obs_writer: JsonlWriter,
    quarantine_writer: JsonlWriter,
    used: Set[Tuple[str, str]],
    emitted_sensors: Set[Tuple[str, str]],
    seen: Dict[str, float],
    ingest_now: int,
    state: Dict[str, int],
    year: int,
    month: int,
) -> None:
    header = read_header(archive, filename)
    if not header:
        return
    id_column = TABLE_ID_COLUMN.get(table, "StationId")
    if id_column not in header:
        stats.missing_channels.append(f"{filename}: missing id column {id_column}")
        return
    if "TimeStamp" not in header:
        stats.missing_channels.append(f"{filename}: missing TimeStamp column")
        return

    active = [spec for spec in specs if spec.column in header]
    for spec in active:
        used.add((table, spec.column))
    if not active:
        stats.missing_channels.append(f"{filename}: none of the selected channels present")
        return

    table_stats = stats.table(table)
    expected = 6 if options.resolution == "hourly" else 144
    aggregates: Dict[Tuple[str, str, int], List[float]] = {}
    month_start = int(
        datetime(year, month, 1, tzinfo=timezone.utc).timestamp() * 1000
    )
    next_year, next_month = (year + 1, 1) if month == 12 else (year, month + 1)
    month_end = int(
        datetime(next_year, next_month, 1, tzinfo=timezone.utc).timestamp() * 1000
    )

    for line, row in iter_csv_rows(archive, filename):
        stats.rows_read += 1
        table_stats["rowsRead"] += 1
        try:
            observed_at = parse_timestamp(row.get("TimeStamp"))
        except ValidationError as error:
            _quarantine(
                quarantine_writer,
                stats,
                "invalid_timestamp",
                filename,
                line,
                station=_station(row.get(id_column, "")),
                raw=row.get("TimeStamp"),
                detail=str(error),
            )
            continue
        if observed_at < month_start or observed_at >= month_end:
            # Monthly files repeat the first interval of the following month;
            # keep each timestamp with the file that owns its month.
            stats.out_of_partition += 1
            continue

        station = _station(row.get(id_column, ""))
        asset = assets.get(station)
        if asset is None:
            stats.unmapped_stations.add(station)
            _quarantine(
                quarantine_writer,
                stats,
                "unknown_station",
                filename,
                line,
                station=station,
                observed_at=observed_at,
                detail="station id not present in turbine metadata",
            )
            continue
        if options.turbines and asset["externalId"] not in options.turbines:
            continue

        bucket = _bucket(observed_at, options.resolution)
        if observed_at > state["max_observed"]:
            state["max_observed"] = observed_at
        if state["min_observed"] == 0 or observed_at < state["min_observed"]:
            state["min_observed"] = observed_at

        for spec in active:
            stats.cells_read += 1
            table_stats["cellsRead"] += 1
            raw = row.get(spec.column, "")
            if raw is None or str(raw).strip() == "":
                stats.missing_cells += 1
                continue
            try:
                value = parse_float(raw)
                check_range(value, spec.unit)
            except ValidationError as error:
                reason = "non_numeric_value" if "not numeric" in str(error) or "empty" in str(error) else "out_of_plausible_range"
                _quarantine(
                    quarantine_writer,
                    stats,
                    reason,
                    filename,
                    line,
                    station=station,
                    column=spec.column,
                    raw=raw,
                    detail=str(error),
                    observed_at=observed_at,
                )
                continue
            key = (station, spec.column, bucket)
            accumulator = aggregates.get(key)
            if accumulator is None:
                aggregates[key] = [value, 1.0]
            else:
                accumulator[0] += value
                accumulator[1] += 1.0

    latin = list(active)
    by_channel = {spec.column: spec for spec in latin}
    for key in sorted(aggregates):
        station, column, bucket = key
        total, count = aggregates[key]
        spec = by_channel[column]
        record_id = _record_id("obs", station, column, bucket)
        asset = assets[station]
        value = round(total / count, 6)
        previous = seen.get(record_id)
        if previous is not None:
            stats.duplicates += 1
            if abs(previous - value) > 1e-6:
                stats.conflicting_duplicates += 1
                _quarantine(
                    quarantine_writer,
                    stats,
                    "conflicting_duplicate",
                    filename,
                    0,
                    station=station,
                    column=column,
                    raw=value,
                    detail=f"duplicate {record_id} differs from {previous}",
                    observed_at=bucket,
                )
            continue
        seen[record_id] = value
        quality = quality_for_sample_count(int(count), expected)
        obs_writer.write(
            {
                "recordId": record_id,
                "externalAssetId": asset["externalId"],
                "stationId": station,
                "channel": column,
                "description": spec.description,
                "unit": spec.unit,
                "observedAt": bucket,
                "recordedAt": ingest_now,
                "value": value,
                "quality": quality,
                "sampleCount": int(count),
                "sourceTable": table,
                "sourceFile": filename,
                "provenance": {
                    "sourceType": "OnlineSensor",
                    "source": "Hill of Towie SCADA",
                    "sourceReference": f"{options.zip_path.name}::{filename}",
                    "producer": "Siemens SCADA",
                    "independenceGroup": f"{table}:{asset['externalId']}",
                },
            }
        )
        stats.observations += 1
        table_stats["observations"] += 1
        stats.obs_per_asset[asset["externalId"]] = stats.obs_per_asset.get(asset["externalId"], 0) + 1
        stats.obs_per_channel[column] = stats.obs_per_channel.get(column, 0) + 1
        emitted_sensors.add((asset["externalId"], column))


def _process_alarms(
    archive: zipfile.ZipFile,
    filename: str,
    assets: Dict[str, Dict[str, Any]],
    alarms: Dict[str, Dict[str, Any]],
    options: IngestOptions,
    stats: _Stats,
    writer: JsonlWriter,
    farm_writer: JsonlWriter,
    quarantine_writer: JsonlWriter,
    state: Dict[str, int],
) -> None:
    table_stats = stats.table("tblAlarmLog")
    for line, row in iter_csv_rows(archive, filename):
        stats.rows_read += 1
        table_stats["rowsRead"] += 1
        station = _station(row.get("StationNr", ""))
        try:
            time_on = parse_timestamp(row.get("TimeOn"))
        except ValidationError as error:
            _quarantine(
                quarantine_writer,
                stats,
                "invalid_timestamp",
                filename,
                line,
                station=station,
                raw=row.get("TimeOn"),
                detail=str(error),
            )
            continue
        time_off_text = (row.get("TimeOff") or "").strip()
        time_off: Optional[int] = None
        if time_off_text:
            try:
                time_off = parse_timestamp(time_off_text)
            except ValidationError:
                time_off = None
        code = (row.get("Alarmcode") or "").strip()
        meta = alarms.get(code, {})
        duration = None
        if time_off is not None and time_off >= time_on:
            duration = (time_off - time_on) // 1000
        if time_on > state["max_observed"]:
            state["max_observed"] = time_on

        asset = assets.get(station)
        if asset is None and station in FARM_STATION_IDS:
            farm_writer.write(
                {
                    "recordId": _record_id("farmalarm", station, code, time_on),
                    "stationId": station,
                    "alarmCode": code,
                    "description": meta.get("description", ""),
                    "stopping": bool(meta.get("stopping", False)),
                    "timeOn": time_on,
                    "timeOff": time_off,
                    "durationSeconds": duration,
                    "sourceTable": "tblAlarmLog",
                    "sourceFile": filename,
                    "provenance": {
                        "sourceType": "ManualRecord",
                        "source": "Hill of Towie SCADA alarm log",
                        "sourceReference": f"{options.zip_path.name}::{filename}",
                        "producer": "Siemens SCADA",
                        "independenceGroup": f"tblAlarmLog:farm:{station}",
                    },
                }
            )
            state["farm_alarms"] = state.get("farm_alarms", 0) + 1
            continue
        if asset is None:
            stats.unmapped_stations.add(station)
            _quarantine(
                quarantine_writer,
                stats,
                "unknown_station",
                filename,
                line,
                station=station,
                detail="alarm station id not present in turbine metadata",
            )
            continue
        if options.turbines and asset["externalId"] not in options.turbines:
            continue
        writer.write(
            {
                "recordId": _record_id("alarm", station, code, time_on),
                "externalAssetId": asset["externalId"],
                "stationId": station,
                "alarmCode": code,
                "description": meta.get("description", ""),
                "stopping": bool(meta.get("stopping", False)),
                "timeOn": time_on,
                "timeOff": time_off,
                "durationSeconds": duration,
                "sourceTable": "tblAlarmLog",
                "sourceFile": filename,
                "provenance": {
                    "sourceType": "ManualRecord",
                    "source": "Hill of Towie SCADA alarm log",
                    "sourceReference": f"{options.zip_path.name}::{filename}",
                    "producer": "Siemens SCADA",
                    "independenceGroup": f"tblAlarmLog:{asset['externalId']}",
                },
            }
        )
        table_stats["observations"] += 1


def _process_shutdown(
    shutdown_zip: Path,
    assets: Dict[str, Dict[str, Any]],
    options: IngestOptions,
    writer: JsonlWriter,
    state: Dict[str, int],
) -> int:
    by_name = {asset["externalId"]: asset for asset in assets.values()}
    daily: Dict[Tuple[str, int], List[float]] = {}
    with zipfile.ZipFile(shutdown_zip) as archive:
        members = [name for name in list_members(archive) if name.endswith(".csv")]
        if not members:
            raise FileNotFoundError("shutdown zip contains no CSV")
        member = SHUTDOWN_MEMBER if SHUTDOWN_MEMBER in members else members[0]
        for _line, row in iter_csv_rows(archive, member):
            name = (row.get("TurbineName") or "").strip()
            asset = by_name.get(name)
            if asset is None:
                continue
            if options.turbines and name not in options.turbines:
                continue
            try:
                observed_at = parse_timestamp(row.get("TimeStamp_StartFormat"))
                seconds = parse_float(row.get("ShutdownDuration"))
            except ValidationError:
                continue
            if observed_at > state["max_observed"]:
                state["max_observed"] = observed_at
            day = floor_to_day(observed_at)
            accumulator = daily.get((name, day))
            if accumulator is None:
                daily[(name, day)] = [seconds, 1.0]
            else:
                accumulator[0] += seconds
                accumulator[1] += 1.0

    count = 0
    for (name, day), (total_seconds, intervals) in sorted(daily.items()):
        seconds = int(round(total_seconds))
        writer.write(
            {
                "recordId": _record_id("shutdown", name, day),
                "externalAssetId": name,
                "dayStart": day,
                "durationSeconds": seconds,
                "durationHours": round(seconds / 3600.0, 4),
                "intervals": int(intervals),
                "fullDayShutdown": seconds >= 86_400,
                "sourceTable": "ShutdownDuration",
                "sourceFile": SHUTDOWN_MEMBER,
                "provenance": {
                    "sourceType": "Derived",
                    "source": "Hill of Towie ShutdownDuration",
                    "sourceReference": f"{shutdown_zip.name}::{SHUTDOWN_MEMBER}",
                    "producer": "Siemens SCADA",
                    "independenceGroup": f"ShutdownDuration:{name}",
                },
            }
        )
        count += 1
    return count


def _label_candidates(
    shutdown_records: Sequence[Dict[str, Any]],
    alarm_records: Sequence[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    candidates: List[Dict[str, Any]] = []
    for record in shutdown_records:
        if record["durationSeconds"] < LABEL_MIN_SHUTDOWN_SECONDS:
            continue
        hours = record["durationSeconds"] / 3600.0
        confidence = min(0.9, 0.5 + hours / 48.0)
        candidates.append(
            {
                "recordRef": record["recordId"],
                "externalAssetId": record["externalAssetId"],
                "proposedLabel": "extended_shutdown",
                "confidence": round(confidence, 3),
                "rationale": (
                    f"Turbine recorded {hours:.1f} h of shutdown on "
                    f"{record['dayStart']} (>= {LABEL_MIN_SHUTDOWN_SECONDS // 3600} h threshold)."
                ),
                "status": "pending",
                "source": "ShutdownDuration",
            }
        )
    for record in alarm_records:
        if not record["stopping"]:
            continue
        duration = record["durationSeconds"] or 0
        if duration < 3600:
            continue
        candidates.append(
            {
                "recordRef": record["recordId"],
                "externalAssetId": record["externalAssetId"],
                "proposedLabel": "stopping_alarm_episode",
                "confidence": 0.5,
                "rationale": (
                    f"Stopping alarm {record['alarmCode']} ({record['description']}) "
                    f"active for {duration / 3600.0:.1f} h."
                ),
                "status": "pending",
                "source": "tblAlarmLog",
            }
        )
    return candidates


def _write_event_bundle(
    records: Sequence[Dict[str, Any]], path: Path
) -> int:
    with JsonlWriter(path) as writer:
        for record in records:
            writer.write(record)
    return len(records)


def _quality_checks(stats: _Stats, feature_count: int) -> List[Dict[str, str]]:
    checks: List[Dict[str, str]] = []
    checks.append(
        {
            "kind": "schema",
            "status": "warn" if stats.quarantine else "pass",
            "detail": (
                f"{stats.quarantine} cell/row rejection(s); see quarantine.jsonl"
                if stats.quarantine
                else "All parsed rows matched the expected schema"
            ),
        }
    )
    checks.append(
        {
            "kind": "missingness",
            "status": "warn" if stats.missing_cells else "pass",
            "detail": (
                f"{stats.missing_cells} empty selected-cell(s) skipped (not coerced)"
                if stats.missing_cells
                else "No empty selected cells"
            ),
        }
    )
    checks.append(
        {
            "kind": "duplicates",
            "status": (
                "fail"
                if stats.conflicting_duplicates
                else "warn"
                if stats.duplicates
                else "pass"
            ),
            "detail": (
                f"{stats.duplicates} duplicate record id(s) deduplicated "
                f"({stats.conflicting_duplicates} conflicting)"
                if stats.duplicates
                else "No duplicate record ids"
            ),
        }
    )
    checks.append(
        {
            "kind": "unit_range",
            "status": "fail" if stats.quarantine_by_reason.get("out_of_plausible_range") else "pass",
            "detail": (
                f"{stats.quarantine_by_reason.get('out_of_plausible_range', 0)} out-of-range value(s)"
                if stats.quarantine_by_reason.get("out_of_plausible_range")
                else "All values within documented plausible ranges"
            ),
        }
    )
    checks.append(
        {
            "kind": "leakage",
            "status": "pass",
            "detail": "Manifest uses an asset split (groupBy externalAssetId); no turbine crosses the split",
        }
    )
    checks.append(
        {
            "kind": "label",
            "status": "warn",
            "detail": (
                "No confirmed labels; shutdown/stopping-alarm candidates are pending review"
            ),
        }
    )
    if feature_count == 0:
        checks.append(
            {
                "kind": "schema",
                "status": "fail",
                "detail": "No curated channels were found in the source archive",
            }
        )
    return checks


def _overall_status(checks: Sequence[Dict[str, str]]) -> str:
    statuses = {check["status"] for check in checks}
    if "fail" in statuses:
        return "fail"
    if "warn" in statuses:
        return "warn"
    return "pass"


def ingest(options: IngestOptions) -> IngestResult:
    metadata = load_metadata(options.metadata_dir)
    assets: Dict[str, Dict[str, Any]] = metadata["assets"]
    catalog: Dict[str, Dict[str, str]] = metadata["fieldCatalog"]
    selected = select_channels(catalog, options.channel_set)
    if not selected:
        raise ValueError("No documented channels matched the requested channel set")
    grouped = channels_by_table(selected)
    wanted_tables = required_tables(selected)

    out_dir = ensure_dir(options.out_dir)
    ingest_now = now_ms()
    zip_name = options.zip_path.name
    state = {"max_observed": 0, "min_observed": 0}

    with zipfile.ZipFile(options.zip_path) as archive:
        members = list_members(archive)
        inventory = []
        for name in members:
            info = archive.getinfo(name)
            partition = parse_partition(name)
            inventory.append(
                {
                    "name": name,
                    "size": info.file_size,
                    "crc32": f"{info.CRC:08x}",
                    "table": partition["table"] if partition else None,
                    "year": partition["year"] if partition else None,
                    "month": partition["month"] if partition else None,
                }
            )

        stats = _Stats()
        used: Set[Tuple[str, str]] = set()
        emitted_sensors: Set[Tuple[str, str]] = set()
        seen: Dict[str, float] = {}
        alarm_records: List[Dict[str, Any]] = []
        processed_sources: Set[str] = set()

        with JsonlWriter(out_dir / "observations.jsonl") as obs_writer, JsonlWriter(
            out_dir / "quarantine.jsonl"
        ) as quarantine_writer:
            with JsonlWriter(out_dir / "alarm_events.jsonl") as alarm_writer, JsonlWriter(
                out_dir / "farm_alarm_events.jsonl"
            ) as farm_writer:
                for name in members:
                    partition = parse_partition(name)
                    if partition is None:
                        continue
                    table = str(partition["table"])
                    year = int(partition["year"])
                    month = int(partition["month"])
                    if options.months and (year, month) not in options.months:
                        continue

                    if table in wanted_tables and table in grouped:
                        _process_telemetry(
                            archive,
                            name,
                            table,
                            grouped[table],
                            assets,
                            options,
                            stats,
                            obs_writer,
                            quarantine_writer,
                            used,
                            emitted_sensors,
                            seen,
                            ingest_now,
                            state,
                            year,
                            month,
                        )
                        processed_sources.add(f"{zip_name}::{name}")
                    elif table == "tblAlarmLog":
                        _process_alarms(
                            archive,
                            name,
                            assets,
                            metadata["alarms"],
                            options,
                            stats,
                            alarm_writer,
                            farm_writer,
                            quarantine_writer,
                            state,
                        )
                        processed_sources.add(f"{zip_name}::{name}")

        # Alarm events are small enough to re-read from disk for label
        # candidates; read them back into memory only after they are written.
        alarm_records = _read_jsonl(out_dir / "alarm_events.jsonl")

    # Assets and sensors (registry is written even for assets without reads).
    selected_specs = {spec.column: spec for spec in selected}
    asset_records: List[Dict[str, Any]] = []
    for station in sorted(assets, key=lambda key: assets[key]["externalId"]):
        asset = assets[station]
        if options.turbines and asset["externalId"] not in options.turbines:
            continue
        asset_records.append(asset)
    _write_event_bundle(asset_records, out_dir / "assets.jsonl")

    sensor_records: List[Dict[str, Any]] = []
    for external_id, column in sorted(emitted_sensors):
        spec = selected_specs.get(column)
        if spec is None:
            continue
        sensor_records.append(
            {
                "externalAssetId": external_id,
                "channel": column,
                "description": spec.description,
                "unit": spec.unit,
                "sourceTable": spec.table,
            }
        )
    _write_event_bundle(sensor_records, out_dir / "sensors.jsonl")

    shutdown_records: List[Dict[str, Any]] = []
    if options.shutdown_zip is not None:
        with JsonlWriter(out_dir / "shutdown_daily.jsonl") as shutdown_writer:
            _process_shutdown(
                options.shutdown_zip, assets, options, shutdown_writer, state
            )
        shutdown_records = _read_jsonl(out_dir / "shutdown_daily.jsonl")
        processed_sources.add(
            f"{options.shutdown_zip.name}::{SHUTDOWN_MEMBER}"
        )

    intervention_records = [
        record
        for record in metadata["aeroup"]
        if not options.turbines or record["externalAssetId"] in options.turbines
    ]
    _write_event_bundle(intervention_records, out_dir / "interventions.jsonl")

    candidates = _label_candidates(shutdown_records, alarm_records)
    _write_event_bundle(candidates, out_dir / "label_candidates.jsonl")

    if stats.observations == 0:
        raise ValueError(
            "No curated observations were produced — check the month filter, "
            "turbine filter and channel set"
        )

    feature_schema = sorted({column for _table, column in used})
    missing = sorted(
        column
        for column in selected_specs
        if column not in feature_schema
    )
    checks = _quality_checks(stats, len(feature_schema))
    write_json(
        out_dir / "quality_checks.json",
        {
            "checks": checks,
            "status": _overall_status(checks),
        },
    )

    resolved_name = options.name or (
        f"{DEFAULT_NAME} ({options.channel_set}/{options.resolution})"
    )
    split = {
        "kind": "asset",
        "groupBy": "externalAssetId",
        "description": (
            "Hold out whole turbines so correlated 10-minute reads never cross "
            "the split (DATA_STRATEGY §7)"
        ),
    }
    source_versions = [
        f"{zip_name}:sha256:{sha256_path(options.zip_path)}",
    ]
    if options.shutdown_zip is not None:
        source_versions.append(
            f"{options.shutdown_zip.name}:sha256:{sha256_path(options.shutdown_zip)}"
        )
    for name, digest in sorted(metadata["metadataHashes"].items()):
        source_versions.append(f"metadata/{name}:sha256:{digest}")

    limitations = [
        "Operational SCADA from a single UK wind farm (Hill of Towie); the 2024 export covers January–August only",
        "No confirmed failure or degradation labels; shutdown/alarm signals are pending label review",
        f"Curated documented channel subset at {options.resolution} resolution; the full-fidelity archive is the source zip",
        "2024 table timestamps are timezone-naive and interpreted as UTC by project decision",
        "No vibration/acceleration channel exists in this source; feature schema differs from the simulation baseline",
    ]
    generated_at = options.generated_at or state["max_observed"] or ingest_now
    manifest = build_dataset_manifest(
        name=resolved_name,
        data_role="operational",
        schema_version=SCHEMA_VERSION,
        label_definition=LABEL_DEFINITION,
        source_records=sorted(processed_sources),
        source_domain="Operational",
        source_versions=source_versions,
        feature_schema=feature_schema,
        row_count=stats.observations,
        generation_method=f"{GENERATION_PREFIX}:{options.resolution}:{options.channel_set}",
        generated_at=generated_at,
        split=split,
        limitations=limitations,
    )
    dataset_input = {
        "name": resolved_name,
        "dataRole": "operational",
        "schemaVersion": SCHEMA_VERSION,
        "labelDefinition": LABEL_DEFINITION,
        "sourceRecords": sorted(processed_sources),
        "sourceDomain": "Operational",
        "sourceVersions": source_versions,
        "featureSchema": feature_schema,
        "rowCount": stats.observations,
        "generationMethod": f"{GENERATION_PREFIX}:{options.resolution}:{options.channel_set}",
        "generatedAt": generated_at,
        "split": split,
        "limitations": limitations,
        "organisationId": options.organisation_id,
        "manifest": manifest,
    }
    write_json(out_dir / "dataset_manifest.json", manifest)
    write_json(out_dir / "dataset_input.json", dataset_input)

    report = {
        "source": {
            "zip": str(options.zip_path),
            "shutdownZip": str(options.shutdown_zip) if options.shutdown_zip else None,
            "metadataDir": str(options.metadata_dir),
        },
        "options": {
            "resolution": options.resolution,
            "channelSet": options.channel_set,
            "months": sorted(options.months) if options.months else "all",
            "turbines": sorted(options.turbines) if options.turbines else "all",
        },
        "assets": len(asset_records),
        "sensors": len(sensor_records),
        "observations": stats.observations,
        "alarmEvents": len(alarm_records),
        "farmAlarmEvents": state.get("farm_alarms", 0),
        "shutdownDays": len(shutdown_records),
        "interventions": len(intervention_records),
        "labelCandidates": len(candidates),
        "rowsRead": stats.rows_read,
        "cellsRead": stats.cells_read,
        "missingCells": stats.missing_cells,
        "outOfPartition": stats.out_of_partition,
        "duplicates": stats.duplicates,
        "conflictingDuplicates": stats.conflicting_duplicates,
        "quarantine": stats.quarantine,
        "quarantineByReason": stats.quarantine_by_reason,
        "unmappedStations": sorted(stats.unmapped_stations),
        "missingChannels": missing,
        "missingChannelFiles": stats.missing_channels,
        "featureSchema": feature_schema,
        "observationsPerAsset": stats.obs_per_asset,
        "observationsPerChannel": stats.obs_per_channel,
        "perTable": stats.per_table,
        "observedWindow": {
            "from": state["min_observed"] or None,
            "maxObserved": state["max_observed"] or None,
        },
        "qualityStatus": _overall_status(checks),
        "manifestChecksum": manifest["checksum"],
        "inventory": inventory,
    }
    write_json(out_dir / "report.json", report)

    checksums = {
        "inputs": {
            zip_name: sha256_path(options.zip_path),
            **(
                {options.shutdown_zip.name: sha256_path(options.shutdown_zip)}
                if options.shutdown_zip is not None
                else {}
            ),
            **{
                f"metadata/{name}": digest
                for name, digest in sorted(metadata["metadataHashes"].items())
            },
        },
        "outputs": {},
    }
    for path in sorted(out_dir.glob("*")):
        if path.is_file() and path.name != "checksums.json":
            checksums["outputs"][path.name] = sha256_path(path)
    write_json(out_dir / "checksums.json", checksums)

    return IngestResult(
        out_dir=out_dir,
        assets=len(asset_records),
        sensors=len(sensor_records),
        observations=stats.observations,
        alarm_events=len(alarm_records),
        shutdown_days=len(shutdown_records),
        interventions=len(intervention_records),
        label_candidates=len(candidates),
        quarantine=stats.quarantine,
        manifest=manifest,
        report=report,
    )


def _read_jsonl(path: Path) -> List[Dict[str, Any]]:
    import json

    path = Path(path)
    if not path.exists():
        return []
    records: List[Dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            records.append(json.loads(line))
    return records


__all__ = [
    "DEFAULT_NAME",
    "LABEL_DEFINITION",
    "IngestOptions",
    "IngestResult",
    "SCHEMA_VERSION",
    "ingest",
]
