/**
 * Typed contract for the Stage 1 OCR endpoint.
 * Mirrors backend/app/schemas/ocr.py.
 */

export interface OcrExtractResponse {
  status: 'success'
  text: string
  lines: string[]
  page_count: number
  failed_page_count: number
  processing_time_ms: number | null
  provider: 'ocr.space'
  warning: string | null
}

export interface ApiErrorDetail {
  code: string
  message: string
}

export interface ApiErrorResponse {
  error: ApiErrorDetail
}
