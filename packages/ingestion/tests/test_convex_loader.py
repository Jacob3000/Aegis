import json
import tempfile
import unittest
from pathlib import Path
from typing import Any, Dict, List, Tuple

from aegis_ingestion.convex_loader import (
    _parse_json_output,
    build_asset_payloads,
    build_dataset_version_args,
    iter_batches,
    load_bundle,
    transform_observation,
)

SPLIT = {
    "kind": "asset",
    "groupBy": "externalAssetId",
    "description": "Hold out whole turbines",
}


def write_jsonl(path: Path, rows: List[Dict[str, Any]]) -> None:
    path.write_text(
        "".join(json.dumps(row) + "\n" for row in rows), encoding="utf-8"
    )


def provenance(asset: str, source: str) -> Dict[str, Any]:
    return {
        "sourceType": "OnlineSensor",
        "source": "Hill of Towie SCADA",
        "sourceReference": f"2024.zip::{source}",
        "producer": "Siemens SCADA",
        "independenceGroup": f"{source}:{asset}",
    }


def build_bundle(root: Path) -> Path:
    bundle = root / "bundle"
    bundle.mkdir()
    dataset_input = {
        "name": "Test operational telemetry",
        "sourceRecords": ["2024.zip::tblSCTurbine_2024_01.csv"],
        "schemaVersion": "hill-of-towie-operational-v1",
        "labelDefinition": "No confirmed failure labels.",
        "dataRole": "operational",
        "sourceDomain": "Operational",
        "sourceVersions": ["2024.zip:sha256:abc"],
        "featureSchema": ["wtc_ActPower_mean", "wtc_GenRpm_mean"],
        "rowCount": 3,
        "generationMethod": "aegis-operational-ingest-v1:hourly:core",
        "generatedAt": 1704067200000,
        "split": SPLIT,
        "limitations": ["single farm"],
    }
    (bundle / "dataset_input.json").write_text(
        json.dumps(dataset_input), encoding="utf-8"
    )
    (bundle / "dataset_manifest.json").write_text(
        json.dumps({"checksum": "fnv1a32:test", "rowCount": 3}), encoding="utf-8"
    )
    (bundle / "quality_checks.json").write_text(
        json.dumps(
            {
                "status": "warn",
                "checks": [
                    {"kind": "schema", "status": "pass", "detail": "ok"},
                ],
            }
        ),
        encoding="utf-8",
    )
    write_jsonl(
        bundle / "assets.jsonl",
        [
            {
                "externalId": "T01",
                "name": "T01",
                "assetType": "Wind Turbine",
                "manufacturer": "Siemens",
                "model": "SWT-2.3-VS-82",
                "commercialOperationsAt": 1336780800000,
                "windFarm": "Hill of Towie",
                "country": "UK",
                "latitude": 57.5,
                "longitude": -3.08,
                "hubHeightM": 59.0,
                "rotorDiameterM": 82.0,
                "ratedPowerKw": 2300.0,
                "stationId": "2304510",
            },
            {
                "externalId": "T02",
                "name": "T02",
                "assetType": "Wind Turbine",
                "manufacturer": "Siemens",
                "model": "SWT-2.3-VS-82",
                "commercialOperationsAt": 1336780800000,
                "windFarm": "Hill of Towie",
                "country": "UK",
                "stationId": "2304511",
            },
        ],
    )
    write_jsonl(
        bundle / "sensors.jsonl",
        [
            {
                "externalAssetId": "T01",
                "channel": "wtc_ActPower_mean",
                "unit": "kW",
                "description": "Active power",
                "sourceTable": "tblSCTurGrid",
            },
            {
                "externalAssetId": "T02",
                "channel": "wtc_ActPower_mean",
                "unit": "kW",
                "description": "Active power",
                "sourceTable": "tblSCTurGrid",
            },
        ],
    )
    observations = [
        {
            "externalAssetId": "T01",
            "channel": "wtc_ActPower_mean",
            "observedAt": 1704067200000,
            "recordedAt": 1704067300000,
            "value": 125.0,
            "unit": "kW",
            "quality": "high",
            "provenance": provenance("T01", "tblSCTurGrid_2024_01.csv"),
        },
        {
            "externalAssetId": "T02",
            "channel": "wtc_ActPower_mean",
            "observedAt": 1704067200000,
            "recordedAt": 1704067300000,
            "value": 130.0,
            "unit": "kW",
            "quality": "high",
            "provenance": provenance("T02", "tblSCTurGrid_2024_01.csv"),
        },
        {
            "externalAssetId": "T02",
            "channel": "wtc_ActPower_mean",
            "observedAt": 1704070800000,
            "recordedAt": 1704070900000,
            "value": 131.0,
            "unit": "kW",
            "quality": "high",
            "provenance": provenance("T02", "tblSCTurGrid_2024_01.csv"),
        },
        {
            "externalAssetId": "T99",
            "channel": "wtc_ActPower_mean",
            "observedAt": 1704067200000,
            "recordedAt": 1704067300000,
            "value": 0.0,
            "unit": "kW",
            "quality": "high",
            "provenance": provenance("T99", "tblSCTurGrid_2024_01.csv"),
        },
    ]
    write_jsonl(bundle / "observations.jsonl", observations)
    write_jsonl(
        bundle / "label_candidates.jsonl",
        [
            {
                "externalAssetId": "T01",
                "recordRef": "shutdown-abc",
                "proposedLabel": "extended_shutdown",
                "confidence": 0.6,
                "rationale": "6.4 h shutdown on a single day.",
            },
            {
                "externalAssetId": "T99",
                "recordRef": "shutdown-def",
                "proposedLabel": "extended_shutdown",
                "confidence": 0.7,
                "rationale": "should be skipped (unknown asset).",
            },
        ],
    )
    return bundle


