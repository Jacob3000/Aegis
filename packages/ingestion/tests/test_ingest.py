import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from aegis_ingestion._training import build_dataset_manifest
from aegis_ingestion.ingest import IngestOptions, ingest

from .fixtures import STATIONS, build_metadata, build_shutdown_zip, build_source_zip

JAN_2024 = 1_704_067_200_000


def read_jsonl(path: Path):
    return [
        json.loads(line)
        for line in path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]


class IngestTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.metadata_dir = build_metadata(root / "Metadata")
        self.zip_path = build_source_zip(root / "2024.zip")
        self.shutdown_zip = build_shutdown_zip(root / "Shutdown.zip")
        self.out_dir = root / "out"

    def tearDown(self):
        self.tmp.cleanup()

    def run_ingest(self, **overrides):
        options = IngestOptions(
            metadata_dir=self.metadata_dir,
            zip_path=self.zip_path,
            out_dir=self.out_dir,
            shutdown_zip=self.shutdown_zip,
            months={(2024, 1)},
            **overrides,
        )
        return ingest(options)

    def test_curated_hourly_observations_and_quarantine(self):
        result = self.run_ingest()

        self.assertEqual(result.assets, 2)
        self.assertEqual(result.sensors, 32)
        self.assertEqual(result.observations, 32)
        self.assertEqual(result.alarm_events, 2)
        self.assertEqual(result.shutdown_days, 1)
        self.assertEqual(result.label_candidates, 1)
        self.assertGreaterEqual(result.quarantine, 1)

        observations = read_jsonl(self.out_dir / "observations.jsonl")
        power = [
            row
            for row in observations
            if row["externalAssetId"] == "T01" and row["channel"] == "wtc_ActPower_mean"
        ]
        self.assertEqual(len(power), 1)
        self.assertEqual(power[0]["observedAt"], JAN_2024)
        self.assertAlmostEqual(power[0]["value"], 125.0, places=6)
        self.assertEqual(power[0]["quality"], "high")
        self.assertEqual(power[0]["sampleCount"], 6)
        self.assertEqual(power[0]["unit"], "kW")
        self.assertEqual(power[0]["provenance"]["sourceType"], "OnlineSensor")

        quarantine = read_jsonl(self.out_dir / "quarantine.jsonl")
        reasons = {entry["reason"] for entry in quarantine}
        self.assertIn("non_numeric_value", reasons)
        self.assertTrue(
            all(entry["sourceFile"].endswith("_2024_01.csv") for entry in quarantine)
        )

    def test_month_boundary_rows_are_skipped_not_duplicated(self):
        result = self.run_ingest()

        self.assertEqual(result.observations, 32)
        self.assertEqual(result.report["duplicates"], 0)
        self.assertEqual(result.report["conflictingDuplicates"], 0)
        self.assertEqual(result.report["outOfPartition"], 8)

        observations = read_jsonl(self.out_dir / "observations.jsonl")
        self.assertFalse(
            any(row["observedAt"] >= 1_706_745_600_000 for row in observations)
        )

    def test_manifest_matches_training_checksum_parity(self):
        result = self.run_ingest()
        dataset_input = json.loads(
            (self.out_dir / "dataset_input.json").read_text(encoding="utf-8")
        )
        recomputed = build_dataset_manifest(
            name=dataset_input["name"],
            data_role=dataset_input["dataRole"],
            schema_version=dataset_input["schemaVersion"],
            label_definition=dataset_input["labelDefinition"],
            source_records=dataset_input["sourceRecords"],
            source_domain=dataset_input["sourceDomain"],
            source_versions=dataset_input["sourceVersions"],
            feature_schema=dataset_input["featureSchema"],
            row_count=dataset_input["rowCount"],
            generation_method=dataset_input["generationMethod"],
            generated_at=dataset_input["generatedAt"],
            split=dataset_input["split"],
            limitations=dataset_input["limitations"],
        )
        self.assertEqual(recomputed["checksum"], result.manifest["checksum"])
        self.assertTrue(recomputed["checksum"].startswith("fnv1a32:"))
        self.assertEqual(result.manifest["sourceDomain"], "Operational")
        self.assertEqual(result.manifest["rowCount"], 32)
        self.assertEqual(result.manifest["split"]["groupBy"], "externalAssetId")

    def test_outputs_and_reports_written(self):
        result = self.run_ingest()
        for name in (
            "assets.jsonl",
            "sensors.jsonl",
            "observations.jsonl",
            "alarm_events.jsonl",
            "shutdown_daily.jsonl",
            "interventions.jsonl",
            "label_candidates.jsonl",
            "quarantine.jsonl",
            "dataset_manifest.json",
            "dataset_input.json",
            "quality_checks.json",
            "report.json",
            "checksums.json",
        ):
            self.assertTrue((self.out_dir / name).is_file(), name)

        report = json.loads((self.out_dir / "report.json").read_text(encoding="utf-8"))
        self.assertEqual(report["observations"], result.observations)
        self.assertEqual(report["assets"], 2)
        self.assertEqual(report["qualityStatus"], "warn")
        self.assertEqual(report["quarantineByReason"]["non_numeric_value"], 1)
        self.assertEqual(report["missingCells"], 1)

        checks = json.loads(
            (self.out_dir / "quality_checks.json").read_text(encoding="utf-8")
        )
        kinds = {check["kind"] for check in checks["checks"]}
        self.assertEqual(
            kinds, {"schema", "missingness", "duplicates", "unit_range", "leakage", "label"}
        )

    def test_unsafe_zip_members_are_rejected(self):
        from aegis_ingestion.archive import is_safe_member

        self.assertFalse(is_safe_member("../evil.csv"))
        self.assertFalse(is_safe_member("/abs.csv"))
        self.assertFalse(is_safe_member("dir/.DS_Store"))
        self.assertTrue(is_safe_member("tblSCTurbine_2024_01.csv"))


if __name__ == "__main__":
    unittest.main()
