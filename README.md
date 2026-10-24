# MediGuard

**Research prototype — not for clinical decision-making.**

MediGuard is an AI-assisted prescription review research prototype. It extracts prescription text using OCR.space, resolves medicine names conservatively using the official RxNorm (RxNav) API, checks pairwise drug interactions against a local DDInter 2.0 bulk CSV dataset using exact, defensible name matching, and presents evidence-backed findings and limitations in an interactive React dashboard.

> [!IMPORTANT]
> **Medical Disclaimer:** MediGuard is a research prototype, not a medical device or validated clinical decision support tool. It is not a substitute for clinical judgment or advice from a qualified physician or pharmacist. Never use this prototype to make medication decisions.

---

## Architecture and Scope

MediGuard combines an OCR text intake and review pipeline (Stage 1) with an exact-name pairwise drug interaction engine (Stage 2). No generative AI (Gemini) or automated clinical explanation is integrated in this stage.

```
┌────────────────────────────────────────────────────────┐
│                   React 19 Frontend                    │
│   (Prescription Intake, OCR Review, Candidate List,    │
│    Interaction Report, DDInter Autocomplete)           │
└───────────────────────────┬────────────────────────────┘
                            │ HTTP JSON / Multipart
┌───────────────────────────▼────────────────────────────┐
│                    FastAPI Backend                     │
│  ├── POST /ocr/extract     ──► OCR.space REST API      │
│  ├── POST /analysis/check  ──► RxNorm API (RxNav)      │
│  │                              + In-Memory DDInter    │
│  └── GET /analysis/drug-names ─► In-Memory DDInter     │
└────────────────────────────────────────────────────────┘
```

### Stage 1: Prescription Intake and OCR Review
- Prescription image and PDF intake (PNG, JPG, JPEG, PDF) with drag-and-drop or click-to-upload.
- File validation (extension, declared MIME type, magic-byte signatures, size limit).
- OCR text extraction via OCR.space REST API (`POST /ocr/extract`).
- In-memory OCR processing without saving files to disk or logging document content.
- Side-by-side editable extracted text, line-by-line candidate selection, manual medicine entry, editing, removal, and confirmation.

### Stage 2: Pairwise DDInter Interaction Engine
- In-memory dataset loader for the 8 local DDInter 2.0 bulk CSV files in `data/ddinter/`.
- Schema validation, row sanitization, statistics tracking, and byte-identical duplicate pair collapse with multi-file source provenance.
- Conservative medicine-name normalization:
  - Collapses whitespace and case-folds for comparison.
  - Strips recognized dosage-strength tokens with units (`500 mg`, `10 mcg`) while preserving brand numbers (`Pan 40`).
  - Queries RxNav `GET /REST/rxcui.json?name={name}&search=2` (normalized search only; no fuzzy `search=9`).
  - Fetches unambiguous ingredient concepts with `GET /REST/rxcui/{rxcui}/related.json?tty=IN`. Multiple candidates or multiple ingredients are flagged as ambiguous; nothing is guessed.
- Real-time autocomplete endpoint (`GET /analysis/drug-names`) querying actual loaded DDInter names (prefix matches prioritized).
- Pairwise interaction checking (`POST /analysis/check`):
  - Deduplicates confirmed medicines by resolved DDInter identity.
  - Checks unordered pairs against the local DDInter index.
  - Formats severity: Major, Moderate, Minor, or "Severity unavailable" (when the source records `Unknown`).
  - Returns clear notices when pairs are unlisted: **a missing pair never establishes safety**.
  - Highlights unresolved medicines and provides clickable real DDInter suggestions.

---

## DDInter Dataset and Licensing

The local dataset files reside in `data/ddinter/`.

