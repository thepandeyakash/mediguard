"""API tests for /analysis/check and /analysis/drug-names."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.analysis import get_analysis_service
from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.ddinter import clear_dataset_cache
from app.services.interactions import InteractionService
from app.services.rxnorm import RxNormResolution
from tests.ddinter_fixtures import (
    confident,
    rxnorm_factory,
    write_complete_dataset,
    write_default_dataset,
)


@contextmanager
def build_client(
    tmp_path: Path,
    *,
    mapping: dict[str, RxNormResolution] | None = None,
    default: RxNormResolution | None = None,
    dataset=None,
    settings: Settings | None = None,
) -> Iterator[TestClient]:
    settings = settings or Settings(_env_file=None, ddinter_data_dir=tmp_path)
    dataset = dataset or write_complete_dataset(tmp_path)
    service = InteractionService(
        dataset,
        settings,
        rxnorm_factory=rxnorm_factory(mapping, default),
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_analysis_service] = lambda: service
    with TestClient(app) as client:
        yield client


@pytest.fixture
def analysis_client(tmp_path: Path) -> Iterator[TestClient]:
    with build_client(
        tmp_path,
        mapping={
            "alpha": confident("Alpha"),
            "beta": confident("Beta"),
            "gamma": confident("Gamma"),
        },
    ) as client:
        yield client


def test_check_returns_typed_finding_with_evidence(analysis_client: TestClient) -> None:
    response = analysis_client.post(
        "/analysis/check",
        json={
            "medicines": [
                {"rawName": "Alpha", "ddinterName": "Alpha"},
                {"rawName": "Beta", "ddinterName": "Beta"},
            ]
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert body["dataset"]["uniquePairs"] == 3
    assert body["dataset"]["filesLoaded"] == 8
    assert body["pairsChecked"] == 1
    assert body["pairsWithoutRecords"] == 0
    assert body["findings"][0]["medicineA"] == "Alpha"
    assert body["findings"][0]["severity"] == "Major"
    assert body["findings"][0]["severityRaw"] == "Major"
    assert body["findings"][0]["sourceDescription"] is None
    assert body["findings"][0]["evidence"][0]["identifier"] == "SYN1/SYN2"
    assert body["findings"][0]["evidence"][0]["files"] == ["ddinter_downloads_code_A.csv"]
    assert body["explanationStatus"] == "not_available_no_source_text"
    assert "does not establish" in body["noMatchMessage"]
    assert "disclaimer" in body


def test_check_matches_automatic_names_and_unknown_severity(
    analysis_client: TestClient,
) -> None:
    response = analysis_client.post(
        "/analysis/check",
        json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Gamma"}]},
    )

    assert response.status_code == 200
    body = response.json()
    finding = body["findings"][0]
    assert finding["severity"] is None
    assert finding["severityRaw"] == "Unknown"
    assert "Severity unavailable" in finding["severityDefinition"]


def test_check_reports_unresolved_names_and_partial_status(tmp_path: Path) -> None:
    with build_client(
        tmp_path,
        mapping={"alpha": confident("Alpha")},
        default=RxNormResolution(status="unresolved", reason="no_rxnorm_match"),
    ) as client:
        response = client.post(
            "/analysis/check",
            json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Mystery Brand"}]},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "partial"
    assert len(body["unresolved"]) == 1
    assert body["unresolved"][0]["status"] == "unresolved"
    assert body["pairsChecked"] == 0


def test_check_rejects_empty_and_blank_requests(analysis_client: TestClient) -> None:
    empty = analysis_client.post("/analysis/check", json={"medicines": []})
    blank = analysis_client.post(
        "/analysis/check",
        json={"medicines": [{"rawName": "   "}]},
    )

    assert empty.status_code == 422
    assert blank.status_code == 422
    assert empty.json()["error"]["code"] == "invalid_request"


def test_check_rejects_unknown_manual_ddinter_name(analysis_client: TestClient) -> None:
    response = analysis_client.post(
        "/analysis/check",
        json={
            "medicines": [
                {"rawName": "Entry", "ddinterName": "Not A Real Name"},
            ]
        },
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_ddinter_name"


def test_check_returns_503_when_dataset_is_unavailable(tmp_path: Path) -> None:
    empty_dir = tmp_path / "empty"
    empty_dir.mkdir()
    settings = Settings(_env_file=None, ddinter_data_dir=empty_dir)
    clear_dataset_cache()

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as client:
        response = client.post(
            "/analysis/check",
            json={"medicines": [{"rawName": "Alpha"}]},
        )

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "dataset_unavailable"
    assert "Traceback" not in response.text


def test_autocomplete_returns_real_loaded_names(analysis_client: TestClient) -> None:
    response = analysis_client.get("/analysis/drug-names", params={"q": "alp"})

    assert response.status_code == 200
    body = response.json()
    assert body["query"] == "alp"
    assert body["suggestions"] == [
        {"name": "Alpha", "ddinterId": "SYN1"},
    ]


def test_autocomplete_handles_no_matches_and_invalid_query(
    analysis_client: TestClient,
) -> None:
    none = analysis_client.get("/analysis/drug-names", params={"q": "zzzz"})
    missing = analysis_client.get("/analysis/drug-names")

    assert none.status_code == 200
    assert none.json()["suggestions"] == []
    assert missing.status_code == 422


def test_check_deduplicates_duplicate_names(analysis_client: TestClient) -> None:
    response = analysis_client.post(
        "/analysis/check",
        json={
            "medicines": [
                {"rawName": "Alpha", "ddinterName": "Alpha"},
                {"rawName": "alpha", "ddinterName": "Alpha"},
                {"rawName": "Beta", "ddinterName": "Beta"},
            ]
        },
    )

    assert response.status_code == 200
    assert response.json()["pairsChecked"] == 1


def test_check_does_not_expose_dataset_paths_or_secrets(
    analysis_client: TestClient,
) -> None:
    response = analysis_client.post(
        "/analysis/check",
        json={
            "medicines": [
                {"rawName": "Alpha", "ddinterName": "Alpha"},
                {"rawName": "Beta", "ddinterName": "Beta"},
            ]
        },
    )

    body = response.text.lower()
    assert "ddinter_data_dir" not in body
    assert "api_key" not in body
    assert "gemini" not in body


def test_partial_dataset_is_reported_in_response(tmp_path: Path) -> None:
    dataset = write_default_dataset(tmp_path)
    with build_client(
        tmp_path,
        dataset=dataset,
        mapping={"alpha": confident("Alpha"), "beta": confident("Beta")},
    ) as client:
        response = client.post(
            "/analysis/check",
            json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Beta"}]},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "partial"
    assert body["dataset"]["partial"] is True
    assert len(body["dataset"]["filesMissing"]) == 6
