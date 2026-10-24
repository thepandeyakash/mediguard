"""RxNorm (RxNav REST) client for conservative medicine-name resolution.

Verified against the official RxNorm API documentation on 2026-10-24:

- ``GET /REST/rxcui.json?name={name}&search=2`` performs an exact-or-normalized
  name search (word order, punctuation, inflections, and salt forms ignored).
- ``GET /REST/rxcui/{rxcui}/related.json?tty=IN`` returns ingredient concepts.

The client never performs approximate matching (``search=9``). Multiple
candidates or multiple ingredients are reported as ambiguous; no candidate is
selected silently.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any, Literal

import httpx

from app.core.config import Settings

logger = logging.getLogger(__name__)

USER_AGENT = "MediGuard/0.2 (research prototype; RxNorm name normalization)"

RxNormStatus = Literal["confident", "ambiguous", "unresolved", "failed"]


@dataclass(frozen=True, slots=True)
class RxNormResolution:
    status: RxNormStatus
    rxcui: str | None = None
    canonical_name: str | None = None
    ingredient_names: tuple[str, ...] = ()
    reason: str = "unknown"


class _RxNormFailure(Exception):
    def __init__(self, reason: str, *, retryable: bool) -> None:
        super().__init__(reason)
        self.reason = reason
        self.retryable = retryable


def _string_list(value: Any) -> list[str]:
    if isinstance(value, str):
        return [value]
    if isinstance(value, list):
        return [item for item in value if isinstance(item, str) and item.strip()]
    return []


def _ingredient_names(payload: dict[str, Any]) -> list[str]:
    related_group = payload.get("relatedGroup")
    if not isinstance(related_group, dict):
        return []
    concept_groups = related_group.get("conceptGroup")
    if not isinstance(concept_groups, list):
        return []

    names: list[str] = []
    for group in concept_groups:
        if not isinstance(group, dict) or group.get("tty") != "IN":
            continue
        properties = group.get("conceptProperties")
        if not isinstance(properties, list):
            continue
        for item in properties:
            if not isinstance(item, dict):
                continue
            name = item.get("name")
            if isinstance(name, str) and name.strip():
                names.append(name.strip())
    return names


class RxNormClient:
    """Small async client with bounded retries and defensive JSON validation."""

    def __init__(
        self,
        settings: Settings,
        *,
        backoff_seconds: float = 0.3,
    ) -> None:
        self._settings = settings
        self._backoff_seconds = backoff_seconds
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> RxNormClient:
        timeout = httpx.Timeout(self._settings.rxnorm_timeout_seconds)
        self._client = httpx.AsyncClient(
            base_url=self._settings.rxnorm_base_url,
            timeout=timeout,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        return self

    async def __aexit__(self, *_: object) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def _get_json(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        if self._client is None:
            raise RuntimeError("RxNormClient must be used as an async context manager")

        last_reason = "unavailable"
        attempts = self._settings.rxnorm_max_attempts
        for attempt in range(1, attempts + 1):
            try:
                response = await self._client.get(path, params=params)
            except httpx.TimeoutException:
                last_reason = "timeout"
                if attempt < attempts:
                    await asyncio.sleep(self._backoff_seconds * (2 ** (attempt - 1)))
                    continue
                raise _RxNormFailure(last_reason, retryable=True) from None
            except httpx.HTTPError:
                last_reason = "unavailable"
                if attempt < attempts:
                    await asyncio.sleep(self._backoff_seconds * (2 ** (attempt - 1)))
                    continue
                raise _RxNormFailure(last_reason, retryable=True) from None

            if response.status_code == 429:
                last_reason = "rate_limited"
                if attempt < attempts:
                    await asyncio.sleep(self._backoff_seconds * (2 ** (attempt - 1)))
                    continue
                raise _RxNormFailure(last_reason, retryable=True)

            if response.status_code >= 500:
                last_reason = "server_error"
                if attempt < attempts:
                    await asyncio.sleep(self._backoff_seconds * (2 ** (attempt - 1)))
                    continue
                raise _RxNormFailure(last_reason, retryable=True)

            if response.status_code >= 400:
                raise _RxNormFailure("client_error", retryable=False)

            try:
                payload = response.json()
            except ValueError:
                raise _RxNormFailure("invalid_response", retryable=False) from None
            if not isinstance(payload, dict):
                raise _RxNormFailure("invalid_response", retryable=False)
            return payload

        raise _RxNormFailure(last_reason, retryable=True)

    async def resolve(self, term: str) -> RxNormResolution:
        """Resolve a medicine name to one unambiguous ingredient, if possible."""

        cleaned = term.strip()
        if not cleaned:
            return RxNormResolution(status="unresolved", reason="blank_name")

        try:
            lookup = await self._get_json(
                "/rxcui.json",
                {"name": cleaned, "search": "2"},
            )
        except _RxNormFailure as failure:
            logger.info("RxNorm name lookup failed (%s)", failure.reason)
            return RxNormResolution(status="failed", reason=failure.reason)

        id_group = lookup.get("idGroup")
        ids = _string_list(id_group.get("rxnormId")) if isinstance(id_group, dict) else []
        unique_ids = list(dict.fromkeys(ids))
        if not unique_ids:
            return RxNormResolution(status="unresolved", reason="no_rxnorm_match")
        if len(unique_ids) > 1:
            return RxNormResolution(
                status="ambiguous",
                reason="multiple_rxnorm_matches",
            )

        rxcui = unique_ids[0]
        try:
            related = await self._get_json(
                f"/rxcui/{rxcui}/related.json",
                {"tty": "IN"},
            )
        except _RxNormFailure as failure:
            logger.info("RxNorm ingredient lookup failed (%s)", failure.reason)
            return RxNormResolution(
                status="failed",
                rxcui=rxcui,
                reason=failure.reason,
            )

        ingredients = tuple(dict.fromkeys(_ingredient_names(related)))
        if not ingredients:
            return RxNormResolution(
                status="unresolved",
                rxcui=rxcui,
                reason="no_ingredient",
            )
        if len(ingredients) > 1:
            return RxNormResolution(
                status="ambiguous",
                rxcui=rxcui,
                ingredient_names=ingredients,
                reason="multiple_ingredients",
            )

        return RxNormResolution(
            status="confident",
            rxcui=rxcui,
            canonical_name=ingredients[0],
            ingredient_names=ingredients,
            reason="matched",
        )
