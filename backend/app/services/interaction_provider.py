"""Interface reserved for Stage 2 interaction lookup.

No implementation is registered or called in Stage 1. A future service can
implement this protocol with the local DDInter dataset and other cited sources.
"""

from collections.abc import Sequence
from typing import Protocol, runtime_checkable

from app.schemas.analysis import InteractionFinding


@runtime_checkable
class DrugInteractionProvider(Protocol):
    """A source of evidence-backed drug-interaction findings."""

    name: str

    async def find_interactions(
        self,
        medicines: Sequence[str],
    ) -> list[InteractionFinding]:
        """Return findings for the given medicine names.

        Implementations should only emit findings supported by their source
        data and should attach ``EvidenceRef`` entries. An empty list is a valid
        result; it must not be presented as proof that no interaction exists.
        """
        ...
