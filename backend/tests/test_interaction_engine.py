"""Interaction-service tests using synthetic datasets and a fake RxNorm client."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

from app.core.config import Settings
from app.core.errors import ApiError
from app.schemas.analysis import NO_MATCH_MESSAGE, MedicineInput
from app.services.ddinter import DDInterDataset, load_dataset
from app.services.interactions import InteractionService, UnknownDDInterName
from app.services.rxnorm import RxNormResolution
from tests.ddinter_fixtures import (
    confident,
    rxnorm_factory,
    write_complete_dataset,
    write_ddinter_file,
    write_default_dataset,
)


def make_settings(tmp_path: Path, **overrides: object) -> Settings:
    return Settings(
        _env_file=None,
        ddinter_data_dir=tmp_path,
        **overrides,  # type: ignore[arg-type]
    )


def make_service(
    dataset: DDInterDataset,
    settings: Settings,
    mapping: dict[str, RxNormResolution] | None = None,
    default: RxNormResolution | None = None,
) -> InteractionService:
    return InteractionService(
        dataset,
        settings,
        rxnorm_factory=rxnorm_factory(mapping, default),
    )


def run_analysis(service: InteractionService, names: list[str]):
    medicines = [MedicineInput(raw_name=name) for name in names]

    async def run():
        return await service.analyze(medicines)

    return asyncio.run(run())


def test_checks_each_unique_pair_once_and_preserves_unknown_severity(
    tmp_path: Path,
) -> None:
    dataset = write_default_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {
            "alpha": confident("Alpha"),
            "beta": confident("Beta"),
            "gamma": confident("Gamma"),
        },
    )

    report = run_analysis(service, ["Alpha", "Beta", "Gamma", "beta"])

    assert report.pairs_checked == 3
    assert len(report.findings) == 3
    assert report.status == "partial"  # synthetic dataset has 6 missing files
    assert report.pairs_without_records == 0

    alpha_beta = next(
        finding
        for finding in report.findings
        if {finding.matched_a, finding.matched_b} == {"Alpha", "Beta"}
    )
    assert alpha_beta.severity == "Major"
    assert alpha_beta.severity_raw == "Major"
    assert alpha_beta.evidence[0].identifier == "SYN1/SYN2"
    assert alpha_beta.evidence[0].files == [
        "ddinter_downloads_code_A.csv",
        "ddinter_downloads_code_D.csv",
    ]
    assert alpha_beta.source_description is None

    alpha_gamma = next(
        finding
        for finding in report.findings
        if {finding.matched_a, finding.matched_b} == {"Alpha", "Gamma"}
    )
    assert alpha_gamma.severity is None
    assert alpha_gamma.severity_raw == "Unknown"
    assert "Severity unavailable" in (alpha_gamma.severity_definition or "")


def test_completed_analysis_with_findings_and_no_unresolved_names(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {
            "alpha": confident("Alpha"),
            "beta": confident("Beta"),
        },
    )

    report = run_analysis(service, ["Alpha", "Beta"])

    assert report.status == "completed"
    assert report.dataset.partial is False
    assert report.dataset.files_loaded == 8
    assert report.unresolved == []
    assert len(report.findings) == 1
    assert report.explanation_status == "not_available_no_source_text"
    assert "no automated explanation" in report.explanation_note.lower()


def test_pair_order_is_irrelevant_and_raw_names_are_preserved(tmp_path: Path) -> None:
    dataset = write_default_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha"), "beta": confident("Beta")},
    )

    report = run_analysis(service, ["Beta", "Alpha"])

    assert len(report.findings) == 1
    finding = report.findings[0]
    assert (finding.medicine_a, finding.medicine_b) == ("Beta", "Alpha")
    assert (finding.matched_a, finding.matched_b) == ("Beta", "Alpha")


def test_no_match_message_is_explicit_and_not_reassuring(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN4", "Delta", "SYN5", "Epsilon", "Major"),
        ],
    )
    dataset = load_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha"), "delta": confident("Delta")},
    )

    report = run_analysis(service, ["Alpha", "Delta"])

    assert report.findings == []
    assert report.pairs_checked == 1
    assert report.pairs_without_records == 1
    assert report.no_match_message == NO_MATCH_MESSAGE
    assert "does not establish that the combination is safe" in report.no_match_message


def test_unresolved_name_is_reported_and_excluded_from_pairs(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha")},
    )

    report = run_analysis(service, ["Alpha", "Unknown Brand"])

    assert report.status == "partial"
    assert report.pairs_checked == 0
    assert report.findings == []
    assert len(report.unresolved) == 1
    assert report.unresolved[0].raw_name == "Unknown Brand"
    assert report.unresolved[0].status == "unresolved"
    assert any("could not be resolved" in item for item in report.limitations)


def test_rxnorm_failure_degrades_to_partial_without_losing_findings(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha"), "beta": confident("Beta")},
        default=RxNormResolution(status="failed", reason="timeout"),
    )

    report = run_analysis(service, ["Alpha", "Beta", "Mystery"])

    assert report.status == "partial"
    assert len(report.findings) == 1
    assert len(report.unresolved) == 1
    assert "RxNorm lookup failed" in (report.unresolved[0].note or "")
    assert any("RxNorm lookup failed" in item for item in report.limitations)


def test_manual_ddinter_selection_must_be_exact(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(dataset, make_settings(tmp_path))

    async def run(selection: str):
        return await service.analyze([MedicineInput(raw_name="User Entry", ddinter_name=selection)])

    with pytest.raises(UnknownDDInterName):
        asyncio.run(run("Alph"))

    report = asyncio.run(run("alpha"))
    assert report.medicines[0].status == "resolved"
    assert report.medicines[0].method == "manual_selection"
    assert report.medicines[0].ddinter_name == "Alpha"
    assert report.medicines[0].raw_name == "User Entry"


def test_confident_ingredient_without_exact_ddinter_name_needs_selection(
    tmp_path: Path,
) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"zeta brand": confident("Zeta")},
    )

    report = run_analysis(service, ["Zeta Brand"])

    resolution = report.medicines[0]
    assert resolution.status == "needs_selection"
    assert resolution.rxnorm_rxcui == "SYN-RXCUI"
    assert resolution.ingredient_name == "Zeta"
    assert resolution.ddinter_name is None
    assert report.pairs_checked == 0


def test_ambiguous_combination_suggests_real_names_without_choosing(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {
            "combination brand": RxNormResolution(
                status="ambiguous",
                rxcui="999",
                ingredient_names=("Alpha", "Beta"),
                reason="multiple_ingredients",
            )
        },
    )

    report = run_analysis(service, ["Combination Brand"])

    resolution = report.medicines[0]
    assert resolution.status == "ambiguous"
    assert resolution.ddinter_name is None
    assert {item.name for item in resolution.suggestions} == {"Alpha", "Beta"}
    assert report.status == "partial"


def test_duplicate_identities_do_not_duplicate_pairs(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha"), "beta": confident("Beta")},
    )

    report = run_analysis(service, ["Alpha", "alpha", "Beta"])

    assert report.pairs_checked == 1
    assert len(report.findings) == 1


def test_single_resolved_medicine_yields_partial_and_no_pairs(tmp_path: Path) -> None:
    dataset = write_complete_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha")},
    )

    report = run_analysis(service, ["Alpha"])

    assert report.status == "partial"
    assert report.pairs_checked == 0
    assert any("At least two resolved medicines" in item for item in report.limitations)


def test_conflicting_levels_are_not_assigned_a_severity(tmp_path: Path) -> None:
    write_ddinter_file(
        tmp_path,
        "A",
        [
            ("SYN1", "Alpha", "SYN2", "Beta", "Major"),
            ("SYN2", "Beta", "SYN1", "Alpha", "Unknown"),
        ],
    )
    for code in ("B", "D", "H", "L", "P", "R", "V"):
        write_ddinter_file(tmp_path, code, [])
    dataset = load_dataset(tmp_path)
    service = make_service(
        dataset,
        make_settings(tmp_path),
        {"alpha": confident("Alpha"), "beta": confident("Beta")},
    )

    report = run_analysis(service, ["Alpha", "Beta"])

    finding = report.findings[0]
    assert finding.severity is None
    assert finding.severity_raw == "Conflicting"
    assert "Severity unavailable" in (finding.severity_definition or "")


def test_too_many_medicines_is_rejected(tmp_path: Path) -> None:
    dataset = write_default_dataset(tmp_path)
    service = make_service(dataset, make_settings(tmp_path, max_analysis_medicines=2))

    with pytest.raises(ApiError) as exc_info:
        run_analysis(service, ["Alpha", "Beta", "Gamma"])

    assert exc_info.value.status_code == 422
    assert exc_info.value.code == "too_many_medicines"
