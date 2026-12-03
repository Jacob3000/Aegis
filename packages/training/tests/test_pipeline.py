import json
import tempfile
import unittest
from pathlib import Path

from aegis_training.cli import main
from aegis_training.dataset import GROUP_FIELD, RECORD_ID_FIELD, generate_records
from aegis_training.run import MODEL_TYPE, run_pipeline


def dataset_input(records, split_kind="asset"):
    base = min(record["timestamp"] for record in records)
    if split_kind == "temporal":
        split = {
            "kind": "temporal",
            "cutoff": base + 20 * 86_400_000,
            "description": "Train before cutoff, evaluate after",
        }
    else:
        split = {
            "kind": split_kind,
            "groupBy": GROUP_FIELD,
            "description": "Hold out whole assets",
        }
    return {
        "name": "Bearing degradation labels",
        "dataRole": "training",
        "schemaVersion": "dataset-schema-v1",
        "labelDefinition": "Degradation at a 14-day horizon (0-1)",
        "sourceRecords": [str(record[RECORD_ID_FIELD]) for record in records],
        "sourceDomain": "Simulation",
        "sourceVersions": ["simulation-v0.1"],
        "featureSchema": ["vibration", "temperature", "load", "speed"],
        "rowCount": len(records),
        "generationMethod": "offline-simulation-window-v1",
        "generatedAt": 1_700_000_000_000,
        "split": split,
        "limitations": ["Simulation-only data — no operational validation"],
    }


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.records = generate_records(assets=8, days_per_asset=30, seed=7)
        self.input = dataset_input(self.records)

    def run_once(self, out_dir, **overrides):
        return run_pipeline(
            records=self.records,
            dataset_input=self.input,
            seed=overrides.get("seed", 7),
            code_version=overrides.get("code_version", "commit-local"),
            out_dir=Path(out_dir),
            l2=overrides.get("l2", 0.01),
        )

    def test_run_is_reproducible_and_emits_convex_ready_metadata(self):
        with tempfile.TemporaryDirectory() as first, tempfile.TemporaryDirectory() as second:
            run_a = self.run_once(first)
            run_b = self.run_once(second)

        self.assertEqual(run_a["schemaVersion"], "aegis-offline-run-v1")
        self.assertEqual(
            run_a["dataset"]["checksumsByRole"],
            run_b["dataset"]["checksumsByRole"],
        )
        self.assertEqual(
            run_a["trainingRun"]["reproducibilityHash"],
            run_b["trainingRun"]["reproducibilityHash"],
        )
        self.assertEqual(
            run_a["trainingRun"]["completeArgs"]["artefact"]["checksum"],
            run_b["trainingRun"]["completeArgs"]["artefact"]["checksum"],
        )
        self.assertRegex(run_a["trainingRun"]["reproducibilityHash"], r"^fnv1a32:[0-9a-f]{8}$")
        self.assertEqual(run_a["trainingRun"]["createArgs"]["modelType"], MODEL_TYPE)

        create_args = run_a["trainingRun"]["createArgs"]
        for key in (
            "name",
            "modelType",
            "targetDefinition",
            "featureSchemaVersion",
            "splitStrategy",
            "seed",
            "codeVersion",
            "hyperparameters",
            "libraryVersions",
            "limitations",
        ):
            self.assertIn(key, create_args)
        for role in ("training", "validation", "test"):
            create = run_a["dataset"]["createArgsByRole"][role]
            self.assertEqual(create["dataRole"], role)
            self.assertEqual(create["manifest"]["generatedAt"], self.input["generatedAt"])
            self.assertEqual(
                create["manifest"]["rowCount"],
                run_a["dataset"]["splitCounts"][role],
            )
            self.assertEqual(
                len(create["sourceRecords"]),
                run_a["dataset"]["splitCounts"][role],
            )
        self.assertEqual(
            sum(run_a["dataset"]["splitCounts"].values()),
            len(self.records),
        )

    def test_run_records_baseline_subgroups_and_calibration(self):
        with tempfile.TemporaryDirectory() as out:
            output = self.run_once(out, seed=7)

        complete = output["trainingRun"]["completeArgs"]
        self.assertIn("mae", complete["metrics"])
        self.assertIn("mae", complete["baseline"]["metrics"])
        self.assertGreater(len(complete["subgroupMetrics"]), 0)
        self.assertTrue(
            any(key.startswith("asset_type:") for key in complete["subgroupMetrics"])
        )
        self.assertGreater(len(complete["calibrationReport"]["bins"]), 0)
        self.assertEqual(complete["baseline"]["name"], "linear_trend_14d")
        self.assertEqual(output["trainingRun"]["signature"]["datasetRoles"], [
            "training",
            "validation",
            "test",
        ])
        self.assertNotIn("operational", output["trainingRun"]["signature"]["datasetRoles"])
        self.assertTrue(complete["failureCases"])
        self.assertEqual(output["qualityReview"]["status"], "pass")
        for item in output["trainingRun"]["comparison"]:
            self.assertIn(item["direction"], ("improved", "worse", "unchanged"))

    def test_changing_seed_or_regularisation_changes_the_hash(self):
        with tempfile.TemporaryDirectory() as out:
            base = self.run_once(out, seed=7)
            changed_seed = self.run_once(out, seed=8)
            changed_l2 = self.run_once(out, l2=0.5)
        self.assertNotEqual(
            base["trainingRun"]["reproducibilityHash"],
            changed_seed["trainingRun"]["reproducibilityHash"],
        )
        self.assertNotEqual(
            base["trainingRun"]["reproducibilityHash"],
            changed_l2["trainingRun"]["reproducibilityHash"],
        )

    def test_temporal_split_works_end_to_end(self):
        self.input = dataset_input(self.records, split_kind="temporal")
        with tempfile.TemporaryDirectory() as out:
            output = self.run_once(out)
        self.assertEqual(output["qualityReview"]["status"], "pass")
        self.assertTrue(output["dataset"]["splitCounts"]["training"] > 0)
        self.assertTrue(output["dataset"]["splitCounts"]["test"] > 0)

    def test_cli_generate_and_train_write_files(self):
        with tempfile.TemporaryDirectory() as out:
            self.assertEqual(
                main(["generate", "--out-dir", out, "--assets", "6", "--days", "20", "--seed", "3"]),
                0,
            )
            self.assertTrue((Path(out) / "records.jsonl").exists())
            self.assertTrue((Path(out) / "dataset_input.json").exists())
            self.assertEqual(
                main([
                    "train",
                    "--records",
                    str(Path(out) / "records.jsonl"),
                    "--dataset-input",
                    str(Path(out) / "dataset_input.json"),
                    "--out-dir",
                    str(Path(out) / "run"),
                    "--seed",
                    "3",
                    "--code-version",
                    "cli-test",
                ]),
                0,
            )
            run = json.loads((Path(out) / "run" / "run.json").read_text())
            self.assertEqual(run["trainingRun"]["createArgs"]["seed"], 3)
            self.assertTrue((Path(out) / "run" / "artefact.json").exists())


if __name__ == "__main__":
    unittest.main()
