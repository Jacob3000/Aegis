import tempfile
import unittest
from pathlib import Path

from aegis_ingestion.cli import main

from .fixtures import build_metadata, build_shutdown_zip, build_source_zip


class CliTests(unittest.TestCase):
    def test_ingest_command_writes_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            build_metadata(root / "Metadata")
            build_source_zip(root / "2024.zip")
            build_shutdown_zip(root / "Shutdown.zip")
            code = main(
                [
                    "ingest",
                    "--metadata-dir",
                    str(root / "Metadata"),
                    "--zip",
                    str(root / "2024.zip"),
                    "--shutdown-zip",
                    str(root / "Shutdown.zip"),
                    "--out-dir",
                    str(root / "out"),
                    "--months",
                    "2024-01",
                ]
            )
            self.assertEqual(code, 0)
            self.assertTrue((root / "out" / "dataset_manifest.json").is_file())
            self.assertTrue((root / "out" / "report.json").is_file())


if __name__ == "__main__":
    unittest.main()