### Licensing Restrictions
The official DDInter terms (https://ddinter2.scbdd.com/terms/) state that the data is provided under the **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)** license for personal, non-commercial, informational, or scholarly use.
- The CSV files are **kept local only** and excluded from Git (`data/ddinter/*.csv` in `.gitignore`).
- Redistribution, bundling, or commercial use requires separate licensing verification.
- Any academic or public use should cite:
  > DDInter: an online drug–drug interaction database towards improving clinical decision-making and patient safety. *Nucleic Acids Research* (2022). https://doi.org/10.1093/nar/gkab866

### Obtaining the CSV Files
Download the DDInter 2.0 bulk CSV download package from the official DDInter download page and place the following 8 files into `data/ddinter/`:
- `ddinter_downloads_code_A.csv` (Alimentary tract and metabolism)
- `ddinter_downloads_code_B.csv` (Blood and blood forming organs)
- `ddinter_downloads_code_D.csv` (Dermatologicals)
- `ddinter_downloads_code_H.csv` (Systemic hormonal preparations)
- `ddinter_downloads_code_L.csv` (Antineoplastic and immunomodulating agents)
- `ddinter_downloads_code_P.csv` (Antiparasitic products, insecticides, and repellents)
- `ddinter_downloads_code_R.csv` (Respiratory system)
- `ddinter_downloads_code_V.csv` (Various)

### Dataset Characteristics and Limitations
- **Partial subset:** The eight CSV files cover ATC codes A, B, D, H, L, P, R, and V. Pairs involving drugs exclusively outside these categories (such as cardiovascular code C or nervous system code N pairs not cross-listed in these files) are not present.
- **Index size:** The 8 local files contain 222,383 rows, collapsing into 160,235 unique unordered pairs and 1,939 unique drug names.
- **No mechanisms or management advice:** The bulk CSVs contain five columns: `DDInterID_A, Drug_A, DDInterID_B, Drug_B, Level`. They contain no interaction descriptions, pharmacological mechanisms, clinical citations, or patient management guidance.
- **Severity categories:** Severity values are `Major`, `Moderate`, `Minor`, and `Unknown`. In MediGuard, `Unknown` is explicitly displayed as **Severity unavailable**, never down-ranked or reported as Minor.
- **No safety inference:** A pair without an interaction record in this partial dataset is reported as `No interaction found in the available DDInter dataset. This does not establish that the combination is safe.`

---

## RxNorm Coverage Benchmark Observation

A fixed benchmark script (`backend/scripts/rxnorm_coverage.py`) evaluates 25 predetermined drug names (15 international generics and 10 popular Indian medicine brand names) against the live RxNav REST API and compares the resolved ingredient against the loaded local DDInter index:

- **Run date:** 2026-10-24
- **Generics tested (15):** Amoxicillin, Paracetamol, Ibuprofen, Aspirin, Warfarin, Metformin, Atorvastatin, Omeprazole, Losartan, Amlodipine, Levothyroxine, Sertraline, Gabapentin, Azithromycin, Clopidogrel.
- **Indian brands tested (10):** Crocin, Dolo 650, Pan 40, Augmentin, Combiflam, Calpol 650, Zerodol-P, Voveran, Taxim-O, Sumo.
- **Results:**
  - **14 / 25 (56.0%)** Confident RxNorm ingredient match + exact DDInter name match.
  - **2 / 25 (8.0%)** Confident RxNorm ingredient match without an exact DDInter name match (`Aspirin` resolves to ingredient `aspirin` while DDInter indexes `acetylsalicylic acid`; `Crocin` resolves to `crocin`).
  - **1 / 25 (4.0%)** Ambiguous (`Augmentin` resolves to multiple ingredients: `amoxicillin` and `clavulanate`).
  - **8 / 25 (32.0%)** Unresolved by RxNorm normalized search (`Dolo 650`, `Pan 40`, `Combiflam`, `Calpol 650`, `Zerodol-P`, `Voveran`, `Taxim-O`, `Sumo`).
- *Note:* This benchmark is a point-in-time observation demonstrating conservative resolution without brand-guessing. It is not a claim of general real-world accuracy.

---

## Setup and Running (Windows PowerShell)

All commands assume Windows PowerShell.

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

*If execution policy blocks activation for your shell session:*
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### 2. Backend Environment Configuration

Copy `.env.example` to `backend/.env`:

```powershell
Copy-Item .env.example .env
```

Configure the environment variables in `backend/.env`:

| Variable | Description | Example / Default |
|---|---|---|
| `OCR_SPACE_API_KEY` | Required for OCR text extraction | Free key from https://ocr.space/ocrapi/freekey |
| `GEMINI_API_KEY` | Reserved for future stages (not used in Stage 2) | *(leave blank or omitted)* |
| `ALLOWED_ORIGINS` | Comma-separated CORS allowed origins | `http://localhost:5173` |
| `MAX_UPLOAD_SIZE_MB` | Upload file size limit in MB | `1` |
| `OCR_SPACE_API_URL` | OCR.space endpoint | `https://api.ocr.space/parse/image` |
| `OCR_TIMEOUT_SECONDS` | Timeout for OCR extraction | `30.0` |
| `RXNORM_BASE_URL` | RxNav REST API base URL | `https://rxnav.nlm.nih.gov/REST` |
| `RXNORM_TIMEOUT_SECONDS`| Timeout for RxNav calls | `10.0` |
| `RXNORM_MAX_ATTEMPTS` | Retries with exponential backoff | `3` |
| `MAX_ANALYSIS_MEDICINES`| Max medicines per analysis request | `20` |

*Note: The backend starts and serves health checks and DDInter interaction lookups even without an OCR key. OCR requests will return HTTP 503 until a key is configured.*

### 3. Start the Backend Server

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

- API Base URL: http://localhost:8000
- Health check: http://localhost:8000/health
- Interactive OpenAPI Docs: http://localhost:8000/docs

### 4. Frontend Setup and Start

In a separate PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

---

## API Endpoints

### 1. Health Check
`GET /health`
- **Response (200 OK):**
  ```json
  {
    "status": "ok",
    "service": "mediguard-backend"
  }
  ```

### 2. OCR Text Extraction
`POST /ocr/extract`
- **Content-Type:** `multipart/form-data` (field: `file`)
- **Response (200 OK):**
  ```json
  {
    "status": "success",
    "text": "Warfarin 5 mg\nIbuprofen 400 mg",
    "lines": ["Warfarin 5 mg", "Ibuprofen 400 mg"],
    "page_count": 1,
    "failed_page_count": 0,
    "processing_time_ms": 1150,
    "provider": "ocr.space",
    "warning": null
  }
  ```

### 3. Pairwise Interaction Analysis
`POST /analysis/check`
- **Content-Type:** `application/json`
- **Request Body:**
  ```json
  {
    "medicines": [
      { "rawName": "Warfarin" },
      { "rawName": "Ibuprofen" }
    ]
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "status": "completed",
    "dataset": {
      "source": "DDInter 2.0 bulk CSV dataset (local copy)",
      "url": "https://ddinter2.scbdd.com/",
      "filesLoaded": 8,
      "filesExpected": 8,
      "filesMissing": [],
      "fileErrorCount": 0,
      "rowsLoaded": 222383,
      "invalidRows": 0,
      "duplicateRowsCollapsed": 62148,
      "uniqueDrugs": 1939,
      "uniquePairs": 160235,
      "partial": false
    },
    "medicines": [
      {
        "rawName": "Warfarin",
        "lookupName": "Warfarin",
        "rxnormRxcui": "11289",
        "rxnormName": "warfarin",
        "ingredientName": "warfarin",
        "ddinterName": "Warfarin",
        "ddinterId": "DDInter1951",
        "status": "resolved",
        "method": "rxnorm_ingredient",
        "note": "Matched through an unambiguous RxNorm ingredient to an exact name in the local DDInter list.",
        "suggestions": []
      },
      {
        "rawName": "Ibuprofen",
        "lookupName": "Ibuprofen",
        "rxnormRxcui": "5640",
        "rxnormName": "ibuprofen",
        "ingredientName": "ibuprofen",
        "ddinterName": "Ibuprofen",
        "ddinterId": "DDInter900",
        "status": "resolved",
        "method": "rxnorm_ingredient",
        "note": "Matched through an unambiguous RxNorm ingredient to an exact name in the local DDInter list.",
        "suggestions": []
      }
    ],
    "findings": [
      {
        "medicineA": "Warfarin",
        "medicineB": "Ibuprofen",
        "matchedA": "Warfarin",
        "matchedB": "Ibuprofen",
        "severity": "Major",
        "severityRaw": "Major",
        "severityDefinition": "DDInter category definition: life-threatening and/or requiring medical treatment or intervention to minimise or prevent severe adverse effects.",
        "sourceDescription": null,
        "evidence": [
          {
            "source": "DDInter 2.0 bulk CSV dataset (local copy)",
            "url": "https://ddinter2.scbdd.com/",
            "identifier": "DDInter1951/DDInter900",
            "files": ["ddinter_downloads_code_B.csv", "ddinter_downloads_code_R.csv"]
          }
        ]
      }
    ],
    "unresolved": [],
    "pairsChecked": 1,
    "pairsWithoutRecords": 0,
    "noMatchMessage": "No interaction found in the available DDInter dataset. This does not establish that the combination is safe.",
    "limitations": [
      "The local DDInter bulk export is a partial dataset covering ATC groups A, B, D, H, L, P, R, and V. Pairs whose drugs fall only outside those groups may be absent.",
      "The bulk export provides drug-pair severity levels only. It contains no interaction description, mechanism, citation, or management advice.",
      "A no-match result means only that no record was found in the available dataset; it does not establish that the combination is safe.",
      "DDInter 'Unknown' levels are shown as 'Severity unavailable'. Severity is never inferred from other text.",
      "Medicine-name matching is conservative and exact after RxNorm-assisted normalization. Unresolved or ambiguous names are not guessed.",
      "No patient-specific factors, doses, allergies, diagnoses, or alternative medicines are evaluated."
    ],
    "explanationStatus": "not_available_no_source_text",
    "explanationNote": "The local DDInter bulk export contains no interaction descriptions, mechanisms, or citations, so no automated explanation is generated. Automated explanations are disabled in this stage.",
    "disclaimer": "MediGuard is a research prototype. Findings reflect records in a partial third-party dataset and are not medical advice. Consult a qualified physician or pharmacist before making any medication decision."
  }
  ```

### 4. Drug Name Autocomplete
`GET /analysis/drug-names?q={query}&limit={limit}`
- **Parameters:** `q` (string, min 1, max 100), `limit` (integer, 1-25, default 10)
- **Response (200 OK):**
  ```json
  {
    "query": "amox",
    "suggestions": [
      {
        "name": "Amoxicillin",
        "ddinterId": "DDInter723"
      }
    ]
  }
  ```

---

## Verification and Quality Checks

### Backend Checks

From `backend/` with `.venv` active:

```powershell
# Run the 69 pytest tests (mocked external calls)
python -m pytest backend/tests

# Check Ruff linter
ruff check backend

# Check Ruff code formatting
ruff format --check backend

# (Optional) Run live RxNorm coverage check
python backend/scripts/rxnorm_coverage.py
```

### Frontend Checks

From `frontend/`:

```powershell
# Run Vitest suite (25 tests across file validation and dashboard workflow)
npm test

# Run ESLint
npm run lint

# Run TypeScript typecheck and production build
npm run build
```

---

## Limitations and Safety Principles

1. **Research prototype:** MediGuard is designed for educational and research exploration of multi-stage clinical NLP and safety pipelines. It has not been clinically validated.
2. **Conservative matching:** MediGuard never infers brand-to-generic mappings or guesses ingredient equivalents. If RxNorm returns multiple candidates or an Indian brand name is absent from RxNav, the medicine is left unresolved unless the user explicitly selects a real DDInter entry.
3. **Absence is not safety:** No interaction database is comprehensive. If two medications yield no record in the local DDInter bulk files, the dashboard explicitly highlights that this absence does not establish clinical safety.
4. **No medical explanations generated:** Because the bulk DDInter CSV files lack pharmacological descriptions or citation IDs, no automated text explanation is generated in Stage 2.
5. **No patient factors evaluated:** The system does not account for dosages, patient age, renal or hepatic function, allergies, or co-morbidities.