def stub_runner(calls: List[Tuple[str, Dict[str, Any]]]):
    def runner(function: str, args: Dict[str, Any]) -> Any:
        calls.append((function, args))
        if function == "ingestion:importAssets":
            return [
                {
                    "externalId": asset["externalId"],
                    "assetId": f"asset-{index}",
                    "created": True,
                }
                for index, asset in enumerate(args["assets"])
            ]
        if function == "ingestion:importSensors":
            return [
                {
                    "assetId": sensor["assetId"],
                    "channel": sensor["channel"],
                    "sensorId": f"sensor-{index}",
                    "created": True,
                }
                for index, sensor in enumerate(args["sensors"])
            ]
        if function == "datasetVersions:listByOrg":
            return []
        if function == "ingestion:hasObservations":
            return {"hasObservations": False}
        if function == "ingestion:importObservationBatch":
            return {"inserted": len(args["records"])}
        if function == "datasetVersions:create":
            return "dataset-version-1"
        if function == "datasetVersions:get":
            return {"manifest": {"checksum": "fnv1a32:test"}}
        if function == "datasetReviews:createQualityReview":
            return "quality-review-1"
        if function == "ingestion:importLabelCandidates":
            return {"inserted": len(args["candidates"])}
        raise AssertionError(f"unexpected function {function}")

    return runner


class ConvexLoaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.bundle = build_bundle(self.root)
        self.calls: List[Tuple[str, Dict[str, Any]]] = []

    def tearDown(self):
        self.tmp.cleanup()

    def test_build_asset_payloads_maps_context_and_source_type(self):
        rows = list(
            row
            for row in map(json.loads, (self.bundle / "assets.jsonl").read_text().splitlines())
        )
        payloads = build_asset_payloads(rows)
        self.assertEqual(payloads[0]["externalId"], "T01")
        self.assertEqual(payloads[0]["sourceType"], "Operational")
        self.assertEqual(payloads[0]["operatingContext"]["windFarm"], "Hill of Towie")
        self.assertEqual(payloads[0]["installationDate"], 1336780800000)

    def test_observation_transform_requires_known_asset_and_sensor(self):
        asset_map = {"T01": "asset-0"}
        sensor_map = {("asset-0", "wtc_ActPower_mean"): "sensor-0"}
        row = {
            "externalAssetId": "T01",
            "channel": "wtc_ActPower_mean",
            "observedAt": 1,
            "recordedAt": 2,
            "value": 1.0,
            "unit": "kW",
            "quality": "high",
            "provenance": provenance("T01", "source.csv"),
        }
        transformed = transform_observation(row, asset_map, sensor_map)
        self.assertEqual(transformed["assetId"], "asset-0")
        self.assertEqual(transformed["sensorId"], "sensor-0")
        self.assertIsNone(transform_observation(row, {"T02": "asset-1"}, sensor_map))
        self.assertIsNone(transform_observation(row, asset_map, {}))

    def test_iter_batches_splits_and_keeps_remainder(self):
        batches = list(iter_batches([{"i": i} for i in range(5)], 2))
        self.assertEqual([len(batch) for batch in batches], [2, 2, 1])

    def test_dataset_version_args_map_split_and_row_count(self):
        dataset_input = json.loads(
            (self.bundle / "dataset_input.json").read_text(encoding="utf-8")
        )
        quality = json.loads(
            (self.bundle / "quality_checks.json").read_text(encoding="utf-8")
        )
        args = build_dataset_version_args(dataset_input, 2, quality, "name", "org-1")
        self.assertEqual(args["organisationId"], "org-1")
        self.assertEqual(args["manifest"]["rowCount"], 2)
        self.assertEqual(args["manifest"]["splitStrategy"], SPLIT)
        self.assertEqual(args["dataRole"], "operational")

    def test_load_bundle_imports_filtered_records_and_registers_dataset(self):
        summary = load_bundle(
            bundle_dir=self.bundle,
            organisation_id="org-1",
            identity_subject="user-1",
            runner=stub_runner(self.calls),
        )

        self.assertEqual(summary["assets"], 2)
        self.assertEqual(summary["sensors"], 2)
        self.assertEqual(summary["observationsImported"], 3)
        self.assertEqual(summary["observationsSkipped"], 1)
        self.assertEqual(summary["labelReviews"], 1)
        self.assertTrue(summary["checksumMatches"])

        functions = [function for function, _args in self.calls]
        self.assertIn("ingestion:importAssets", functions)
        self.assertIn("datasetVersions:create", functions)
        self.assertIn("datasetReviews:createQualityReview", functions)

        dataset_input = json.loads(
            (self.bundle / "dataset_input.json").read_text(encoding="utf-8")
        )
        self.assertEqual(summary["datasetName"], dataset_input["name"])

        label_args = next(
            args for function, args in self.calls if function == "ingestion:importLabelCandidates"
        )
        self.assertNotIn("previousLabel", label_args["candidates"][0])

        create_args = next(
            args for function, args in self.calls if function == "datasetVersions:create"
        )
        self.assertEqual(create_args["organisationId"], "org-1")
        self.assertEqual(create_args["manifest"]["rowCount"], 3)
        self.assertEqual(create_args["manifest"]["splitStrategy"], SPLIT)
        self.assertEqual(create_args["qualityReport"]["status"], "warn")

    def test_resume_from_skips_already_imported_rows_without_duplicating(self):
        summary = load_bundle(
            bundle_dir=self.bundle,
            organisation_id="org-1",
            identity_subject="user-1",
            resume_from=1,
            runner=stub_runner(self.calls),
        )

        self.assertEqual(summary["resumeFrom"], 1)
        self.assertEqual(summary["observationsImported"], 2)
        self.assertEqual(summary["observationsTotal"], 3)
        self.assertTrue(summary["checksumMatches"])
        import_batches = [
            args for function, args in self.calls
            if function == "ingestion:importObservationBatch"
        ]
        self.assertEqual(sum(len(args["records"]) for args in import_batches), 2)
        self.assertNotIn(
            "ingestion:hasObservations", [function for function, _args in self.calls]
        )

    def test_dry_run_does_not_call_convex(self):
        summary = load_bundle(
            bundle_dir=self.bundle,
            organisation_id="org-1",
            identity_subject="user-1",
            dry_run=True,
            runner=stub_runner(self.calls),
        )
        self.assertTrue(summary["dryRun"])
        self.assertEqual(summary["observationsPlanned"], 3)
        self.assertEqual(self.calls, [])

    def test_json_output_parsing_tolerates_prefix_noise(self):
        parsed = _parse_json_output('log line\n{"inserted": 3}\n')
        self.assertEqual(parsed, {"inserted": 3})


if __name__ == "__main__":
    unittest.main()
