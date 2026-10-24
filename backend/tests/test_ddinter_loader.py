"""Loader tests using clearly synthetic DDInter-format fixtures."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.services.ddinter import (
    DatasetUnavailableError,
    clear_dataset_cache,
    get_dataset,
    load_dataset,
)
from tests.ddinter_fixtures import HEADER, write_ddinter_file


def test_loads_valid_files_indexes_pairs_and_preserves_sources(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN1", "Alpha", "SYN3", "Gamma", "Unknown"),
        ],
    )
    write_ddinter_file(
        tmp_path,
        "B",
        [
            ("SYN2", "Beta", "SYN1", "Alpha", "Major"),
            ("SYN3", "Gamma", "SYN2", "Beta", "Minor"),
        ],
    )

    dataset = load_dataset(tmp_path)

    assert dataset.stats.rows_read == 4
    assert dataset.stats.rows_invalid == 0
    assert dataset.stats.unique_pairs == 3
    assert dataset.stats.unique_records == 3
    assert dataset.stats.duplicate_rows_collapsed == 1
    assert dataset.stats.unique_drugs == 3
    assert dataset.stats.level_counts == {"Major": 2, "Minor": 1, "Unknown": 1}
    assert len(dataset.stats.files_loaded) == 2
    assert "ddinter_downloads_code_D.csv" in dataset.stats.files_missing
    assert dataset.stats.partial is True

    # Either ordering returns the same source record, including both files.
    first = dataset.lookup("Beta", "Alpha")
    second = dataset.lookup("alpha", "beta")
    assert first == second
    assert len(first) == 1
    assert first[0].level == "Major"
    assert first[0].source_files == (
        "ddinter_downloads_code_A.csv",
        "ddinter_downloads_code_B.csv",
    )

    # Exact-only name lookup is case/whitespace insensitive but not fuzzy.
    assert dataset.find_exact("  alpha  ")[0].ddinter_id == "SYN1"
    assert dataset.find_exact("Alph") == ()

    # Autocomplete is a prefix-first substring search over real loaded names.
    assert [item.name for item in dataset.suggest("a")] == ["Alpha", "Beta", "Gamma"]
    assert [item.name for item in dataset.suggest("mm")] == ["Gamma"]
    assert dataset.suggest("zzz") == ()


def test_aggregates_invalid_rows_without_discarding_valid_records(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN3", "Bad", "SYN4"),
            ("SYN3", "", "SYN4", "Delta", "Minor"),
            ("SYN3", "Delta", "SYN4", "Epsilon", "Severe"),
            ("SYN5", "Same", "SYN5", "Same", "Minor"),
        ],
    )
    path = tmp_path / "ddinter_downloads_code_A.csv"
    with path.open("a", encoding="utf-8", newline="") as handle:
        handle.write("\r\n")

    dataset = load_dataset(tmp_path)

    assert dataset.stats.valid_rows == 1
    assert dataset.stats.rows_invalid == 5
    assert dataset.stats.invalid_rows_by_reason == {
        "blank_field": 1,
        "blank_row": 1,
        "invalid_level": 1,
        "self_pair_or_blank_name": 1,
        "wrong_field_count": 1,
    }
    assert dataset.stats.unique_pairs == 1


def test_missing_expected_files_are_reported_but_partial_data_loads(tmp_path: Path) -> None:
    write_ddinter_file(tmp_path, "P", [("SYN1", "Alpha", "SYN2", "Beta", "Major")])

    dataset = load_dataset(tmp_path)

    assert dataset.stats.partial is True
    assert len(dataset.stats.files_missing) == 7
    assert dataset.stats.files_loaded == ("ddinter_downloads_code_P.csv",)


def test_bad_header_is_reported_and_other_files_still_load(tmp_path: Path) -> None:
    write_ddinter_file(tmp_path, "A", [("SYN1", "Alpha", "SYN2", "Beta", "Major")])
    write_ddinter_file(
        tmp_path,
        "B",
        [("SYN2", "Beta", "SYN3", "Gamma", "Minor")],
        header=["Wrong", "Header", "Here", "Now", "Level"],
    )

    dataset = load_dataset(tmp_path)

    assert dataset.stats.valid_rows == 1
    assert [error.filename for error in dataset.stats.file_errors] == [
        "ddinter_downloads_code_B.csv"
    ]
    assert dataset.stats.file_errors[0].reason == "invalid_header"
    assert dataset.stats.partial is True


def test_no_usable_data_raises_instead_of_returning_empty_dataset(tmp_path: Path) -> None:
    with pytest.raises(DatasetUnavailableError):
        load_dataset(tmp_path / "missing")

    empty = tmp_path / "empty"
    empty.mkdir()
    with pytest.raises(DatasetUnavailableError):
        load_dataset(empty)

    write_ddinter_file(empty, "A", [("SYN1", "", "SYN2", "Beta", "Major")])
    with pytest.raises(DatasetUnavailableError):
        load_dataset(empty)


def test_identical_duplicates_collapse_but_distinct_levels_are_kept(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN2", "Beta", "SYN1", "Alpha", "Unknown"),
        ],
    )

    dataset = load_dataset(tmp_path)
    records = dataset.lookup("Alpha", "Beta")

    assert dataset.stats.unique_pairs == 1
    assert dataset.stats.unique_records == 2
    assert dataset.stats.duplicate_rows_collapsed == 1
    assert {record.level for record in records} == {"Major", "Unknown"}
    assert dataset.stats.pair_level_counts == {"Major": 1, "Unknown": 1}


def test_normalization_does_not_lose_original_display_names(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [("SYN1", "Alpha (topical)", "SYN2", "Beta", "Minor")],
    )

    dataset = load_dataset(tmp_path)

    assert dataset.names[0].name == "Alpha (topical)"
    assert dataset.find_exact(" alpha (TOPICAL) ")[0].name == "Alpha (topical)"


def test_dataset_cache_reuses_loaded_index(tmp_path: Path) -> None:
    write_ddinter_file(tmp_path, "A", [("SYN1", "Alpha", "SYN2", "Beta", "Major")])
    clear_dataset_cache()

    first = get_dataset(tmp_path)
    second = get_dataset(tmp_path)

    assert first is second
    clear_dataset_cache()


def test_header_constant_is_stable() -> None:
    assert HEADER == ["DDInterID_A", "Drug_A", "DDInterID_B", "Drug_B", "Level"]
