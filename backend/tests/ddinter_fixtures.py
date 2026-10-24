"""Synthetic DDInter-format fixtures for tests.

These records are fictional and exist only to exercise parsing and matching.
They are never presented as real DDInter findings. Source IDs use a ``SYN``
prefix to keep that distinction obvious.
"""

from __future__ import annotations

from collections.abc import Iterable
from pathlib import Path

from app.services.ddinter import DDInterDataset, load_dataset
from app.services.rxnorm import RxNormResolution

HEADER = ["DDInterID_A", "Drug_A", "DDInterID_B", "Drug_B", "Level"]


def write_ddinter_file(
    directory: Path,
    code: str,
    rows: Iterable[Iterable[str]],
    *,
    header: Iterable[str] = HEADER,
) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"ddinter_downloads_code_{code}.csv"
    lines = [",".join(header)]
    lines.extend(",".join(row) for row in rows)
    path.write_text("\r\n".join(lines) + "\r\n", encoding="utf-8", newline="")
    return path


def write_default_dataset(directory: Path) -> DDInterDataset:
    """Three synthetic drugs with Major, Unknown, and Minor pair records."""

    write_ddinter_file(
        directory,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN1", "Alpha", "SYN3", "Gamma", "Unknown"),
        ],
    )
    write_ddinter_file(
        directory,
        "D",
        [
            ("SYN2", "Beta", "SYN3", "Gamma", "Minor"),
            # Identical duplicate row in another file: must collapse.
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
        ],
    )
    return load_dataset(directory)


def write_complete_dataset(directory: Path) -> DDInterDataset:
    """A synthetic dataset with all eight expected files present."""

    write_ddinter_file(
        directory,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN1", "Alpha", "SYN3", "Gamma", "Unknown"),
            ("SYN2", "Beta", "SYN3", "Gamma", "Minor"),
        ],
    )
    for code in ("B", "D", "H", "L", "P", "R", "V"):
        write_ddinter_file(directory, code, [])
    return load_dataset(directory)


class FakeRxNormClient:
    """Deterministic in-process stand-in for RxNormClient."""

    def __init__(
        self,
        results: dict[str, RxNormResolution] | None = None,
        default: RxNormResolution | None = None,
    ) -> None:
        self._results = {key.casefold(): value for key, value in (results or {}).items()}
        self._default = default or RxNormResolution(
            status="unresolved",
            reason="no_rxnorm_match",
        )

    async def __aenter__(self) -> FakeRxNormClient:
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    async def resolve(self, term: str) -> RxNormResolution:
        return self._results.get(term.strip().casefold(), self._default)


def rxnorm_factory(
    results: dict[str, RxNormResolution] | None = None,
    default: RxNormResolution | None = None,
):
    def factory(_settings: object) -> FakeRxNormClient:
        return FakeRxNormClient(results, default)

    return factory


def confident(ingredient: str, rxcui: str = "SYN-RXCUI") -> RxNormResolution:
    return RxNormResolution(
        status="confident",
        rxcui=rxcui,
        canonical_name=ingredient,
        ingredient_names=(ingredient,),
        reason="matched",
    )
