import unittest

from aegis_ingestion.validate import (
    ValidationError,
    check_range,
    floor_to_day,
    floor_to_hour,
    is_known_unit,
    normalise_unit,
    parse_float,
    parse_timestamp,
    quality_for_sample_count,
)


class ValidationTests(unittest.TestCase):
    def test_naive_timestamps_are_utc(self):
        millis = parse_timestamp("2024-01-01 00:00:00")
        self.assertEqual(millis, 1_704_067_200_000)
        self.assertEqual(floor_to_day(millis), millis)
        self.assertEqual(floor_to_hour(millis + 1_800_000), millis)

    def test_timestamps_with_offset_and_z(self):
        self.assertEqual(
            parse_timestamp("2024-01-01T00:00:00Z"),
            parse_timestamp("2024-01-01 00:00:00+00:00"),
        )

    def test_non_numeric_values_raise(self):
        self.assertEqual(parse_float("12.5"), 12.5)
        with self.assertRaises(ValidationError):
            parse_float("NotActive")
        with self.assertRaises(ValidationError):
            parse_float("")

    def test_unit_normalisation(self):
        self.assertEqual(normalise_unit("rpm"), "RPM")
        self.assertEqual(normalise_unit("seconds"), "s")
        self.assertEqual(normalise_unit(""), "unitless")
        self.assertEqual(normalise_unit("\u00b0C"), "\u00b0C")
        self.assertTrue(is_known_unit("m/s"))
        self.assertFalse(is_known_unit("furlongs"))

    def test_plausible_range(self):
        check_range(45.0, "\u00b0C")
        with self.assertRaises(ValidationError):
            check_range(9_999.0, "\u00b0C")

    def test_quality_from_sample_count(self):
        self.assertEqual(quality_for_sample_count(6), "high")
        self.assertEqual(quality_for_sample_count(4), "medium")
        self.assertEqual(quality_for_sample_count(1), "low")


if __name__ == "__main__":
    unittest.main()
