# MediGuard — Screenshots for the Report

Captured on 2026-10-28 from the running app (`frontend` on http://localhost:5173,
`backend` on http://localhost:8000) at a 1440×1000 viewport, 2× pixel density.

All screenshots use the synthetic sample prescription in `samples/synthetic-prescription.png`
(Amoxicillin 500 mg, Paracetamol 650 mg) plus manually added medicines so that every
severity class and the unresolved-name flow are visible.

| File | What it shows | Suggested caption |
|---|---|---|
| `00-input-prescription.png` | The synthetic prescription used as input. | **Figure 1.** Synthetic prescription used for the walkthrough. |
| `01-home-empty.png` | Full landing page in its empty state: the four-step workflow and the disclaimer/limitations footer. | **Figure 2.** MediGuard dashboard in its initial state. |
| `02-file-selected.png` | Step 1 with a validated PNG selected, file metadata, and the OCR action. | **Figure 3.** Prescription upload and validation. |
| `03-ocr-extracted-text.png` | Step 2: OCR.space output in the editable text area, page/provider/latency badges, and the line-selection list. | **Figure 4.** OCR extraction result and editable review. |
| `04-ocr-lines-added.png` | Step 2 after adding only the two medicine lines; added lines are marked “Added”. | **Figure 5.** Explicit line-by-line candidate selection. |
| `05-reviewed-medicines.png` | Step 3 with six candidates, distinguishing “From OCR line” and “Manual entry”. | **Figure 6.** Reviewed medicine list before confirmation. |
| `06-ddinter-autocomplete.png` | Step 3 with the DDInter name search open and live suggestions plus DDInter IDs. | **Figure 7.** Autocomplete over the loaded DDInter drug-name index. |
| `07-medicines-confirmed.png` | Step 3 after confirmation, with the confirmation notice. | **Figure 8.** Confirmed medicine list (not clinical validation). |
| `08-interaction-overview.png` | Severity counts (Major 1, Moderate 2, Minor 0, Unknown 3) and the interaction graph. | **Figure 9.** Interaction overview graph and severity counts. |
| `09-interaction-report.png` | Step 4: partial-analysis notice, six findings with severity badges, DDInter source links, limitations, and “Names needing review” (Aspirin, Dolo 650). | **Figure 10.** Pairwise interaction report. |
| `10-full-dashboard-report.png` | The entire dashboard after analysis, showing all four steps together. | **Figure 11.** End-to-end dashboard after an interaction check. |
| `11-dataset-details.png` | Report with the “Dataset details” panel expanded (8/8 files, 1,939 drugs, 160,235 pairs, 222,383 rows). | **Figure 12.** Loaded DDInter dataset statistics. |
| `12-fda-evidence.png` | The Major Warfarin + Ibuprofen finding with its FDA label evidence block (“Supporting label evidence found”, 24 excerpts). | **Figure 13.** FDA label evidence attached to a finding. |
| `13-api-docs.png` | FastAPI OpenAPI documentation for the health, OCR, and analysis endpoints. | **Figure 14.** Backend API documentation (`/docs`). |
| `14-fda-evidence-details.png` | Optional: the expanded FDA excerpt list (24 excerpts) for the same finding. | *(Optional appendix figure.)* |
| `15-report-with-evidence.png` | Optional: whole report with the FDA evidence expanded. | *(Optional appendix figure.)* |

## Notes

- The report intentionally shows **“Partial analysis”** and two unresolved names
  (`Aspirin`, `Dolo 650`), which demonstrates the conservative matching behaviour
  described in the README.
- “Unknown severity” findings are DDInter records whose level is `Unknown`; they are
  never downgraded to Minor.
- Re-running the walkthrough is easiest with the `samples/synthetic-prescription.png`
  file and the sequence: upload → Extract text → add the two medicine lines → add
  Warfarin/Ibuprofen/Aspirin/Dolo 650 → Confirm → Check drug interactions.
