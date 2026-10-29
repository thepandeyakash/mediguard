"""FDA evidence orchestration for verified DDInter graph edges only."""

from __future__ import annotations

from app.core.errors import ApiError
from app.schemas.analysis import MEDICAL_DISCLAIMER
from app.schemas.explanation import AiExplanation, DdinterGraphEdge, ExplainFindingResponse
from app.services.gemini import GeminiExplanationService
from app.services.interaction_graph import InteractionGraph
from app.services.openfda import OpenFdaEvidenceService


class ExplanationService:
    def __init__(
        self,
        graph: InteractionGraph,
        fda: OpenFdaEvidenceService,
        gemini: GeminiExplanationService,
    ) -> None:
        self._graph = graph
        self._fda = fda
        self._gemini = gemini

    async def explain(self, medicine_a: str, medicine_b: str) -> ExplainFindingResponse:
        edge = self._graph.find_edge(medicine_a, medicine_b)
        if edge is None:
            raise ApiError(
                422,
                "unknown_ddinter_finding",
                (
                    "The requested medicine pair has no confirmed interaction in the loaded "
                    "DDInter dataset."
                ),
            )
        evidence = await self._fda.evidence_for_pair(edge.name_a, edge.name_b)
        if evidence.evidence_status == "insufficient_evidence":
            explanation = AiExplanation(
                status="not_requested_insufficient_evidence",
                message=(
                    "No usable pair-specific FDA label evidence was found, so no AI summary "
                    "was requested."
                ),
            )
        else:
            explanation = await self._gemini.summarize(
                medicine_a=edge.name_a,
                medicine_b=edge.name_b,
                severity_raw=edge.severity_raw,
                excerpts=evidence.excerpts,
            )
        return ExplainFindingResponse(
            ddinter_edge=DdinterGraphEdge(
                medicine_a=edge.name_a,
                medicine_b=edge.name_b,
                severity_raw=edge.severity_raw,
                source_ids=list(edge.source_ids),
                source_files=list(edge.source_files),
                partial_dataset=self._graph.partial_dataset,
            ),
            fda_evidence=evidence,
            ai_explanation=explanation,
            disclaimer=MEDICAL_DISCLAIMER,
        )
