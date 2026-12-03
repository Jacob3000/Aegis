import unittest

from aegis_training.metrics import (
    bias,
    calibration_report,
    compare_to_baseline,
    mae,
    regression_metrics,
    rmse,
    subgroup_metrics,
)


class MetricsTests(unittest.TestCase):
    def test_error_metrics_are_deterministic(self):
        actual = [1, 2]
        predicted = [1.5, 1.5]
        self.assertEqual(mae(actual, predicted), 0.5)
        self.assertEqual(rmse(actual, predicted), 0.5)
        self.assertEqual(bias(actual, predicted), 0.0)
        self.assertEqual(
            regression_metrics(actual, predicted),
            {"n": 2, "mae": 0.5, "rmse": 0.5, "bias": 0.0},
        )

    def test_calibration_matches_typescript_core(self):
        report = calibration_report([(0.05, 0), (0.95, 1)], bin_count=10)
        self.assertEqual(len(report["bins"]), 2)
        self.assertAlmostEqual(report["brierScore"], 0.0025, places=10)
        self.assertAlmostEqual(report["expectedCalibrationError"], 0.05, places=10)

    def test_subgroups_report_per_group_not_pooled(self):
        report = subgroup_metrics(
            [
                {"actual": 1, "predicted": 1, "group": "turbine"},
                {"actual": 2, "predicted": 4, "group": "turbine"},
                {"actual": 5, "predicted": 5, "group": "pump"},
            ]
        )
        self.assertEqual(report["turbine"]["n"], 2)
        self.assertEqual(report["turbine"]["mae"], 1)
        self.assertEqual(report["pump"]["mae"], 0)

    def test_baseline_comparison_direction(self):
        comparison = compare_to_baseline(
            {"mae": 0.04, "rmse": 0.12},
            {"mae": 0.08, "rmse": 0.1},
        )
        self.assertEqual([item["direction"] for item in comparison], ["improved", "worse"])
        self.assertAlmostEqual(comparison[0]["delta"], -0.04, places=10)

    def test_rejects_empty_inputs(self):
        with self.assertRaises(ValueError):
            mae([], [])
        with self.assertRaises(ValueError):
            calibration_report([])


if __name__ == "__main__":
    unittest.main()
