"""Mocked openFDA label evidence tests; no live credentials or network required."""

from __future__ import annotations

import asyncio

import httpx
import pytest

from app.core.config import Settings
from app.services.openfda import OpenFdaEvidenceService


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "_env_file": None,
        "openfda_api_key": "test-openfda-key",
        "openfda_base_url": "https://fda.test",
    }
    values.update(overrides)
    return Settings(**values)  # type: ignore[arg-type]


def run(service: OpenFdaEvidenceService):
    return asyncio.run(service.evidence_for_pair("Alpha", "Beta"))


def make_service(
    response: httpx.Response | None = None,
    *,
    raises: Exception | None = None,
    settings: Settings | None = None,
) -> tuple[OpenFdaEvidenceService, list[httpx.Request]]:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if raises is not None:
            raise raises
        assert response is not None
        return response

    return (
        OpenFdaEvidenceService(
            settings or make_settings(),
            transport=httpx.MockTransport(handler),
        ),
        calls,
    )


def label(*, text: str, names: list[str] | None = None) -> dict[str, object]:
    return {
        "set_id": "SET-ALPHA",
        "openfda": {
            "generic_name": names or ["Alpha"],
            "substance_name": names or ["Alpha"],
        },
        "drug_interactions": [text],
        "warnings": ["General label warning."],
        "precautions": ["Use care."],
        "contraindications": ["None listed."],
    }


def test_exact_single_ingredient_label_yields_partner_specific_evidence():
    service, calls = make_service(
        httpx.Response(200, json={"results": [label(text="Alpha interacts with Beta.")]})
    )

    result = run(service)

    assert len(calls) == 2
    assert result.retrieval_status == "available"
    assert result.evidence_status == "supporting_label_evidence_found"
    assert result.excerpts[0].section == "drug_interactions"
    assert result.excerpts[0].explicitly_names_partner is True
    assert result.excerpts[0].label_id == "SET-ALPHA"
    assert "api_key=" not in result.excerpts[0].source_link
    assert "test-openfda-key" not in result.model_dump_json()


def test_salt_form_generic_name_matches_canonical_ingredient_and_warnings_section():
    service, _ = make_service(
        httpx.Response(
            200,
            json={
                "results": [
                    {
                        "set_id": "SET-WARFARIN",
                        "openfda": {
                            "generic_name": ["WARFARIN SODIUM"],
                            "substance_name": ["WARFARIN SODIUM"],
                        },
                        "warnings_and_cautions": [
                            "Warfarin use with ibuprofen may increase bleeding risk."
                        ],
                    }
                ]
            },
        )
    )

    result = asyncio.run(service.evidence_for_pair("Warfarin", "Ibuprofen"))

    assert result.evidence_status == "supporting_label_evidence_found"
    assert result.excerpts[0].section == "warnings_and_cautions"
    assert result.excerpts[0].explicitly_names_partner is True


def test_general_warning_and_combination_label_are_not_pair_specific_evidence():
    service, _ = make_service(
        httpx.Response(
            200,
            json={
                "results": [
                    label(text="Monitor patients closely."),
                    label(text="Alpha and Beta combination.", names=["Alpha", "Beta"]),
                ]
            },
        )
    )

    result = run(service)

    assert result.retrieval_status == "available"
    assert result.evidence_status == "general_label_warning_only"
    assert result.ambiguous_label_count == 2
    assert all(item.label_id == "SET-ALPHA" for item in result.excerpts)


@pytest.mark.parametrize(
    ("response", "reason"),
    [
        (httpx.Response(404, json={"error": {"code": "NOT_FOUND"}}), "no_results"),
        (
            httpx.Response(429, json={"error": {"code": "RATE_LIMIT"}}),
            "openfda_request_unavailable",
        ),
        (httpx.Response(500, json={}), "openfda_request_unavailable"),
        (httpx.Response(200, json=[]), "openfda_malformed_response"),
    ],
)
def test_unavailable_or_malformed_responses_are_safe(response: httpx.Response, reason: str):
    service, _ = make_service(response)

    result = run(service)

    if reason == "no_results":
        assert result.retrieval_status == "available"
        assert result.evidence_status == "insufficient_evidence"
    else:
        assert result.retrieval_status == "evidence_unavailable"
        assert result.evidence_status == "insufficient_evidence"
        assert "api_key=" not in (result.retrieval_reason or "")


def test_timeout_and_missing_key_never_expose_credentials():
    timeout_service, _ = make_service(raises=httpx.ReadTimeout("timeout"))
    missing_service, _ = make_service(settings=make_settings(openfda_api_key=None))
    timed_out = run(timeout_service)
    missing_key = run(missing_service)

    assert timed_out.retrieval_status == "evidence_unavailable"
    assert missing_key.retrieval_status == "evidence_unavailable"
    assert missing_key.retrieval_reason == "openfda_not_configured"
