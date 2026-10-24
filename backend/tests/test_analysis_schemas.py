"""Contract checks for the Stage 2 analysis schemas."""

import pytest
from pydantic import ValidationError

from app.schemas.analysis import (
    AnalysisReport,
    DatasetInfo,
    EvidenceRef,
    InteractionFinding,
    MedicineInput,
    MedicineResolution,
)


def test_analysis_report_serializes_to_camel_case_for_the_frontend():
    report = AnalysisReport(
        status="completed",
        dataset=DatasetInfo(
            source="Synthetic test source",
            url="https://example.invalid",
            files_loaded=8,
            files_expected=8,
            rows_loaded=10,
            invalid_rows=0,
            duplicate_rows_collapsed=0,
            unique_drugs=4,
            unique_pairs=6,
            partial=False,
        ),
        medicines=[
            MedicineResolution(
                raw_name="Alpha",
                lookup_name="Alpha",
                ddinter_name="Alpha",
                ddinter_id="SYN1",
                status="resolved",
                method="rxnorm_ingredient",
            )
        ],
        findings=[
            InteractionFinding(
                medicine_a="Alpha",
                medicine_b="Beta",
                matched_a="Alpha",
                matched_b="Beta",
                severity=None,
                severity_raw="Unknown",
                severity_definition="Severity unavailable.",
                evidence=[
                    EvidenceRef(
                        source="Synthetic test source",
                        identifier="SYN1/SYN2",
                        files=["synthetic.csv"],
                    )
                ],
            )
        ],
        limitations=["Synthetic limitation."],
        explanation_note="No source text.",
        disclaimer="Research prototype.",
    )

    payload = report.model_dump(by_alias=True)

    assert payload["status"] == "completed"
    assert payload["dataset"]["uniquePairs"] == 6
    assert payload["medicines"][0]["rawName"] == "Alpha"
    assert payload["findings"][0]["medicineA"] == "Alpha"
    assert payload["findings"][0]["severity"] is None
    assert payload["findings"][0]["evidence"][0]["files"] == ["synthetic.csv"]
    assert payload["explanationStatus"] == "not_available_no_source_text"
    assert payload["noMatchMessage"].startswith("No interaction found")


def test_medicine_input_strips_names_and_rejects_blank_values():
    medicine = MedicineInput(raw_name="  Warfarin  ", ddinter_name=" Warfarin ")
    assert medicine.raw_name == "Warfarin"
    assert medicine.ddinter_name == "Warfarin"

    with pytest.raises(ValidationError):
        MedicineInput(raw_name="   ")
