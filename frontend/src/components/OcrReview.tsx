import type { OcrExtractResponse } from '../types/ocr'
import type { ReviewedMedicine } from '../types/analysis'
import { Alert } from './Alert'
import { ClipboardIcon, FileIcon, PlusIcon, SpinnerIcon } from './Icons'
import { SectionCard } from './SectionCard'

export type OcrStatus = 'idle' | 'loading' | 'error'

interface OcrReviewProps {
  result: OcrExtractResponse | null
  text: string
  status: OcrStatus
  error: string | null
  candidates: ReviewedMedicine[]
  onTextChange: (text: string) => void
  onResetText: () => void
  onSelectLine: (line: string) => void
}

const textareaClass =
  'w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm ' +
  'leading-relaxed text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 ' +
  'focus:ring-teal-600/20'

export function OcrReview({
  result,
  text,
  status,
  error,
  candidates,
  onTextChange,
  onResetText,
  onSelectLine,
}: OcrReviewProps) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  const existingNames = new Set(
    candidates.map((candidate) => candidate.name.trim().toLowerCase()).filter(Boolean),
  )

  return (
    <SectionCard
      id="ocr-review"
      step="2"
      title="OCR text review"
      description="Check the extracted text against the original document. Lines are not classified as medicines automatically."
    >
      {status === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-700"
        >
          <SpinnerIcon className="h-5 w-5 animate-spin text-teal-700" />
          <span>Extracting text from your prescription…</span>
        </div>
      ) : null}

      {status === 'error' && error ? (
        <div className="space-y-3">
          <Alert variant="error" title="OCR failed">
            {error}
          </Alert>
          <p className="text-xs text-slate-500">
            The file was not stored. You can retry the extraction or enter medicine names
            manually.
          </p>
        </div>
      ) : null}

      {status === 'idle' && !result ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
            <ClipboardIcon className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-slate-700">No OCR text yet</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            Upload a prescription and run extraction. Extracted text will appear here for
            review before you add any candidates.
          </p>
        </div>
      ) : null}

      {result ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium">
              <FileIcon className="h-3.5 w-3.5" />
              {result.page_count} {result.page_count === 1 ? 'page' : 'pages'}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium">OCR.space</span>
            {result.processing_time_ms !== null ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium">
                {result.processing_time_ms} ms
              </span>
            ) : null}
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
              Unverified text
            </span>
          </div>

          {result.warning ? <Alert variant="warning">{result.warning}</Alert> : null}

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="ocr-text" className="text-sm font-medium text-slate-800">
                Extracted text (editable)
              </label>
              {text !== result.text ? (
                <button
                  type="button"
                  onClick={onResetText}
                  className="text-xs font-medium text-teal-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  Reset to raw OCR text
                </button>
              ) : null}
            </div>
            <textarea
              id="ocr-text"
              value={text}
              rows={7}
              onChange={(event) => onTextChange(event.target.value)}
              className={textareaClass}
            />
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Correct obvious OCR errors here. This changes only the text shown for review, not
              the original file.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-slate-800">
                Lines you can add ({lines.length})
              </h3>
              <span className="text-xs text-slate-500">Nothing is added automatically</span>
            </div>

            {lines.length === 0 ? (
              <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
                No non-empty lines remain. Add medicine names manually instead.
              </p>
            ) : (
              <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
                {lines.map((line, index) => {
                  const alreadyAdded = existingNames.has(line.toLowerCase())
                  return (
                    <li key={`${index}-${line}`}>
                      <button
                        type="button"
                        onClick={() => onSelectLine(line)}
                        disabled={alreadyAdded}
                        aria-label={`Add line ${index + 1} as a candidate medicine`}
                        className="group flex w-full items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-teal-400 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 break-words font-mono text-sm leading-relaxed text-slate-800">
                          {line}
                        </span>
                        <span
                          className={`mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs font-medium ${
                            alreadyAdded ? 'text-emerald-700' : 'text-teal-700'
                          }`}
                        >
                          {alreadyAdded ? (
                            'Added'
                          ) : (
                            <>
                              <PlusIcon className="h-3.5 w-3.5" />
                              Add
                            </>
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <Alert variant="warning">
            OCR can misread handwriting, dosages, and medicine names. Extracted lines may include
            patient details, instructions, or irrelevant text. Selecting a line does not verify
            that it is a medicine.
          </Alert>
        </div>
      ) : null}
    </SectionCard>
  )
}
