import type {
  AnalysisMedicineInput,
  AnalysisReport,
  DrugNameSuggestion,
  ExplainFindingResponse,
} from '../types/analysis'
import type { ApiErrorResponse, OcrExtractResponse } from '../types/ocr'

const DEFAULT_API_BASE_URL = 'http://localhost:8000'

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, '')

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (typeof value !== 'object' || value === null || !('error' in value)) {
    return false
  }
  const error = (value as { error?: unknown }).error
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  )
}

function isOcrExtractResponse(value: unknown): value is OcrExtractResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const result = value as Partial<OcrExtractResponse>
  return (
    result.status === 'success' &&
    typeof result.text === 'string' &&
    Array.isArray(result.lines) &&
    typeof result.page_count === 'number'
  )
}

function isAnalysisReport(value: unknown): value is AnalysisReport {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const report = value as Partial<AnalysisReport>
  return (
    (report.status === 'completed' || report.status === 'partial') &&
    Array.isArray(report.medicines) &&
    Array.isArray(report.findings) &&
    Array.isArray(report.unresolved) &&
    typeof report.noMatchMessage === 'string' &&
    typeof report.explanationNote === 'string' &&
    typeof report.pairsChecked === 'number' &&
    typeof report.dataset === 'object' &&
    report.dataset !== null
  )
}

function isDrugNameSuggestion(value: unknown): value is DrugNameSuggestion {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const suggestion = value as Partial<DrugNameSuggestion>
  return (
    typeof suggestion.name === 'string' && typeof suggestion.ddinterId === 'string'
  )
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function apiErrorMessage(
  body: unknown,
  status: number,
  fallback: string,
): string {
  if (isApiErrorResponse(body)) {
    return body.error.message
  }
  return `${fallback} (HTTP ${status}).`
}

function connectivityMessage(action: string): string {
  return (
    `Could not reach the MediGuard backend to ${action}. Make sure the API server is ` +
    `running at ${API_BASE_URL} and try again.`
  )
}

/**
 * Send a prescription to the backend for OCR.
 *
 * The error messages surfaced here are safe server-authored explanations or
 * generic connectivity guidance — never raw provider details.
 */
export async function extractPrescriptionText(file: File): Promise<OcrExtractResponse> {
  const formData = new FormData()
  formData.append('file', file)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/ocr/extract`, {
      method: 'POST',
      body: formData,
    })
  } catch (error) {
    throw new Error(connectivityMessage('extract text'), { cause: error })
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new Error(
      apiErrorMessage(body, response.status, 'The OCR request failed'),
    )
  }

  if (!isOcrExtractResponse(body)) {
    throw new Error('The server returned an unexpected OCR response. Please try again.')
  }

  return body
}

/**
 * Check confirmed medicines against the local DDInter dataset.
 *
 * Only raw names and optional manual DDInter selections are sent. No OCR text,
 * prescription image, or patient details are transmitted.
 */
export async function checkDrugInteractions(
  medicines: AnalysisMedicineInput[],
): Promise<AnalysisReport> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/analysis/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicines }),
    })
  } catch (error) {
    throw new Error(connectivityMessage('check drug interactions'), { cause: error })
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new Error(
      apiErrorMessage(body, response.status, 'The interaction check failed'),
    )
  }

  if (!isAnalysisReport(body)) {
    throw new Error(
      'The server returned an unexpected interaction-analysis response. Please try again.',
    )
  }

  return body
}

export async function explainFinding(
  medicineA: string,
  medicineB: string,
): Promise<ExplainFindingResponse> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/analysis/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ medicineA, medicineB }),
    })
  } catch (error) {
    throw new Error(connectivityMessage('retrieve FDA evidence'), { cause: error })
  }
  const body = await readJson(response)
  if (!response.ok) {
    throw new Error(apiErrorMessage(body, response.status, 'The FDA evidence request failed'))
  }
  if (typeof body !== 'object' || body === null || !('fdaEvidence' in body) || !('aiExplanation' in body)) {
    throw new Error('The server returned an unexpected evidence response. Please try again.')
  }
  return body as ExplainFindingResponse
}

/** Search the loaded DDInter drug-name list. Never guesses a name. */
export async function fetchDrugNames(
  query: string,
  signal?: AbortSignal,
): Promise<DrugNameSuggestion[]> {
  const params = new URLSearchParams({ q: query, limit: '10' })
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/analysis/drug-names?${params}`, { signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new Error(connectivityMessage('load DDInter name suggestions'), { cause: error })
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new Error(
      apiErrorMessage(body, response.status, 'Could not load DDInter name suggestions'),
    )
  }

  if (
    typeof body !== 'object' ||
    body === null ||
    !Array.isArray((body as { suggestions?: unknown }).suggestions)
  ) {
    throw new Error('The server returned unexpected name suggestions. Please try again.')
  }

  return ((body as { suggestions: unknown[] }).suggestions).filter(isDrugNameSuggestion)
}
