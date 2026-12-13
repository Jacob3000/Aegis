"""Safe, encoding-aware access to CSV tables inside a source zip."""

from __future__ import annotations

import csv
import hashlib
import io
import zipfile
from pathlib import Path
from typing import BinaryIO, Dict, Iterator, List, Tuple

from .metadata import detect_encoding


def is_safe_member(name: str) -> bool:
    if name.startswith("/") or name.startswith("\\"):
        return False
    if ".." in Path(name).parts:
        return False
    if name.endswith("/"):
        return False
    base = Path(name).name
    return base not in ("", ".DS_Store")


def list_members(archive: zipfile.ZipFile) -> List[str]:
    return sorted(name for name in archive.namelist() if is_safe_member(name))


def sha256_path(path: Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _detect_stream_encoding(archive: zipfile.ZipFile, name: str) -> str:
    with archive.open(name) as handle:
        sample = handle.read(65536)
    return detect_encoding(sample)


def open_text(archive: zipfile.ZipFile, name: str) -> io.TextIOWrapper:
    encoding = _detect_stream_encoding(archive, name)
    raw: BinaryIO = archive.open(name)
    return io.TextIOWrapper(raw, encoding=encoding, newline="")


def iter_csv_rows(
    archive: zipfile.ZipFile, name: str
) -> Iterator[Tuple[int, Dict[str, str]]]:
    """Yield ``(source_line, row)`` for each CSV record.

    The source line is the physical line number so quarantine entries can point
    back at the exact record.
    """

    text = open_text(archive, name)
    try:
        reader = csv.reader(text)
        try:
            header = next(reader)
        except StopIteration:
            return
        header = [column.lstrip("\ufeff").strip() for column in header]
        width = len(header)
        for values in reader:
            if not values or all(str(value).strip() == "" for value in values):
                continue
            line = reader.line_num
            if len(values) < width:
                values = list(values) + [""] * (width - len(values))
            elif len(values) > width:
                values = list(values[:width])
            yield line, dict(zip(header, values))
    finally:
        text.close()


def read_header(archive: zipfile.ZipFile, name: str) -> List[str]:
    text = open_text(archive, name)
    try:
        reader = csv.reader(text)
        try:
            header = next(reader)
        except StopIteration:
            return []
        return [column.lstrip("\ufeff").strip() for column in header]
    finally:
        text.close()
