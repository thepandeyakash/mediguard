/**
 * Stage 2 contracts. Mirrors backend/app/schemas/analysis.py.
 *
 * Interaction findings are exact-name lookups in a partial local DDInter bulk
 * dataset. They are not clinical validation.
 */

export type Severity = 'Major' | 'Moderate' | 'Minor'

export type ResolutionStatus = 'resolved' | 'needs_selection' | 'ambiguous' | 'unresolved'

export type ExplanationStatus = 'not_available_no_source_text'

export interface DrugNameSuggestion {
  name: string
  ddinterId: string
}

export interface EvidenceRef {
  source: string
  url?: string
  identifier?: string
  files: string[]
}

export interface MedicineResolution {
  rawName: string
  lookupName: string
  rxnormRxcui?: string
  rxnormName?: string
  ingredientName?: string
  ddinterName?: string
  ddinterId?: string
  status: ResolutionStatus
  method?: 'manual_selection' | 'rxnorm_ingredient'
  note?: string
  suggestions: DrugNameSuggestion[]
}

export interface InteractionFinding {
  medicineA: string
  medicineB: string
  matchedA: string
  matchedB: string
  /** Absent when the source level is Unknown/conflicting. */
  severity?: Severity
  severityRaw: string
  severityDefinition?: string
  sourceDescription?: string | null
  evidence: EvidenceRef[]
}

export type FdaEvidenceStatus =
  | 'supporting_label_evidence_found'
  | 'general_label_warning_only'
  | 'insufficient_evidence'

export interface FdaLabelExcerpt {
  excerptId: string
  labelId: string
  sourceLink: string
  section: string
  text: string
  explicitlyNamesPartner: boolean
}

export interface ExplainFindingResponse {
  ddinterEdge: {
    medicineA: string
    medicineB: string
    severityRaw: string
    sourceIds: string[]
    sourceFiles: string[]
    partialDataset: boolean
  }
  fdaEvidence: {
    retrievalStatus: 'available' | 'evidence_unavailable'
    evidenceStatus: FdaEvidenceStatus
    retrievalReason?: string | null
    ambiguousLabelCount: number
    excerpts: FdaLabelExcerpt[]
  }
  aiExplanation: {
    status:
      | 'available'
      | 'not_requested_insufficient_evidence'
      | 'explanation_not_configured'
      | 'explanation_unavailable'
    message: string
    summary?: string | null
    excerptIds: string[]
  }
  disclaimer: string
}

export type AnalysisStatus = 'completed' | 'partial'

export interface DatasetInfo {
  source: string
  url: string
  filesLoaded: number
  filesExpected: number
  filesMissing: string[]
  fileErrorCount: number
  rowsLoaded: number
  invalidRows: number
  duplicateRowsCollapsed: number
  uniqueDrugs: number
  uniquePairs: number
  partial: boolean
}

export interface AnalysisReport {
  status: AnalysisStatus
  dataset: DatasetInfo
  medicines: MedicineResolution[]
  findings: InteractionFinding[]
  unresolved: MedicineResolution[]
  pairsChecked: number
  pairsWithoutRecords: number
  noMatchMessage: string
  limitations: string[]
  explanationStatus: ExplanationStatus
  explanationNote: string
  disclaimer: string
}

export interface AnalysisMedicineInput {
  rawName: string
  ddinterName?: string
}

export interface ReviewedMedicine {
  id: string
  name: string
  source: 'ocr' | 'manual'
  /** Optional manual selection from the loaded DDInter name list. */
  ddinterName?: string
}

export const ANALYSIS_IDLE_MESSAGE =
  'No interaction analysis has been run yet. Confirm the reviewed medicine list, then choose Check drug interactions.'

export const DDINTER_MATCH_NOTE =
  'Selecting a DDInter name only matches names. It is not clinical verification.'
