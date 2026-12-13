"""Command line entry point for offline operational data ingestion."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import List, Optional, Set, Tuple

from .convex_loader import (
    DEFAULT_BATCH_SIZE,
    DEFAULT_MAX_LABEL_REVIEWS,
    DEFAULT_MAX_OBSERVATIONS,
    DEFAULT_WEB_DIR,
    load_bundle,
)
from .ingest import IngestOptions, ingest


def _parse_months(values: Optional[List[str]]) -> Optional[Set[Tuple[int, int]]]:
    if not values:
        return None
    months: Set[Tuple[int, int]] = set()
    for value in values:
        for token in value.split(","):
            token = token.strip()
            if not token:
                continue
            try:
                year_text, month_text = token.split("-", 1)
                year, month = int(year_text), int(month_text)
            except ValueError:
                raise argparse.ArgumentTypeError(
                    f'months must look like "2024-01"; got "{token}"'
                )
            if not 1 <= month <= 12:
                raise argparse.ArgumentTypeError(f"month out of range in {token!r}")
            months.add((year, month))
    return months


def _parse_turbines(values: Optional[List[str]]) -> Optional[Set[str]]:
    if not values:
        return None
    turbines: Set[str] = set()
    for value in values:
        for token in value.split(","):
            token = token.strip()
            if token:
                turbines.add(token)
    return turbines or None


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="aegis-ingest",
        description=(
            "Offline ingestion of authorised operational wind-farm datasets into "
            "a governed Aegis bundle (DATA_STRATEGY §3/§4)"
        ),
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    run = subparsers.add_parser("ingest", help="Ingest a source zip into a bundle")
    run.add_argument("--metadata-dir", required=True, help="Directory of Hill of Towie metadata CSVs")
    run.add_argument("--zip", required=True, help="Source zip containing tbl*_YYYY_MM.csv tables")
    run.add_argument("--shutdown-zip", default=None, help="Optional ShutdownDuration zip")
    run.add_argument("--out-dir", required=True, help="Output bundle directory")
    run.add_argument(
        "--resolution",
        choices=("hourly", "daily"),
        default="hourly",
        help="Curated observation resolution (default: hourly)",
    )
    run.add_argument(
        "--channels",
        choices=("core", "extended"),
        default="core",
        help="Curated channel set (default: core)",
    )
    run.add_argument(
        "--months",
        action="append",
        default=None,
        help='Restrict to months, e.g. --months 2024-01 or --months 2024-01,2024-02',
    )
    run.add_argument(
        "--turbines",
        action="append",
        default=None,
        help="Restrict to turbine external ids, e.g. --turbines T01,T02",
    )
    run.add_argument("--name", default=None, help="Dataset name for the manifest")
    run.add_argument(
        "--generated-at",
        type=int,
        default=None,
        help="Override manifest generatedAt (Unix ms); default is max observed timestamp",
    )
    run.add_argument(
        "--organisation-id",
        default=None,
        help="Optional Convex organisation id to record in dataset_input.json",
    )
    run.set_defaults(handler=command_ingest)

    load = subparsers.add_parser(
        "load", help="Load a produced bundle into a Convex deployment"
    )
    load.add_argument("--bundle-dir", required=True, help="Bundle produced by `ingest`")
    load.add_argument(
        "--organisation-id", required=True, help="Target Convex organisation document id"
    )
    load.add_argument(
        "--identity-subject",
        required=True,
        help="Clerk user subject with admin/engineer membership in the organisation",
    )
    load.add_argument(
        "--web-dir",
        default=str(DEFAULT_WEB_DIR),
        help="apps/web directory containing the Convex project (default: repo apps/web)",
    )
    load.add_argument("--dataset-name", default=None, help="Override the dataset version name")
    load.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_BATCH_SIZE,
        help=f"Observation records per mutation (default: {DEFAULT_BATCH_SIZE})",
    )
    load.add_argument(
        "--max-observations",
        type=int,
        default=DEFAULT_MAX_OBSERVATIONS,
        help=f"Safety cap on loaded observations (default: {DEFAULT_MAX_OBSERVATIONS})",
    )
    load.add_argument(
        "--max-label-reviews",
        type=int,
        default=DEFAULT_MAX_LABEL_REVIEWS,
        help=f"Pending label reviews to seed (default: {DEFAULT_MAX_LABEL_REVIEWS})",
    )
    load.add_argument("--dry-run", action="store_true", help="Show the plan without writing")
    load.add_argument(
        "--allow-partial",
        action="store_true",
        help="Register a dataset even if fewer rows than the bundle rowCount were imported",
    )
    load.add_argument(
        "--force",
        action="store_true",
        help="Import even if the dataset version or target observations already exist",
    )
    load.add_argument(
        "--resume-from",
        type=int,
        default=0,
        help=(
            "Skip this many already-imported observations (bundle order) and "
            "continue; used to resume an interrupted load without duplicating"
        ),
    )
    load.set_defaults(handler=command_load)
    return parser


def command_ingest(args: argparse.Namespace) -> int:
    options = IngestOptions(
        metadata_dir=Path(args.metadata_dir),
        zip_path=Path(args.zip),
        out_dir=Path(args.out_dir),
        shutdown_zip=Path(args.shutdown_zip) if args.shutdown_zip else None,
        resolution=args.resolution,
        channel_set=args.channels,
        months=_parse_months(args.months),
        turbines=_parse_turbines(args.turbines),
        name=args.name,
        generated_at=args.generated_at,
        organisation_id=args.organisation_id,
    )
    result = ingest(options)
    print(
        f"Ingested {result.observations} observations, {result.assets} assets, "
        f"{result.sensors} sensors, {result.alarm_events} alarms, "
        f"{result.shutdown_days} shutdown days, {result.label_candidates} label candidates "
        f"({result.quarantine} quarantined) into {result.out_dir}"
    )
    print(f"Manifest checksum: {result.manifest['checksum']}")
    return 0


def command_load(args: argparse.Namespace) -> int:
    summary = load_bundle(
        bundle_dir=Path(args.bundle_dir),
        organisation_id=args.organisation_id,
        identity_subject=args.identity_subject,
        web_dir=Path(args.web_dir),
        dataset_name=args.dataset_name,
        max_observations=args.max_observations,
        batch_size=args.batch_size,
        max_label_reviews=args.max_label_reviews,
        dry_run=args.dry_run,
        force=args.force,
        resume_from=args.resume_from,
        allow_partial=args.allow_partial,
    )
    print(json.dumps(summary, indent=2, sort_keys=True))
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.handler(args))


if __name__ == "__main__":
    raise SystemExit(main())
