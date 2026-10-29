"""A lightweight, DDInter-derived undirected interaction graph.

This is an in-memory view of the already-loaded partial DDInter export, not a
DrugBank/KEGG knowledge graph and not a new source of clinical assertions.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.services.ddinter import DDInterDataset, DDInterRecord
from app.services.medicine_names import normalize_name


@dataclass(frozen=True, slots=True)
class InteractionGraphEdge:
    """One canonical undirected pair, retaining its source records."""

    name_a: str
    name_b: str
    records: tuple[DDInterRecord, ...]

    @property
    def severity_raw(self) -> str:
        levels = {record.level for record in self.records}
        return next(iter(levels)) if len(levels) == 1 else "Conflicting"

    @property
    def source_ids(self) -> tuple[str, ...]:
        return tuple(f"{record.id_a}/{record.id_b}" for record in self.records)

    @property
    def source_files(self) -> tuple[str, ...]:
        return tuple(sorted({path for record in self.records for path in record.source_files}))


@dataclass(frozen=True, slots=True)
class InteractionGraph:
    """Nodes and canonical unordered edges derived from a ``DDInterDataset``."""

    nodes: tuple[str, ...]
    edges: dict[tuple[str, str], InteractionGraphEdge]
    partial_dataset: bool

    @classmethod
    def from_dataset(cls, dataset: DDInterDataset) -> InteractionGraph:
        edges: dict[tuple[str, str], InteractionGraphEdge] = {}
        for key, records in dataset.records_by_pair.items():
            if not records:
                continue
            edges[key] = InteractionGraphEdge(
                name_a=records[0].name_a,
                name_b=records[0].name_b,
                records=records,
            )
        return cls(
            nodes=tuple(item.name for item in dataset.names),
            edges=edges,
            partial_dataset=dataset.stats.partial,
        )

    def find_edge(self, name_a: str, name_b: str) -> InteractionGraphEdge | None:
        first = normalize_name(name_a)
        second = normalize_name(name_b)
        if not first or not second or first == second:
            return None
        key = (first, second) if first <= second else (second, first)
        return self.edges.get(key)
