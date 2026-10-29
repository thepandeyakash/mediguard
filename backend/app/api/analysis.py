"""Interaction-analysis and DDInter-name autocomplete routes."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.schemas.analysis import (
    AnalysisCheckRequest,
    AnalysisReport,
    DrugNamesResponse,
)
from app.schemas.explanation import ExplainFindingRequest, ExplainFindingResponse
from app.services.ddinter import DatasetUnavailableError, get_dataset
from app.services.explanations import ExplanationService
from app.services.gemini import GeminiExplanationService
from app.services.interaction_graph import InteractionGraph
from app.services.interactions import InteractionService, UnknownDDInterName
from app.services.openfda import get_openfda_evidence_service

router = APIRouter(prefix="/analysis", tags=["analysis"])


def get_analysis_service(
    settings: Annotated[Settings, Depends(get_settings)],
) -> InteractionService:
    """Build a service on the cached local dataset.

    The dataset is loaded once per configured directory. Any failure to load a
    usable dataset is surfaced as HTTP 503, never as an empty successful report.
    """

    try:
        dataset = get_dataset(settings.ddinter_data_dir)
    except DatasetUnavailableError as exc:
        raise ApiError(
            503,
            "dataset_unavailable",
            (
                "The local DDInter dataset is unavailable. Download the official "
                "CSV files into the configured data directory and restart the backend."
            ),
        ) from exc
    return InteractionService(dataset, settings)


def get_explanation_service(
    settings: Annotated[Settings, Depends(get_settings)],
) -> ExplanationService:
    try:
        dataset = get_dataset(settings.ddinter_data_dir)
    except DatasetUnavailableError as exc:
        raise ApiError(
            503,
            "dataset_unavailable",
            "The local DDInter dataset is unavailable.",
        ) from exc
    graph = InteractionGraph.from_dataset(dataset)
    return ExplanationService(
        graph,
        get_openfda_evidence_service(settings),
        GeminiExplanationService(settings),
    )


@router.post(
    "/check",
    response_model=AnalysisReport,
    summary="Check confirmed medicines against the local DDInter dataset",
    responses={
        422: {"description": "Invalid request or an unknown manual DDInter name"},
        503: {"description": "The local DDInter dataset is unavailable"},
    },
)
async def check_interactions(
    payload: AnalysisCheckRequest,
    service: Annotated[InteractionService, Depends(get_analysis_service)],
) -> AnalysisReport:
    try:
        return await service.analyze(payload.medicines)
    except UnknownDDInterName as exc:
        raise ApiError(
            422,
            "invalid_ddinter_name",
            (
                "The selected DDInter name is not an exact entry in the local "
                "dataset. Choose a suggestion from the loaded DDInter name list."
            ),
        ) from exc


@router.post(
    "/explain",
    response_model=ExplainFindingResponse,
    summary="Retrieve deterministic FDA label evidence for one existing DDInter finding",
    responses={
        422: {"description": "The supplied finding is not from the loaded DDInter dataset"},
        503: {"description": "The local DDInter dataset is unavailable"},
    },
)
async def explain_finding(
    payload: ExplainFindingRequest,
    service: Annotated[ExplanationService, Depends(get_explanation_service)],
) -> ExplainFindingResponse:
    return await service.explain(payload.medicine_a, payload.medicine_b)


@router.get(
    "/drug-names",
    response_model=DrugNamesResponse,
    summary="Autocomplete real drug names from the loaded DDInter dataset",
    responses={503: {"description": "The local DDInter dataset is unavailable"}},
)
def search_drug_names(
    service: Annotated[InteractionService, Depends(get_analysis_service)],
    q: Annotated[str, Query(min_length=1, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=25)] = 10,
) -> DrugNamesResponse:
    return DrugNamesResponse(
        query=q,
        suggestions=service.suggest(q, limit),
    )
