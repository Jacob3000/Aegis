import tempfile
import unittest
from pathlib import Path

from aegis_ingestion.metadata import load_metadata

from .fixtures import STATIONS, build_metadata


class MetadataTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.metadata_dir = build_metadata(Path(self.tmp.name) / "Metadata")
        self.metadata = load_metadata(self.metadata_dir)

    def tearDown(self):
        self.tmp.cleanup()

    def test_asset_registry_maps_station_to_turbine(self):
        assets = self.metadata["assets"]
        self.assertEqual(set(assets), set(STATIONS.values()) | {"2304511"})
        first = assets["2304510"]
        self.assertEqual(first["externalId"], "T01")
        self.assertEqual(first["manufacturer"], "Siemens")
        self.assertEqual(first["model"], "SWT-2.3-VS-82")
        self.assertEqual(first["ratedPowerKw"], 2300.0)
        self.assertIsNotNone(first["commercialOperationsAt"])

    def test_field_catalog_normalises_units_and_encoding(self):
        catalog = self.metadata["fieldCatalog"]
        self.assertEqual(catalog["wtc_GeOilTmp_mean"]["unit"], "\u00b0C")
        self.assertEqual(catalog["wtc_GenRpm_mean"]["unit"], "RPM")
        self.assertEqual(catalog["wtc_PrWindSp_mean"]["unit"], "m/s")

    def test_alarm_dictionary_and_aeroup_windows(self):
        alarms = self.metadata["alarms"]
        self.assertFalse(alarms["25"]["stopping"])
        self.assertTrue(alarms["1005"]["stopping"])
        windows = self.metadata["aeroup"]
        self.assertEqual(len(windows), 1)
        self.assertEqual(windows[0]["externalAssetId"], "T01")
        self.assertGreater(windows[0]["completedAt"], windows[0]["startedAt"])

    def test_metadata_hashes_are_recorded(self):
        hashes = self.metadata["metadataHashes"]
        self.assertTrue(hashes)
        for digest in hashes.values():
            self.assertEqual(len(digest), 64)


if __name__ == "__main__":
    unittest.main()
