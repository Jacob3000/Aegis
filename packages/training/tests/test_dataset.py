import unittest

from aegis_training.dataset import (
    GROUP_FIELD,
    RECORD_ID_FIELD,
    TARGET_FIELD,
    assert_no_leakage,
    generate_records,
    quality_checks,
    review_status,
    split_records,
)
from aegis_training.manifest import SplitStrategy, validate_split_strategy


def asset_split() -> SplitStrategy:
    return SplitStrategy(
        kind="asset",
        group_by=GROUP_FIELD,
        description="Hold out whole assets",
    )


class DatasetTests(unittest.TestCase):
    def setUp(self):
        self.records = generate_records(assets=6, days_per_asset=10, seed=7)

    def test_generation_is_deterministic(self):
        again = generate_records(assets=6, days_per_asset=10, seed=7)
        self.assertEqual(self.records, again)
        other = generate_records(assets=6, days_per_asset=10, seed=8)
        self.assertNotEqual(self.records, other)

    def test_asset_split_keeps_whole_assets_together(self):
        splits = split_records(self.records, asset_split())
        self.assertTrue(splits["training"])
        self.assertTrue(splits["validation"])
        self.assertTrue(splits["test"])
        for role, rows in splits.items():
            with self.subTest(role):
                self.assertEqual(len({row[GROUP_FIELD] for row in rows}), len(rows) // 10)

    def test_leakage_detection_catches_a_crossing_asset(self):
        splits = split_records(self.records, asset_split())
        spending = splits["training"][0]
        splits["test"].append(spending)
        with self.assertRaisesRegex(ValueError, "Leakage detected"):
            assert_no_leakage(splits, group_field=GROUP_FIELD)

    def test_temporal_split_uses_cutoff_and_never_crosses_assets(self):
        base = min(record["timestamp"] for record in self.records)
        strategy = SplitStrategy(
            kind="temporal",
            cutoff=base + 15 * 86_400_000,
            description="Train before cutoff, evaluate after",
        )
        splits = split_records(self.records, strategy)
        assert_no_leakage(splits, group_field=GROUP_FIELD)
        self.assertTrue(splits["training"])
        self.assertTrue(splits["test"])

    def test_quality_checks_pass_for_clean_generated_data(self):
        splits = split_records(self.records, asset_split())
        checks = quality_checks(self.records, splits)
        self.assertEqual(review_status(checks), "pass")
        self.assertEqual({check["kind"] for check in checks}, {
            "schema",
            "missingness",
            "duplicates",
            "unit_range",
            "leakage",
            "label",
        })

    def test_quality_checks_detect_duplicates_and_bad_labels(self):
        records = [dict(record) for record in self.records]
        records[1][RECORD_ID_FIELD] = records[0][RECORD_ID_FIELD]
        records[2][TARGET_FIELD] = records[2][TARGET_FIELD] + 0.5
        checks = {check["kind"]: check for check in quality_checks(records, None)}
        self.assertEqual(checks["duplicates"]["status"], "fail")
        self.assertEqual(checks["label"]["status"], "fail")
        self.assertEqual(review_status(list(checks.values())), "fail")

    def test_random_row_level_split_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "random row-level splits leak"):
            validate_split_strategy({"kind": "random", "description": "row-level"})
        with self.assertRaisesRegex(ValueError, "cutoff must be a positive timestamp"):
            validate_split_strategy({"kind": "temporal", "cutoff": 0, "description": "x"})


if __name__ == "__main__":
    unittest.main()
