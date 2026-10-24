"""RxNorm client behavior with mocked HTTP; no live network calls."""

from __future__ import annotations

import asyncio

import httpx
import respx

from app.core.config import Settings
from app.services.rxnorm import RxNormClient, RxNormResolution


def run_resolve(settings: Settings, term: str) -> RxNormResolution:
    async def run() -> RxNormResolution:
        async with RxNormClient(settings, backoff_seconds=0) as client:
            return await client.resolve(term)

    return asyncio.run(run())


@respx.mock
def test_confident_ingredient_resolution(settings: Settings) -> None:
    respx.get(
        "https://rxnav.nlm.nih.gov/REST/rxcui.json",
        params={"name": "Crocin", "search": "2"},
    ).mock(
        return_value=httpx.Response(
            200,
            json={"idGroup": {"name": "Crocin", "rxnormId": ["2262278"]}},
        )
    )
    respx.get(
        "https://rxnav.nlm.nih.gov/REST/rxcui/2262278/related.json",
        params={"tty": "IN"},
    ).mock(
        return_value=httpx.Response(
            200,
            json={
                "relatedGroup": {
                    "conceptGroup": [
                        {
                            "tty": "IN",
                            "conceptProperties": [{"rxcui": "161", "name": "acetaminophen"}],
                        }
                    ]
                }
            },
        )
    )

    result = run_resolve(settings, "Crocin")

    assert result.status == "confident"
    assert result.rxcui == "2262278"
    assert result.canonical_name == "acetaminophen"


@respx.mock
def test_multiple_rxcui_candidates_are_ambiguous(settings: Settings) -> None:
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json").mock(
        return_value=httpx.Response(
            200,
            json={"idGroup": {"rxnormId": ["111", "222"]}},
        )
    )

    result = run_resolve(settings, "Ambiguous")

    assert result.status == "ambiguous"
    assert result.reason == "multiple_rxnorm_matches"
    assert result.rxcui is None


@respx.mock
def test_no_rxcui_is_unresolved(settings: Settings) -> None:
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json").mock(
        return_value=httpx.Response(200, json={"idGroup": {}})
    )

    result = run_resolve(settings, "Unknown Brand")

    assert result.status == "unresolved"
    assert result.reason == "no_rxnorm_match"


@respx.mock
def test_combination_product_returns_multiple_ingredients(settings: Settings) -> None:
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json").mock(
        return_value=httpx.Response(200, json={"idGroup": {"rxnormId": ["151392"]}})
    )
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui/151392/related.json").mock(
        return_value=httpx.Response(
            200,
            json={
                "relatedGroup": {
                    "conceptGroup": [
                        {
                            "tty": "IN",
                            "conceptProperties": [
                                {"rxcui": "723", "name": "amoxicillin"},
                                {"rxcui": "48203", "name": "clavulanate"},
                            ],
                        }
                    ]
                }
            },
        )
    )

    result = run_resolve(settings, "Augmentin")

    assert result.status == "ambiguous"
    assert result.ingredient_names == ("amoxicillin", "clavulanate")
    assert result.canonical_name is None


@respx.mock
def test_missing_ingredient_group_is_unresolved(settings: Settings) -> None:
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json").mock(
        return_value=httpx.Response(200, json={"idGroup": {"rxnormId": ["42"]}})
    )
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui/42/related.json").mock(
        return_value=httpx.Response(200, json={"relatedGroup": {}})
    )

    result = run_resolve(settings, "OddConcept")

    assert result.status == "unresolved"
    assert result.reason == "no_ingredient"


@respx.mock
def test_server_error_is_retried_then_succeeds(settings: Settings) -> None:
    route = respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json")
    route.side_effect = [
        httpx.Response(503),
        httpx.Response(200, json={"idGroup": {"rxnormId": ["723"]}}),
    ]
    respx.get("https://rxnav.nlm.nih.gov/REST/rxcui/723/related.json").mock(
        return_value=httpx.Response(
            200,
            json={
                "relatedGroup": {
                    "conceptGroup": [
                        {
                            "tty": "IN",
                            "conceptProperties": [{"rxcui": "723", "name": "amoxicillin"}],
                        }
                    ]
                }
            },
        )
    )

    result = run_resolve(settings, "Amoxicillin")

    assert result.status == "confident"
    assert route.call_count == 2


@respx.mock
def test_timeout_is_bounded_and_reported(settings: Settings) -> None:
    route = respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json")
    route.side_effect = httpx.TimeoutException("timed out")

    result = run_resolve(settings, "Slow")

    assert result.status == "failed"
    assert result.reason == "timeout"
    assert route.call_count == settings.rxnorm_max_attempts


@respx.mock
def test_malformed_json_fails_without_retry(settings: Settings) -> None:
    route = respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json")
    route.mock(return_value=httpx.Response(200, text="not-json"))

    result = run_resolve(settings, "Broken")

    assert result.status == "failed"
    assert result.reason == "invalid_response"
    assert route.call_count == 1


@respx.mock
def test_client_error_is_not_retried(settings: Settings) -> None:
    route = respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json")
    route.mock(return_value=httpx.Response(400))

    result = run_resolve(settings, "Bad")

    assert result.status == "failed"
    assert result.reason == "client_error"
    assert route.call_count == 1


@respx.mock
def test_rate_limit_is_retried_and_reported(settings: Settings) -> None:
    route = respx.get("https://rxnav.nlm.nih.gov/REST/rxcui.json")
    route.mock(return_value=httpx.Response(429))

    result = run_resolve(settings, "Limited")

    assert result.status == "failed"
    assert result.reason == "rate_limited"
    assert route.call_count == settings.rxnorm_max_attempts
