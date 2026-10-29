"""Defensive retrieval of FDA drug-label evidence for one DDInter pair.

Only official openFDA label data is retrieved.  Matching and evidence status
are deterministic; this module never infers drug classes or clinical advice.
"""

from __future__ import annotations

import asyncio
import logging
import re
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Any, Final, Literal

import httpx

from app.core.config import Settings
from app.schemas.explanation import FdaEvidenceResult, FdaLabelExcerpt, LabelSection
from app.services.medicine_names import normalize_name

logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

LABEL_ENDPOINT: Final[str] = "/drug/label.json"
LABEL_SECTIONS: Final[tuple[LabelSection, ...]] = (
    "drug_interactions",
    "warnings",
    "warnings_and_cautions",
    "precautions",
    "contraindications",
)
MAX_CACHE_ENTRIES: Final[int] = 64
CACHE_SECONDS: Final[float] = 300.0
SALT_SUFFIXES: Final[frozenset[str]] = frozenset(
    {"sodium", "potassium", "calcium", "magnesium", "hydrochloride", "sulfate"}
)
_service_cache: dict[tuple[str, float, int, str], OpenFdaEvidenceService] = {}
_service_cache_lock = threading.Lock()


@dataclass(frozen=True, slots=True)
class _CacheEntry:
    created_at: float
    result: FdaEvidenceResult


def _string_list(value: Any) -> tuple[str, ...]:
    if isinstance(value, str) and value.strip():
        return (value.strip(),)
    if isinstance(value, list):
        return tuple(item.strip() for item in value if isinstance(item, str) and item.strip())
    return ()


def _label_identity(label: dict[str, Any]) -> str | None:
    for field in ("set_id", "id", "application_number", "product_ndc"):
        values = _string_list(label.get(field))
        if values:
            return values[0]
    return None


def _safe_source_link(label_id: str) -> str:
    del label_id
    return "https://api.fda.gov/drug/label.json"


def _explicitly_mentions(text: str, partner: str) -> bool:
    normalized_partner = normalize_name(partner)
    if not normalized_partner:
        return False
    pattern = rf"(?<![\w]){re.escape(normalized_partner)}(?![\w])"
    return re.search(pattern, normalize_name(text), flags=re.IGNORECASE) is not None


def _same_single_ingredient(candidate: str, ingredient: str) -> bool:
    """Allow one conventional salt suffix, but never a multi-ingredient label."""

    if candidate == ingredient:
        return True
    candidate_terms = candidate.split()
    ingredient_terms = ingredient.split()
    return (
        candidate_terms[: len(ingredient_terms)] == ingredient_terms
        and len(candidate_terms) == len(ingredient_terms) + 1
        and candidate_terms[-1] in SALT_SUFFIXES
    )


