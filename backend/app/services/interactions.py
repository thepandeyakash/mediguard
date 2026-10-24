"""RxNorm-assisted name resolution and pairwise DDInter lookup.

Only exact normalized DDInter names are used for interaction matching. RxNorm
provides a conservative, unambiguous ingredient name; unresolved or ambiguous
entries are reported to the client and excluded from pair checks. Nothing is
guessed, and no clinical interpretation is generated.
"""

from __future__ import annotations

from collections.abc import Callable
from contextlib import AbstractAsyncContextManager
from itertools import combinations
from typing import Protocol

from app.core.config import Settings
from app.core.errors import ApiError
from app.schemas.analysis import (
    NO_MATCH_MESSAGE,
    AnalysisReport,
    DatasetInfo,
    DrugNameSuggestion,
    EvidenceRef,
    InteractionFinding,
    MedicineInput,
    MedicineResolution,
)
from app.services.ddinter import (
    DATASET_SOURCE,
    DATASET_URL,
    DDInterDataset,
    DDInterRecord,
    DrugName,
)
from app.services.medicine_names import lookup_name, normalize_name
from app.services.rxnorm import RxNormClient, RxNormResolution

SEVERITY_DEFINITIONS: dict[str, str] = {
    "Major": (
        "DDInter category definition: life-threatening and/or requiring medical "
        "treatment or intervention to minimise or prevent severe adverse effects."
    ),
    "Moderate": (
        "DDInter category definition: may result in exacerbation of the patient's "
        "disease and/or a change in therapy."
    ),
    "Minor": (
        "DDInter category definition: would limit clinical effects; usually no "
        "change in therapy is needed."
    ),
}
SEVERITY_UNAVAILABLE_DEFINITION = (
    "Severity unavailable: DDInter records this pair with an 'Unknown' level and "
    "provides no severity classification for it."
)
EXPLANATION_NOTE = (
    "The local DDInter bulk export contains no interaction descriptions, mechanisms, "
    "or citations, so no automated explanation is generated. Automated explanations "
    "are disabled in this stage."
)

BASE_LIMITATIONS = [
    (
        "The local DDInter bulk export is a partial dataset covering ATC groups A, B, "
        "D, H, L, P, R, and V. Pairs whose drugs fall only outside those groups may be "
        "absent."
    ),
    (
        "The bulk export provides drug-pair severity levels only. It contains no "
        "interaction description, mechanism, citation, or management advice."
    ),
    (
        "A no-match result means only that no record was found in the available "
        "dataset; it does not establish that the combination is safe."
    ),
    (
        "DDInter 'Unknown' levels are shown as 'Severity unavailable'. Severity is "
        "never inferred from other text."
    ),
    (
        "Medicine-name matching is conservative and exact after RxNorm-assisted "
        "normalization. Unresolved or ambiguous names are not guessed."
    ),
    (
        "No patient-specific factors, doses, allergies, diagnoses, or alternative "
        "medicines are evaluated."
    ),
]


class UnknownDDInterName(Exception):
    """A manual DDInter selection was not an exact name in the loaded dataset."""


class RxNormResolver(Protocol):
    async def resolve(self, term: str) -> RxNormResolution: ...


RxNormClientFactory = Callable[[Settings], AbstractAsyncContextManager[RxNormResolver]]


