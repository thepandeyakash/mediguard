"""Typed contracts for the local DDInter interaction-analysis endpoint.

Severity is optional because the source dataset records some pairs with an
``Unknown`` level. A missing severity is never inferred from other text.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

Severity = Literal["Major", "Moderate", "Minor"]
ResolutionStatus = Literal["resolved", "needs_selection", "ambiguous", "unresolved"]
ResolutionMethod = Literal["manual_selection", "rxnorm_ingredient"]
AnalysisStatus = Literal["completed", "partial"]
ExplanationStatus = Literal["not_available_no_source_text"]

MedicineName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
]

NO_MATCH_MESSAGE = (
    "No interaction found in the available DDInter dataset. "
    "This does not establish that the combination is safe."
)

MEDICAL_DISCLAIMER = (
    "MediGuard is a research prototype. Findings reflect records in a partial "
    "third-party dataset and are not medical advice. Consult a qualified physician "
    "or pharmacist before making any medication decision."
)


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class MedicineInput(_CamelModel):
    """A user-confirmed medicine entry.

    ``raw_name`` is always preserved for display. ``ddinter_name`` is an
    optional manual selection from the loaded DDInter name list.
    """

    raw_name: MedicineName
    ddinter_name: MedicineName | None = None


class AnalysisCheckRequest(_CamelModel):
    medicines: list[MedicineInput] = Field(min_length=1, max_length=50)


class DrugNameSuggestion(_CamelModel):
    name: str
    ddinter_id: str


class DrugNamesResponse(_CamelModel):
    query: str
    suggestions: list[DrugNameSuggestion] = Field(default_factory=list)


class EvidenceRef(_CamelModel):
    """A source record supporting a finding."""

    source: str
    url: str | None = None
    identifier: str | None = None
    files: list[str] = Field(default_factory=list)


class MedicineResolution(_CamelModel):
    """How one user-entered name was matched (or not matched)."""

    raw_name: str
    lookup_name: str
    rxnorm_rxcui: str | None = None
    rxnorm_name: str | None = None
    ingredient_name: str | None = None
    ddinter_name: str | None = None
    ddinter_id: str | None = None
    status: ResolutionStatus
    method: ResolutionMethod | None = None
    note: str | None = None
    suggestions: list[DrugNameSuggestion] = Field(default_factory=list)


class InteractionFinding(_CamelModel):
    """One evidence-backed pair record from the local DDInter dataset."""

    medicine_a: str
    medicine_b: str
    matched_a: str
    matched_b: str
    severity: Severity | None = None
    severity_raw: str
    severity_definition: str | None = None
    source_description: str | None = None
    evidence: list[EvidenceRef] = Field(default_factory=list)


class DatasetInfo(_CamelModel):
    source: str
    url: str
    files_loaded: int
    files_expected: int
    files_missing: list[str] = Field(default_factory=list)
    file_error_count: int = 0
    rows_loaded: int
    invalid_rows: int
    duplicate_rows_collapsed: int
    unique_drugs: int
    unique_pairs: int
    partial: bool


class AnalysisReport(_CamelModel):
    """Result of a local DDInter lookup.

    ``status`` is ``partial`` when at least one requested medicine could not be
    resolved, the local dataset is missing expected files, or an RxNorm lookup
    failed. It is never silently reported as complete.
    """

    status: AnalysisStatus
    dataset: DatasetInfo
    medicines: list[MedicineResolution] = Field(default_factory=list)
    findings: list[InteractionFinding] = Field(default_factory=list)
    unresolved: list[MedicineResolution] = Field(default_factory=list)
    pairs_checked: int = 0
    pairs_without_records: int = 0
    no_match_message: str = NO_MATCH_MESSAGE
    limitations: list[str] = Field(default_factory=list)
    explanation_status: ExplanationStatus = "not_available_no_source_text"
    explanation_note: str
    disclaimer: str = MEDICAL_DISCLAIMER
