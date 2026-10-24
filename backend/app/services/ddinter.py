"""Local DDInter bulk-dataset loader and in-memory index.

The loader reads the official DDInter bulk CSV export from a configured local
directory. It validates the exact five-column schema, aggregates invalid rows,
collapses byte-identical duplicate pair rows while preserving every source
file, and builds a single in-memory index that is reused across requests.

The dataset is a partial export. It contains drug-pair severity levels only:
no interaction descriptions, mechanisms, citations, or interaction-level IDs.
"""

from __future__ import annotations

import csv
import io
import logging
import threading
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Final

from app.services.medicine_names import normalize_name

logger = logging.getLogger(__name__)

EXPECTED_HEADER: Final[tuple[str, ...]] = (
    "DDInterID_A",
    "Drug_A",
    "DDInterID_B",
    "Drug_B",
    "Level",
)
EXPECTED_CODES: Final[tuple[str, ...]] = ("A", "B", "D", "H", "L", "P", "R", "V")
VALID_LEVELS: Final[frozenset[str]] = frozenset({"Major", "Moderate", "Minor", "Unknown"})
DATASET_SOURCE: Final[str] = "DDInter 2.0 bulk CSV dataset (local copy)"
DATASET_URL: Final[str] = "https://ddinter2.scbdd.com/"


class DatasetUnavailableError(Exception):
    """Raised when no usable DDInter records can be loaded."""


@dataclass(frozen=True, slots=True)
class DDInterRecord:
    """One distinct source record for an unordered drug pair."""

    id_a: str
    name_a: str
    id_b: str
    name_b: str
    level: str
    source_files: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class DrugName:
    """A display name exactly as it appears in the loaded dataset."""

    name: str
    normalized: str
    ddinter_id: str


@dataclass(frozen=True, slots=True)
class DatasetFileError:
    filename: str
    reason: str


@dataclass(frozen=True)
class DatasetStats:
    files_loaded: tuple[str, ...]
    files_missing: tuple[str, ...]
    files_expected: int
    file_errors: tuple[DatasetFileError, ...]
    rows_read: int
    rows_invalid: int
    duplicate_rows_collapsed: int
    unique_pairs: int
    unique_records: int
    unique_drugs: int
    level_counts: dict[str, int]
    pair_level_counts: dict[str, int]
    invalid_rows_by_reason: dict[str, int]

    @property
    def valid_rows(self) -> int:
        return self.rows_read - self.rows_invalid

    @property
    def partial(self) -> bool:
        return bool(self.files_missing or self.file_errors)


@dataclass
class DDInterDataset:
    """Loaded DDInter records plus lookup and autocomplete indexes."""

    records_by_pair: dict[tuple[str, str], tuple[DDInterRecord, ...]]
    names: tuple[DrugName, ...]
    stats: DatasetStats
    _by_normalized: dict[str, tuple[DrugName, ...]] = field(repr=False)

    def lookup(self, name_a: str, name_b: str) -> tuple[DDInterRecord, ...]:
        """Return records for an unordered pair, whichever order is supplied."""

        first = normalize_name(name_a)
        second = normalize_name(name_b)
        if not first or not second or first == second:
            return ()
        key = (first, second) if first <= second else (second, first)
        return self.records_by_pair.get(key, ())

    def find_exact(self, name: str) -> tuple[DrugName, ...]:
        """Return exact normalized name matches. Never performs fuzzy matching."""

        return self._by_normalized.get(normalize_name(name), ())

    def suggest(self, query: str, limit: int = 10) -> tuple[DrugName, ...]:
        """Return real dataset names containing the query (prefix matches first)."""

        normalized = normalize_name(query)
        if not normalized or limit < 1:
            return ()

        prefix: list[DrugName] = []
        substring: list[DrugName] = []
        seen: set[str] = set()
        for entry in self.names:
            if entry.normalized in seen:
                continue
            if entry.normalized.startswith(normalized):
                prefix.append(entry)
            elif normalized in entry.normalized:
                substring.append(entry)
            else:
                continue
            seen.add(entry.normalized)

        return tuple((prefix + substring)[:limit])


@dataclass
class _DraftRecord:
    id_a: str
    name_a: str
    id_b: str
    name_b: str
    level: str
    source_files: set[str]


def _read_rows(text: str) -> list[list[str]]:
    return list(csv.reader(io.StringIO(text)))


def _intern(pool: dict[str, str], value: str) -> str:
    existing = pool.get(value)
    if existing is not None:
        return existing
    pool[value] = value
    return value