class InteractionService:
    """Resolve confirmed names and check unique pairs against the loaded dataset."""

    def __init__(
        self,
        dataset: DDInterDataset,
        settings: Settings,
        *,
        rxnorm_factory: RxNormClientFactory = RxNormClient,
    ) -> None:
        self._dataset = dataset
        self._settings = settings
        self._rxnorm_factory = rxnorm_factory

    @property
    def dataset(self) -> DDInterDataset:
        return self._dataset

    def dataset_info(self) -> DatasetInfo:
        stats = self._dataset.stats
        return DatasetInfo(
            source=DATASET_SOURCE,
            url=DATASET_URL,
            files_loaded=len(stats.files_loaded),
            files_expected=stats.files_expected,
            files_missing=list(stats.files_missing),
            file_error_count=len(stats.file_errors),
            rows_loaded=stats.valid_rows,
            invalid_rows=stats.rows_invalid,
            duplicate_rows_collapsed=stats.duplicate_rows_collapsed,
            unique_drugs=stats.unique_drugs,
            unique_pairs=stats.unique_pairs,
            partial=stats.partial,
        )

    def suggest(self, query: str, limit: int = 10) -> list[DrugNameSuggestion]:
        return [
            DrugNameSuggestion(name=entry.name, ddinter_id=entry.ddinter_id)
            for entry in self._dataset.suggest(query, limit)
        ]

    async def analyze(self, medicines: list[MedicineInput]) -> AnalysisReport:
        if len(medicines) > self._settings.max_analysis_medicines:
            raise ApiError(
                422,
                "too_many_medicines",
                f"Check at most {self._settings.max_analysis_medicines} medicines per request.",
            )

        resolutions: list[MedicineResolution] = []
        lookup_cache: dict[str, RxNormResolution] = {}
        rxnorm_failures = 0

        async with self._rxnorm_factory(self._settings) as rxnorm:
            for medicine in medicines:
                if medicine.ddinter_name is not None:
                    resolutions.append(
                        self._manual_resolution(medicine.raw_name, medicine.ddinter_name)
                    )
                    continue

                lookup = lookup_name(medicine.raw_name) or medicine.raw_name.strip()
                cache_key = normalize_name(lookup)
                cached = lookup_cache.get(cache_key)
                if cached is None:
                    cached = await rxnorm.resolve(lookup)
                    lookup_cache[cache_key] = cached

                if cached.status == "failed":
                    rxnorm_failures += 1

                resolutions.append(
                    self._automatic_resolution(
                        raw_name=medicine.raw_name,
                        lookup=lookup,
                        rxnorm=cached,
                    )
                )

        # Pair by unique matched DDInter identity. Duplicate input names cannot
        # create duplicate findings or duplicate pair checks.
        resolved = [item for item in resolutions if item.status == "resolved"]
        unresolved = [item for item in resolutions if item.status != "resolved"]

        identities: dict[str, MedicineResolution] = {}
        for item in resolved:
            if item.ddinter_name is None:
                continue
            key = normalize_name(item.ddinter_name)
            identities.setdefault(key, item)

        findings: list[InteractionFinding] = []
        pairs_checked = 0
        pairs_without_records = 0
        for first, second in combinations(identities.values(), 2):
            pairs_checked += 1
            records = self._dataset.lookup(
                first.ddinter_name or "",
                second.ddinter_name or "",
            )
            if not records:
                pairs_without_records += 1
                continue
            findings.append(
                self._finding(
                    medicine_a=first.raw_name,
                    medicine_b=second.raw_name,
                    matched_a=first.ddinter_name or "",
                    matched_b=second.ddinter_name or "",
                    records=records,
                )
            )

        limitations = list(BASE_LIMITATIONS)
        if self._dataset.stats.partial:
            limitations.append(
                "The local dataset is incomplete: one or more expected DDInter files "
                "are missing or unreadable."
            )
        if unresolved:
            limitations.append(
                f"{len(unresolved)} medicine name(s) could not be resolved and were "
                "excluded from pair checks."
            )
        if len(identities) < 2:
            limitations.append("At least two resolved medicines are needed to check a pair.")
        if rxnorm_failures:
            limitations.append(
                f"RxNorm lookup failed for {rxnorm_failures} name(s); those names were "
                "not matched automatically."
            )
        if findings:
            limitations.append(
                "A matching record establishes that the pair appears in this dataset; "
                "it does not establish the outcome for a specific patient."
            )

        is_partial = bool(
            unresolved or self._dataset.stats.partial or rxnorm_failures or len(identities) < 2
        )

        return AnalysisReport(
            status="partial" if is_partial else "completed",
            dataset=self.dataset_info(),
            medicines=resolutions,
            findings=findings,
            unresolved=unresolved,
            pairs_checked=pairs_checked,
            pairs_without_records=pairs_without_records,
            no_match_message=NO_MATCH_MESSAGE,
            limitations=limitations,
            explanation_status="not_available_no_source_text",
            explanation_note=EXPLANATION_NOTE,
        )

    def _manual_resolution(self, raw_name: str, ddinter_name: str) -> MedicineResolution:
        matches = self._dataset.find_exact(ddinter_name)
        if len(matches) != 1:
            raise UnknownDDInterName(ddinter_name)
        selected: DrugName = matches[0]
        return MedicineResolution(
            raw_name=raw_name,
            lookup_name=lookup_name(raw_name) or raw_name.strip(),
            ddinter_name=selected.name,
            ddinter_id=selected.ddinter_id,
            status="resolved",
            method="manual_selection",
            note=(
                "Manually matched to a DDInter source name. This is a name-matching "
                "choice, not clinical verification."
            ),
        )

    def _automatic_resolution(
        self,
        *,
        raw_name: str,
        lookup: str,
        rxnorm: RxNormResolution,
    ) -> MedicineResolution:
        base = MedicineResolution(
            raw_name=raw_name,
            lookup_name=lookup,
            rxnorm_rxcui=rxnorm.rxcui,
            rxnorm_name=rxnorm.canonical_name,
            ingredient_name=rxnorm.canonical_name,
            status="unresolved",
        )

        if rxnorm.status == "confident" and rxnorm.canonical_name:
            matches = self._dataset.find_exact(rxnorm.canonical_name)
            if len(matches) == 1:
                selected = matches[0]
                return base.model_copy(
                    update={
                        "ddinter_name": selected.name,
                        "ddinter_id": selected.ddinter_id,
                        "status": "resolved",
                        "method": "rxnorm_ingredient",
                        "note": (
                            "Matched through an unambiguous RxNorm ingredient to an "
                            "exact name in the local DDInter list."
                        ),
                    }
                )
            suggestions = self._suggestions([rxnorm.canonical_name, raw_name, lookup])
            return base.model_copy(
                update={
                    "status": "needs_selection",
                    "note": (
                        "RxNorm resolved this entry to an ingredient, but no exact "
                        "DDInter name matched. Select a real DDInter name if "
                        "appropriate."
                    ),
                    "suggestions": suggestions,
                }
            )

        if rxnorm.status == "ambiguous":
            terms = list(rxnorm.ingredient_names) or [raw_name]
            return base.model_copy(
                update={
                    "status": "ambiguous",
                    "ingredient_name": (
                        ", ".join(rxnorm.ingredient_names) if rxnorm.ingredient_names else None
                    ),
                    "rxnorm_name": (
                        rxnorm.ingredient_names[0] if len(rxnorm.ingredient_names) == 1 else None
                    ),
                    "note": (
                        "RxNorm returned more than one candidate or ingredient "
                        "(for example, a combination product). No source name was "
                        "selected automatically."
                    ),
                    "suggestions": self._suggestions(terms),
                }
            )

        if rxnorm.status == "failed":
            return base.model_copy(
                update={
                    "status": "unresolved",
                    "note": (
                        "The RxNorm lookup failed. This name was not matched "
                        "automatically; select a DDInter name manually or leave it "
                        "unresolved."
                    ),
                    "suggestions": self._suggestions([raw_name, lookup]),
                }
            )

        return base.model_copy(
            update={
                "status": "unresolved",
                "note": (
                    "No RxNorm match was found. Select a DDInter name manually if you "
                    "can identify the correct source entry, or leave it unresolved."
                ),
                "suggestions": self._suggestions([raw_name, lookup]),
            }
        )

    def _suggestions(self, terms: list[str], limit: int = 6) -> list[DrugNameSuggestion]:
        suggestions: list[DrugNameSuggestion] = []
        seen: set[str] = set()
        for term in terms:
            if not term:
                continue
            for entry in self._dataset.suggest(term, limit):
                if entry.normalized in seen:
                    continue
                seen.add(entry.normalized)
                suggestions.append(DrugNameSuggestion(name=entry.name, ddinter_id=entry.ddinter_id))
                if len(suggestions) >= limit:
                    return suggestions
        return suggestions

    def _finding(
        self,
        *,
        medicine_a: str,
        medicine_b: str,
        matched_a: str,
        matched_b: str,
        records: tuple[DDInterRecord, ...],
    ) -> InteractionFinding:
        levels = {record.level for record in records}
        severity_raw = next(iter(levels)) if len(levels) == 1 else "Conflicting"
        severity = (
            severity_raw if len(levels) == 1 and severity_raw in SEVERITY_DEFINITIONS else None
        )
        definition = (
            SEVERITY_DEFINITIONS.get(severity)
            if severity is not None
            else SEVERITY_UNAVAILABLE_DEFINITION
        )

        evidence = [
            EvidenceRef(
                source=DATASET_SOURCE,
                url=DATASET_URL,
                identifier=f"{record.id_a}/{record.id_b}",
                files=list(record.source_files),
            )
            for record in records
        ]

        return InteractionFinding(
            medicine_a=medicine_a,
            medicine_b=medicine_b,
            matched_a=matched_a,
            matched_b=matched_b,
            severity=severity,
            severity_raw=severity_raw,
            severity_definition=definition,
            source_description=None,
            evidence=evidence,
        )
