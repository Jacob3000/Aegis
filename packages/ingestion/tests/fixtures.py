"""Synthetic fixtures mirroring the Hill of Towie layout for unit tests."""

from __future__ import annotations

import csv
import io
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List

STATIONS = {"T01": "2304510", "T02": "2304511"}

# Core curated channels the fixture provides, keyed by table.
CHANNELS: Dict[str, List[tuple]] = {
    "tblSCTurGrid": [
        ("wtc_ActPower_mean", "Active power", "kW"),
        ("wtc_GridFreq_mean", "Grid frequency", "Hz"),
        ("wtc_VoltPhR_mean", "Voltage Phase R", "V"),
        ("wtc_AmpPhR_mean", "Current Phase R", "A"),
    ],
    "tblSCTurbine": [
        ("wtc_GenRpm_mean", "Generator RPM", "rpm"),
        ("wtc_MainSRpm_mean", "Main shaft RPM", "rpm"),
        ("wtc_PrWindSp_mean", "Wind speed from primary wind sensor", "m/s"),
        ("wtc_AcWindSp_mean", "Wind speed from active wind sensor", "m/s"),
    ],
    "tblSCTurTemp": [
        ("wtc_GeOilTmp_mean", "Gear oil temperature", "\u00b0C"),
        ("wtc_MainBTmp_mean", "Main bearing temperature", "\u00b0C"),
        ("wtc_GenBeGTm_mean", "Generator NDE bearing temperature", "\u00b0C"),
        ("wtc_GenBeRTm_mean", "Generator DE bearing temperature", "\u00b0C"),
        ("wtc_AmbieTmp_mean", "Ambient temperature", "\u00b0C"),
        ("wtc_NacelTmp_mean", "Nacelle temperature", "\u00b0C"),
    ],
    "tblSCTurPress": [
        ("wtc_GearPres_mean", "Gear oil pressure", "bar"),
        ("wtc_BrakPres_mean", "Brake oil pressure", "bar"),
    ],
}

TIMESTAMPS = [
    datetime(2024, 1, 1, 0, 0, 0, tzinfo=timezone.utc) + timedelta(minutes=10 * i)
    for i in range(6)
]
# Monthly exports repeat the first interval of the following month; it must be
# ignored by the file that does not own that month.
BOUNDARY_TIMESTAMP = datetime(2024, 2, 1, 0, 0, 0, tzinfo=timezone.utc)


def _write_csv(path: Path, header: List[str], rows: List[List[str]], encoding: str = "utf-8") -> None:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(header)
    writer.writerows(rows)
    path.write_bytes(buffer.getvalue().encode(encoding))


def build_metadata(metadata_dir: Path) -> Path:
    metadata_dir = Path(metadata_dir)
    metadata_dir.mkdir(parents=True, exist_ok=True)

    turbine_rows = []
    for name, station in STATIONS.items():
        turbine_rows.append(
            [
                "Hill of Towie",
                name,
                "57.5",
                "-3.08",
                station,
                "Siemens",
                "SWT-2.3-VS-82",
                "2300",
                "59",
                "82",
                "UK",
                "2012-05-12",
            ]
        )
    _write_csv(
        metadata_dir / "Hill_of_Towie_turbine_metadata.csv",
        [
            "Wind Farm",
            "Turbine Name",
            "Latitude",
            "Longitude",
            "Station ID",
            "Manufacturer",
            "Model",
            "Rated power (kW)",
            "Hub Height (m)",
            "Rotor Diameter (m)",
            "Country",
            "Commercial Operations Date",
        ],
        turbine_rows,
        encoding="utf-8-sig",
    )

    field_rows = []
    for table, channels in CHANNELS.items():
        for column, description, unit in channels:
            field_rows.append([description, column, table, unit])
    _write_csv(
        metadata_dir / "Hill_of_Towie_turbine_fields_description.csv",
        ["Field Description", "Manufacturer Name", "Table", "Unit"],
        field_rows,
        encoding="cp1252",
    )
    _write_csv(
        metadata_dir / "Hill_of_Towie_grid_fields_description.csv",
        ["Field Description", "Manufacturer Name", "Table", "Unit"],
        [],
    )
    _write_csv(
        metadata_dir / "Hill_of_Towie_tables_description.csv",
        ["Name", "Description"],
        [["tblSCTurbine", "Turbine signals [10min]"]],
    )
    _write_csv(
        metadata_dir / "Hill_of_Towie_alarms_description.csv",
        ["Alarm Code", "Description", "Stopping"],
        [["25", "Fast cut-out of generator", "0"], ["1005", "Availability - low wind", "1"]],
    )
    _write_csv(
        metadata_dir / "Hill_of_Towie_AeroUp_install_dates.csv",
        ["Turbine", "First date of AeroUp works", "Last date of AeroUp works"],
        [["T01", "2022-07-23", "2022-08-01"]],
    )
    return metadata_dir


def _telemetry_rows(table: str) -> List[List[str]]:
    channels = CHANNELS[table]
    rows: List[List[str]] = []
    for timestamp in TIMESTAMPS + [BOUNDARY_TIMESTAMP]:
        for name, station in STATIONS.items():
            values: List[str] = [timestamp.strftime("%Y-%m-%d %H:%M:%S"), station]
            for column, _description, _unit in channels:
                if table == "tblSCTurbine" and column == "wtc_GenRpm_mean" and name == "T01" and timestamp.minute == 0:
                    values.append("NotActive")
                elif table == "tblSCTurbine" and column == "wtc_MainSRpm_mean" and name == "T02" and timestamp.minute == 10:
                    values.append("")
                elif table == "tblSCTurGrid" and column == "wtc_ActPower_mean":
                    values.append(f"{100 + timestamp.minute:.3f}")
                elif table == "tblSCTurTemp":
                    values.append("45.0")
                elif table == "tblSCTurPress":
                    values.append("2.5")
                elif table == "tblSCTurbine" and column in (
                    "wtc_PrWindSp_mean",
                    "wtc_AcWindSp_mean",
                ):
                    values.append("8.0")
                elif table == "tblSCTurbine":
                    values.append("1500.0")
                else:
                    values.append("50.0")
            rows.append(values)
    return rows


def build_source_zip(zip_path: Path) -> Path:
    zip_path = Path(zip_path)
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
        for table, channels in CHANNELS.items():
            header = ["TimeStamp", "StationId"] + [column for column, _d, _u in channels]
            buffer = io.StringIO()
            writer = csv.writer(buffer, lineterminator="\r\n")
            writer.writerow(header)
            writer.writerows(_telemetry_rows(table))
            archive.writestr(f"{table}_2024_01.csv", buffer.getvalue())

        alarm_rows = [
            ["2024-01-01 00:00:00", "2024-01-01 02:00:00", "2304510", "25"],
            ["2024-01-01 03:00:00", "", "2304511", "1005"],
        ]
        buffer = io.StringIO()
        writer = csv.writer(buffer, lineterminator="\r\n")
        writer.writerow(["TimeOn", "TimeOff", "StationNr", "Alarmcode"])
        writer.writerows(alarm_rows)
        archive.writestr("tblAlarmLog_2024_01.csv", buffer.getvalue())
    return zip_path


def build_shutdown_zip(zip_path: Path) -> Path:
    zip_path = Path(zip_path)
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    start = datetime(2024, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(["TimeStamp_StartFormat", "TurbineName", "ShutdownDuration"])
    for index in range(36):
        stamp = start + timedelta(minutes=10 * index)
        writer.writerow([stamp.isoformat(), "T01", "600"])
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("ShutdownDuration.csv", buffer.getvalue())
    return zip_path
