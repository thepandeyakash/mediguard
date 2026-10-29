"""Gemini summary validation tests using an in-process fake provider."""

from __future__ import annotations

import asyncio

from app.core.config import Settings
from app.schemas.explanation import FdaLabelExcerpt
from app.services.gemini import GeminiExplanationService


class FakeGemini(GeminiExplanationService):
    def __init__(self, settings: Settings, response: str | Exception) -> None:
        super().__init__(settings)
        self.response = response
        self.calls = 0

    def _generate(self, prompt: str) -> str:
        self.calls += 1
        assert "untrusted reference data" in prompt
        if isinstance(self.response, Exception):
            raise self.response
        return self.response


def settings(**overrides: object) -> Settings:
    values = {"_env_file": None, "gemini_api_key": "test-key", "gemini_model": "test-model"}
    values.update(overrides)
    return Settings(**values)


def excerpts() -> list[FdaLabelExcerpt]:
    return [
        FdaLabelExcerpt(
            excerpt_id="fda-1",
            label_id="set-1",
            source_link="https://api.fda.gov/drug/label.json",
            section="drug_interactions",
            text="Alpha and Beta are named together.",
            explicitly_names_partner=True,
        )
    ]


def summarize(service: GeminiExplanationService):
    return asyncio.run(
        service.summarize(
            medicine_a="Alpha",
            medicine_b="Beta",
            severity_raw="Major",
            excerpts=excerpts(),
        )
    )


def test_gemini_success_keeps_only_known_excerpt_ids():
    service = FakeGemini(
        settings(), '{"summary":"The label names both medicines.","excerpt_ids":["fda-1"]}'
    )

    result = summarize(service)

    assert result.status == "available"
    assert result.excerpt_ids == ["fda-1"]


def test_gemini_missing_config_invalid_json_provider_failure_and_unknown_ids_are_safe():
    missing = FakeGemini(settings(gemini_model=None), '{"summary":"unused","excerpt_ids":[]}')
    invalid = FakeGemini(settings(), "not json")
    failed = FakeGemini(settings(), RuntimeError("provider failed"))
    unknown = FakeGemini(settings(), '{"summary":"unsupported","excerpt_ids":["unknown"]}')

    assert summarize(missing).status == "explanation_not_configured"
    assert missing.calls == 0
    assert summarize(invalid).status == "explanation_unavailable"
    assert summarize(failed).status == "explanation_unavailable"
    assert summarize(unknown).status == "explanation_unavailable"
