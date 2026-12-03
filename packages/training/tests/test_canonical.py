import math
import unittest

from aegis_training.canonical import canonical_stringify, content_checksum


class CanonicalTests(unittest.TestCase):
    def test_vectors_match_typescript_core(self):
        vectors = [
            ({"b": 2, "a": 1}, '{"a":1,"b":2}', "fnv1a32:5314055b"),
            (
                {"a": {"d": 2, "c": 3}, "b": [1, 2, 3]},
                '{"a":{"c":3,"d":2},"b":[1,2,3]}',
                "fnv1a32:a85604e8",
            ),
            (
                {
                    "name": "Bearing labels",
                    "manifest": {
                        "sourceDomain": "Simulation",
                        "rowCount": 3,
                        "featureSchema": ["vibration", "temperature"],
                        "generatedAt": 1_700_000_000_000,
                    },
                },
                '{"manifest":{"featureSchema":["vibration","temperature"],'
                '"generatedAt":1700000000000,"rowCount":3,"sourceDomain":"Simulation"},'
                '"name":"Bearing labels"}',
                "fnv1a32:ee2be4b1",
            ),
            ({"text": "café — naïve"}, '{"text":"café — naïve"}', "fnv1a32:506dd58c"),
            (
                {"empty": "", "nil": None, "list": [None, 1]},
                '{"empty":"","list":[null,1],"nil":null}',
                "fnv1a32:a29017ce",
            ),
        ]
        for value, expected_json, expected_checksum in vectors:
            with self.subTest(expected_checksum):
                self.assertEqual(canonical_stringify(value), expected_json)
                self.assertEqual(content_checksum(value), expected_checksum)

    def test_key_order_does_not_change_checksum(self):
        self.assertEqual(
            content_checksum({"a": 1, "b": {"c": 2, "d": 3}}),
            content_checksum({"b": {"d": 3, "c": 2}, "a": 1}),
        )

    def test_rejects_non_finite_numbers(self):
        with self.assertRaises(ValueError):
            canonical_stringify({"value": math.inf})
        with self.assertRaises(ValueError):
            content_checksum({"value": math.nan})


if __name__ == "__main__":
    unittest.main()
