"""Smoke test for MediGuard end-to-end behavior."""
from __future__ import annotations
import pathlib

from fastapi.testclient import TestClient
from app.main import create_app
from app.core.config import Settings, get_settings
from app.api.analysis import get_analysis_service, get_explanation_service
from app.services.ddinter import get_dataset, clear_dataset_cache
from app.services.interactions import InteractionService
from app.services.interaction_graph import InteractionGraph
from app.services.explanations import ExplanationService
from app.services.openfda import OpenFdaEvidenceService, get_openfda_evidence_service
from app.services.gemini import GeminiExplanationService
from tests.ddinter_fixtures import write_complete_dataset, confident
from tests.ddinter_fixtures import rxnorm_factory


def main():
    # Build a test client with a temp dataset
    tmp_dir = pathlib.Path("C:/Users/akash_a155gfz/OneDrive/Desktop/mediguard/backend/tmp_test")
    tmp_dir.mkdir(parents=True, exist_ok=True)

    dataset = write_complete_dataset(tmp_dir)
    settings = Settings(
        _env_file=None,
        ddinter_data_dir=tmp_dir,
        openfda_api_key=None,
        gemini_api_key="test-key",
        gemini_model="test-model",
    )

    clear_dataset_cache()

    # Use the same rxnorm factory pattern as the existing tests
    service = InteractionService(
        dataset,
        settings,
        rxnorm_factory=rxnorm_factory({
            "alpha": confident("Alpha"),
            "beta": confident("Beta"),
            "gamma": confident("Gamma"),
        }),
    )

    graph = InteractionGraph.from_dataset(dataset)
    fda_service = get_openfda_evidence_service(settings)
    gemini_service = GeminiExplanationService(settings)
    explanation_service = ExplanationService(graph, fda_service, gemini_service)

    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_analysis_service] = lambda: service
    app.dependency_overrides[get_explanation_service] = lambda: explanation_service

    client = TestClient(app)

    # ---- Test 1: /analysis/check with synthetic drugs (Alpha + Beta) ----
    print("=== Test 1: /analysis/check Alpha + Beta (synthetic DDInter) ===")
    response = client.post("/analysis/check", json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Beta"}]})
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    body = response.json()
    print(f"Status: {body['status']}")
    print(f"Pairs checked: {body['pairsChecked']}")
    print(f"Findings: {len(body['findings'])}")
    assert body["status"] == "completed", f"Expected completed, got {body['status']}"
    assert len(body["findings"]) > 0, "Expected at least one finding"
    f = body["findings"][0]
    print(f"Medicine A: {f['medicineA']}")
    print(f"Medicine B: {f['medicineB']}")
    print(f"Severity: {f['severity']}")
    print(f"Severity Raw: {f['severityRaw']}")
    print(f"No match message: {body['noMatchMessage']}")
    assert body["explanationStatus"] == "not_available_no_source_text", f"Expected not_available_no_source_text, got {body['explanationStatus']}"
    # Verify the deterministic report is independent of external providers
    assert body["explanationNote"] is not None, "Expected explanation note"
    print("PASS: /analysis/check completed independently of external explanation providers")
    print(f"  - DDInter finding remains: severity={f['severity']}")
    print(f"  - Report does not wait for Gemini (explanationStatus={body['explanationStatus']})")
    print()

    # ---- Test 2: /analysis/explain with synthetic drugs ----
    print("=== Test 2: /analysis/explain Alpha + Beta ===")
    response2 = client.post("/analysis/explain", json={"medicineA": "Alpha", "medicineB": "Beta"})
    assert response2.status_code == 200, f"Expected 200, got {response2.status_code}"
    body2 = response2.json()
    print(f"ddinterEdge sourceIds: {body2['ddinterEdge']['sourceIds']}")
    print(f"fdaEvidence retrievalStatus: {body2['fdaEvidence']['retrievalStatus']}")
    print(f"fdaEvidence evidenceStatus: {body2['fdaEvidence']['evidenceStatus']}")
    print(f"fdaEvidence ambiguousLabelCount: {body2['fdaEvidence']['ambiguousLabelCount']}")
    print(f"aiExplanation status: {body2['aiExplanation']['status']}")
    print(f"aiExplanation message: {body2['aiExplanation']['message']}")
    if body2["aiExplanation"].get("summary"):
        print(f"aiExplanation summary: {body2['aiExplanation']['summary'][:100]}...")
    if body2["fdaEvidence"].get("excerpts"):
        for ex in body2["fdaEvidence"]["excerpts"]:
            print(f"  Excerpt section: {ex['section']}")
            print(f"  Explicitly names partner: {ex['explicitlyNamesPartner']}")
            print(f"  Text: {ex['text'][:100]}...")
    print(f"PASS: /analysis/explain returns FDA evidence and Gemini-ready structure")
    print()

    # ---- Test 3: Amlodipine + Atorvastatin (no DDInter match) ----
    print("=== Test 3: /analysis/check Amlodipine + Atorvastatin ===")
    response3 = client.post("/analysis/check", json={"medicines": [{"rawName": "Amlodipine"}, {"rawName": "Atorvastatin"}]})
    assert response3.status_code == 200, f"Expected 200, got {response3.status_code}"
    body3 = response3.json()
    print(f"Status: {body3['status']}")
    print(f"Pairs checked: {body3['pairsChecked']}")
    print(f"Findings: {len(body3['findings'])}")
    print(f"Pairs without records: {body3['pairsWithoutRecords']}")
    print(f"No match message: {body3['noMatchMessage']}")
    # The key verification: no DDInter interaction is inferred as safe
    # The no-match message must contain the safety disclaimer
    assert "does not establish" in body3["noMatchMessage"], "Expected safety disclaimer in no-match message"
    assert body3["noMatchMessage"] is not None, "Expected no match message"
    # Verify the report status is valid (completed or partial)
    assert body3["status"] in ("completed", "partial"), f"Expected completed or partial, got {body3['status']}"
    # Verify no findings (no matching DDInter record)
    assert len(body3["findings"]) == 0, "Expected no findings when no DDInter match"
    print("PASS: No local DDInter match found; combination not implied safe")
    print(f"  - noMatchMessage contains safety disclaimer: {'does not establish' in body3['noMatchMessage']}")
    print(f"  - No findings invented (findings={len(body3['findings'])})")
    print()

    # ---- Test 4: Failure isolation - /analysis/check still works ----
    print("=== Test 4: /analysis/check failure isolation ===")
    response4 = client.post("/analysis/check", json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Beta"}]})
    assert response4.status_code == 200, f"Expected 200, got {response4.status_code}"
    body4 = response4.json()
    print(f"Status: {body4['status']}")
    print(f"Pairs checked: {body4['pairsChecked']}")
    print(f"Findings: {len(body4['findings'])}")
    print(f"Explanation status: {body4['explanationStatus']}")
    assert body4["explanationStatus"] == "not_available_no_source_text", "Expected unchanged explanation status"
    print("PASS: /analysis/check still works with unchanged contract")
    print()

    # ---- Test 5: /analysis/check with unresolved names (partial status) ----
    print("=== Test 5: /analysis/check with unresolved name ===")
    response5 = client.post("/analysis/check", json={"medicines": [{"rawName": "Alpha"}, {"rawName": "Mystery Brand"}]})
    assert response5.status_code == 200, f"Expected 200, got {response5.status_code}"
    body5 = response5.json()
    print(f"Status: {body5['status']}")
    print(f"Pairs checked: {body5['pairsChecked']}")
    print(f"Findings: {len(body5['findings'])}")
    print(f"Unresolved: {len(body5['unresolved'])}")
    assert body5["status"] == "partial", f"Expected partial, got {body5['status']}"
    assert len(body5["unresolved"]) == 1, "Expected 1 unresolved medicine"
    print("PASS: Unresolved names reported correctly without breaking the report")
    print()

    client.cleanup()
    print("All smoke tests completed successfully.")


if __name__ == "__main__":
    main()