def load_dataset(data_dir: Path) -> DDInterDataset:
    """Load and validate every matching CSV in ``data_dir``.

    Raises:
        DatasetUnavailableError: the directory is missing, contains no
            matching files, or no valid records could be read.
    """

    if not data_dir.is_dir():
        raise DatasetUnavailableError("The configured DDInter data directory does not exist.")

    found = sorted(data_dir.glob("ddinter_downloads_code_*.csv"))
    if not found:
        raise DatasetUnavailableError(
            "No DDInter CSV files were found in the configured data directory."
        )

    expected_names = {f"ddinter_downloads_code_{code}.csv" for code in EXPECTED_CODES}
    files_loaded: list[str] = []
    file_errors: list[DatasetFileError] = []
    invalid_reasons: Counter[str] = Counter()
    level_rows: Counter[str] = Counter()
    rows_read = 0
    rows_invalid = 0

    # canonical pair -> signature -> draft record
    grouped: dict[tuple[str, str], dict[tuple[str, str, str], _DraftRecord]] = {}

    for path in found:
        try:
            text = path.read_text(encoding="utf-8-sig")
        except (OSError, UnicodeDecodeError):
            file_errors.append(DatasetFileError(path.name, "unreadable_or_bad_encoding"))
            continue

        rows = _read_rows(text)
        if not rows:
            file_errors.append(DatasetFileError(path.name, "missing_header"))
            continue

        header = tuple(cell.strip() for cell in rows[0])
        if header != EXPECTED_HEADER:
            file_errors.append(DatasetFileError(path.name, "invalid_header"))
            continue

        files_loaded.append(path.name)
        for raw_row in rows[1:]:
            rows_read += 1
            if not raw_row or not any(cell.strip() for cell in raw_row):
                rows_invalid += 1
                invalid_reasons["blank_row"] += 1
                continue
            if len(raw_row) != len(EXPECTED_HEADER):
                rows_invalid += 1
                invalid_reasons["wrong_field_count"] += 1
                continue

            id_a, name_a, id_b, name_b, level = (cell.strip() for cell in raw_row)
            if not id_a or not name_a or not id_b or not name_b or not level:
                rows_invalid += 1
                invalid_reasons["blank_field"] += 1
                continue
            if level not in VALID_LEVELS:
                rows_invalid += 1
                invalid_reasons["invalid_level"] += 1
                continue

            norm_a = normalize_name(name_a)
            norm_b = normalize_name(name_b)
            if not norm_a or not norm_b or norm_a == norm_b:
                rows_invalid += 1
                invalid_reasons["self_pair_or_blank_name"] += 1
                continue

            level_rows[level] += 1
            key = (norm_a, norm_b) if norm_a <= norm_b else (norm_b, norm_a)
            # Canonicalize orientation by DDInter ID so reversed duplicates
            # collapse, while distinct levels remain distinct evidence.
            signature = (id_a, id_b, level) if id_a <= id_b else (id_b, id_a, level)

            drafts = grouped.setdefault(key, {})
            existing = drafts.get(signature)
            if existing is None:
                drafts[signature] = _DraftRecord(
                    id_a=id_a,
                    name_a=name_a,
                    id_b=id_b,
                    name_b=name_b,
                    level=level,
                    source_files={path.name},
                )
            else:
                existing.source_files.add(path.name)

    records_by_pair: dict[tuple[str, str], tuple[DDInterRecord, ...]] = {}
    name_pool: dict[str, str] = {}
    normalized_pool: dict[str, str] = {}
    id_pool: dict[str, str] = {}
    names_seen: dict[tuple[str, str], DrugName] = {}
    pair_levels: Counter[str] = Counter()

    for key, drafts in grouped.items():
        finalized: list[DDInterRecord] = []
        for draft in drafts.values():
            name_a = _intern(name_pool, draft.name_a)
            name_b = _intern(name_pool, draft.name_b)
            id_a = _intern(id_pool, draft.id_a)
            id_b = _intern(id_pool, draft.id_b)
            finalized.append(
                DDInterRecord(
                    id_a=id_a,
                    name_a=name_a,
                    id_b=id_b,
                    name_b=name_b,
                    level=draft.level,
                    source_files=tuple(sorted(draft.source_files)),
                )
            )
            for name, ddinter_id in ((name_a, id_a), (name_b, id_b)):
                normalized = _intern(normalized_pool, normalize_name(name))
                names_seen.setdefault(
                    (normalized, ddinter_id),
                    DrugName(name=name, normalized=normalized, ddinter_id=ddinter_id),
                )
        finalized.sort(key=lambda record: (record.id_a, record.id_b, record.level))
        records_by_pair[key] = tuple(finalized)
        for level in {record.level for record in finalized}:
            pair_levels[level] += 1

    total_records = sum(len(records) for records in records_by_pair.values())
    if total_records == 0:
        raise DatasetUnavailableError(
            "The DDInter files were present but contained no valid interaction records."
        )

    names = tuple(sorted(names_seen.values(), key=lambda item: item.name.casefold()))
    by_normalized: dict[str, list[DrugName]] = {}
    for entry in names:
        by_normalized.setdefault(entry.normalized, []).append(entry)

    found_names = {path.name for path in found}
    files_missing = tuple(sorted(expected_names - found_names))
    stats = DatasetStats(
        files_loaded=tuple(files_loaded),
        files_missing=files_missing,
        files_expected=len(EXPECTED_CODES),
        file_errors=tuple(file_errors),
        rows_read=rows_read,
        rows_invalid=rows_invalid,
        duplicate_rows_collapsed=rows_read - rows_invalid - total_records,
        unique_pairs=len(records_by_pair),
        unique_records=total_records,
        unique_drugs=len(names),
        level_counts=dict(sorted(level_rows.items())),
        pair_level_counts=dict(sorted(pair_levels.items())),
        invalid_rows_by_reason=dict(sorted(invalid_reasons.items())),
    )

    logger.info(
        "Loaded DDInter dataset: %d files, %d rows, %d pairs, %d names, %d invalid rows",
        len(files_loaded),
        stats.valid_rows,
        stats.unique_pairs,
        stats.unique_drugs,
        stats.rows_invalid,
    )

    return DDInterDataset(
        records_by_pair=records_by_pair,
        names=names,
        stats=stats,
        _by_normalized={key: tuple(value) for key, value in by_normalized.items()},
    )


_dataset_cache: dict[Path, DDInterDataset] = {}
_dataset_lock = threading.Lock()


def get_dataset(data_dir: Path) -> DDInterDataset:
    """Return a cached dataset for ``data_dir``, loading it at most once."""

    key = data_dir.expanduser().resolve()
    with _dataset_lock:
        cached = _dataset_cache.get(key)
        if cached is None:
            cached = load_dataset(key)
            _dataset_cache[key] = cached
        return cached


def clear_dataset_cache() -> None:
    """Clear the process-wide dataset cache (used by tests and reloads)."""

    with _dataset_lock:
        _dataset_cache.clear()
