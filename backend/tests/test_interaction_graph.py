"""Tests for the small DDInter-derived graph view."""

from __future__ import annotations

from app.services.interaction_graph import InteractionGraph
from tests.ddinter_fixtures import write_default_dataset


def test_graph_deduplicates_unordered_edge_and_keeps_provenance(tmp_path):
    graph = InteractionGraph.from_dataset(write_default_dataset(tmp_path))

    alpha_beta = graph.find_edge("Alpha", "Beta")
    reverse = graph.find_edge("Beta", "Alpha")

    assert alpha_beta is reverse
    assert alpha_beta is not None
    assert alpha_beta.severity_raw == "Major"
    assert alpha_beta.source_ids == ("SYN1/SYN2",)
    assert alpha_beta.source_files == (
        "ddinter_downloads_code_A.csv",
        "ddinter_downloads_code_D.csv",
    )
    assert len(graph.edges) == 3
    assert graph.find_edge("Alpha", "Alpha") is None
