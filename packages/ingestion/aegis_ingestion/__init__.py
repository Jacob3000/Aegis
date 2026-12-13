"""Aegis offline operational data ingestion (DATA_STRATEGY §3/§4).

The package turns an authorised source archive (zip of CSV tables plus metadata)
into a governed, self-describing bundle: normalised assets/sensors, curated
observations, event records, a quarantine stream, quality checks and an
immutable dataset manifest whose checksum matches `@aegis/core`.

Heavy parsing stays offline; no request-bound web function is involved.
"""

from __future__ import annotations

__all__ = ["__version__"]

__version__ = "0.1.0"
