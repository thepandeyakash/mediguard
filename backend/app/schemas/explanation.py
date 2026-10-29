"""Contracts for optional FDA label evidence on an existing DDInter finding.

These models deliberately do not contain model-generated clinical reasoning.
DDInter remains the source of interaction presence and severity.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

EvidenceStatus = Literal[
    "supporting_label_evidence_found",
    "general_label_warning_only",
    "insufficient_evidence",
]
RetrievalStatus = Literal["available", "evidence_unavailable"]
LabelSection = Literal[
    "drug_interactions",
    "warnings",
    "warnings_and_cautions",
    "precautions",
    "contraindications",
]
ExplanationStatus = Literal[
    "available",
    "not_requested_insufficient_evidence",
    "explanation_not_configured",
    "explanation_unavailable",
]


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ExplainFindingRequest(_CamelModel):
    """Request evidence by the two resolved DDInter medicine identities only."""

    medicine_a: str = Field(min_length=1, max_length=200)
    medicine_b: str = Field(min_length=1, max_length=200)


class FdaLabelExcerpt(_CamelModel):
    excerpt_id: str
    label_id: str
    source_link: str
    section: LabelSection
    text: str
    explicitly_names_partner: bool


class FdaEvidenceResult(_CamelModel):
    retrieval_status: RetrievalStatus
    evidence_status: EvidenceStatus
    retrieval_reason: str | None = None
    ambiguous_label_count: int = Field(default=0, ge=0)
    excerpts: list[FdaLabelExcerpt] = Field(default_factory=list)


class AiExplanation(_CamelModel):
    status: ExplanationStatus
    message: str
    summary: str | None = None
    excerpt_ids: list[str] = Field(default_factory=list)


class DdinterGraphEdge(_CamelModel):
    """The verified, undirected partial-DDInter edge behind the request."""

    medicine_a: str
    medicine_b: str
    severity_raw: str
    source_ids: list[str] = Field(default_factory=list)
    source_files: list[str] = Field(default_factory=list)
    partial_dataset: bool


class ExplainFindingResponse(_CamelModel):
    ddinter_edge: DdinterGraphEdge
    fda_evidence: FdaEvidenceResult
    ai_explanation: AiExplanation
    disclaimer: str