class OpenFdaEvidenceService:
    """Small cached client that returns only verified, deterministic label evidence."""

    def __init__(
        self,
        settings: Settings,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._transport = transport
        self._cache: OrderedDict[tuple[str, str], _CacheEntry] = OrderedDict()
        self._cache_lock = asyncio.Lock()
        self._request_limit = asyncio.Semaphore(2)

    async def evidence_for_pair(self, ingredient_a: str, ingredient_b: str) -> FdaEvidenceResult:
        key = (normalize_name(ingredient_a), normalize_name(ingredient_b))
        if not all(key):
            return self._unavailable("invalid_ingredient")
        cached = await self._cached(key)
        if cached is not None:
            return cached
        if not self._settings.openfda_configured:
            result = self._unavailable("openfda_not_configured")
        else:
            first, second = await asyncio.gather(
                self._evidence_for_ingredient(ingredient_a, ingredient_b),
                self._evidence_for_ingredient(ingredient_b, ingredient_a),
            )
            result = self._combine(first, second)
        await self._store(key, result)
        return result

    async def _cached(self, key: tuple[str, str]) -> FdaEvidenceResult | None:
        async with self._cache_lock:
            item = self._cache.get(key)
            if item is None or time.monotonic() - item.created_at > CACHE_SECONDS:
                self._cache.pop(key, None)
                return None
            self._cache.move_to_end(key)
            return item.result

    async def _store(self, key: tuple[str, str], result: FdaEvidenceResult) -> None:
        async with self._cache_lock:
            self._cache[key] = _CacheEntry(time.monotonic(), result)
            self._cache.move_to_end(key)
            while len(self._cache) > MAX_CACHE_ENTRIES:
                self._cache.popitem(last=False)

    async def _evidence_for_ingredient(
        self,
        ingredient: str,
        partner: str,
    ) -> FdaEvidenceResult:
        payload = await self._fetch_labels(ingredient)
        if payload is None:
            return self._unavailable("openfda_request_unavailable")
        results = payload.get("results")
        if not isinstance(results, list):
            return self._unavailable("openfda_malformed_response")
        excerpts: list[FdaLabelExcerpt] = []
        ambiguous_count = 0
        for label in results[: self._settings.openfda_result_limit]:
            if not isinstance(label, dict):
                continue
            verified, ambiguous = self._is_verified_single_ingredient(label, ingredient)
            if ambiguous:
                ambiguous_count += 1
            if not verified:
                continue
            label_id = _label_identity(label)
            if label_id is None:
                continue
            source_link = _safe_source_link(label_id)
            for section in LABEL_SECTIONS:
                for text in _string_list(label.get(section)):
                    excerpts.append(
                        FdaLabelExcerpt(
                            excerpt_id=f"fda-{label_id}-{section}-{len(excerpts) + 1}",
                            label_id=label_id,
                            source_link=source_link,
                            section=section,
                            text=text,
                            explicitly_names_partner=_explicitly_mentions(text, partner),
                        )
                    )
        specific_sections = {"drug_interactions", "warnings", "warnings_and_cautions"}
        has_pair_mention = any(
            item.explicitly_names_partner for item in excerpts if item.section in specific_sections
        )
        if has_pair_mention:
            status: Literal[
                "supporting_label_evidence_found",
                "general_label_warning_only",
                "insufficient_evidence",
            ] = "supporting_label_evidence_found"
        elif excerpts:
            status = "general_label_warning_only"
        else:
            status = "insufficient_evidence"
        return FdaEvidenceResult(
            retrieval_status="available",
            evidence_status=status,
            ambiguous_label_count=ambiguous_count,
            excerpts=excerpts,
        )

    async def _fetch_labels(self, ingredient: str) -> dict[str, Any] | None:
        secret = self._settings.openfda_api_key
        if secret is None:
            return None
        params = {
            "search": f'openfda.generic_name:"{ingredient}"',
            "limit": str(self._settings.openfda_result_limit),
            "api_key": secret.get_secret_value(),
        }
        try:
            async with (
                self._request_limit,
                httpx.AsyncClient(
                    base_url=self._settings.openfda_base_url,
                    timeout=httpx.Timeout(self._settings.openfda_timeout_seconds),
                    headers={"Accept": "application/json", "User-Agent": "MediGuard/0.2"},
                    transport=self._transport,
                ) as client,
            ):
                response = await client.get(LABEL_ENDPOINT, params=params)
                if response.status_code == 404:
                    return {"results": []}
                if response.status_code >= 400:
                    return None
                parsed = response.json()
        except (httpx.HTTPError, ValueError):
            return None
        return parsed if isinstance(parsed, dict) else None

    @staticmethod
    def _is_verified_single_ingredient(label: dict[str, Any], ingredient: str) -> tuple[bool, bool]:
        openfda = label.get("openfda")
        if not isinstance(openfda, dict):
            return False, False
        candidates = {
            normalize_name(value)
            for field in ("generic_name", "substance_name")
            for value in _string_list(openfda.get(field))
            if normalize_name(value)
        }
        if len(candidates) != 1:
            return False, bool(candidates)
        candidate = next(iter(candidates))
        return _same_single_ingredient(candidate, normalize_name(ingredient)), False

    @staticmethod
    def _unavailable(reason: str) -> FdaEvidenceResult:
        return FdaEvidenceResult(
            retrieval_status="evidence_unavailable",
            evidence_status="insufficient_evidence",
            retrieval_reason=reason,
        )

    @staticmethod
    def _combine(first: FdaEvidenceResult, second: FdaEvidenceResult) -> FdaEvidenceResult:
        results = (first, second)
        excerpts = [excerpt for result in results for excerpt in result.excerpts]
        ambiguous_count = sum(result.ambiguous_label_count for result in results)
        if any(result.retrieval_status == "available" for result in results):
            if any(
                result.evidence_status == "supporting_label_evidence_found" for result in results
            ):
                status = "supporting_label_evidence_found"
            elif excerpts:
                status = "general_label_warning_only"
            else:
                status = "insufficient_evidence"
            return FdaEvidenceResult(
                retrieval_status="available",
                evidence_status=status,
                ambiguous_label_count=ambiguous_count,
                excerpts=excerpts,
            )
        return OpenFdaEvidenceService._unavailable("openfda_request_unavailable")


def get_openfda_evidence_service(settings: Settings) -> OpenFdaEvidenceService:
    """Return a process-local service so the bounded evidence cache survives requests."""

    secret = settings.openfda_api_key.get_secret_value() if settings.openfda_api_key else ""
    key = (
        settings.openfda_base_url,
        settings.openfda_timeout_seconds,
        settings.openfda_result_limit,
        secret,
    )
    with _service_cache_lock:
        service = _service_cache.get(key)
        if service is None:
            service = OpenFdaEvidenceService(settings)
            _service_cache[key] = service
        return service
