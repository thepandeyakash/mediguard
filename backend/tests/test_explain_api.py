"""Endpoint tests confirming /analysis/check remains separate from FDA retrieval."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.api.analysis import get_analysis_service, get_explanation_service
from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.explanations import ExplanationService
from app.services.gemini import GeminiExplanationService
from app.services.interaction_graph import InteractionGraph
from app.services.interactions import InteractionService
from app.services.openfda import OpenFdaEvidenceService
from tests.ddinter_fixtures import confident, rxnorm_factory, write_complete_dataset


def test_explain_uses_verified_finding_and_check_response_is_unchanged(tmp_path):
    dataset = write_complete_dataset(tmp_path)
    settings = Settings(_env_file=None, ddinter_data_dir=tmp_path, openfda_api_key=None)
    analysis_service = InteractionService(
        dataset,
        settings,
        rxnorm_factory=rxnorm_factory({"alpha": confident("Alpha"), "beta": confident("Beta")}),
    )
    explanation_service = ExplanationService(
        InteractionGraph.from_dataset(dataset),
        OpenFdaEvidenceService(settings),
        GeminiExplanationService(settings),
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_analysis_service] = lambda: analysis_service
    app.dependency_overrides[get_explanation_service] = lambda: explanation_service

    with TestClient(app) as client:
        checked = client.post(
            "/analysis/check",
            json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Beta"}]},
        )
        assert checked.status_code == 200
        report = checked.json()
        assert report["findings"][0]["severity"] == "Major"
        assert report["explanationStatus"] == "not_available_no_source_text"

        explained = client.post(
            "/analysis/explain",
            json={"medicineA": "Alpha", "medicineB": "Beta"},
        )
        assert explained.status_code == 200
        body = explained.json()
        assert body["ddinterEdge"]["sourceIds"] == ["SYN1/SYN2"]
        assert body["fdaEvidence"]["retrievalStatus"] == "evidence_unavailable"
        assert body["aiExplanation"]["status"] == "not_requested_insufficient_evidence"
        assert "api_key=" not in explained.text.lower()

        invalid = client.post("/analysis/explain", json={"medicineA": "Alpha", "medicineB": "Zeta"})
        assert invalid.status_code == 422
        assert invalid.json()["error"]["code"] == "unknown_ddinter_finding"
