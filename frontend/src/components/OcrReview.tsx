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
  'w-full resize-y rounded-xl border border-slate-300/90 bg-white px-3.5 py-3 font-mono text-[0.95rem] ' +
  'leading-relaxed text-slate-900 shadow-[inset_0_1px_2px_rgb(15_23_42/0.04)] ' +
  'focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15'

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
      eyebrow="Check the text"
      title="OCR text review"
      description="Read what the computer found, correct it if needed, then choose the lines that are actually medicines."
    >
      {status === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-slate-900/5 bg-white shadow-soft"
        >
          <div className="flex items-center gap-3 px-4 py-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <SpinnerIcon className="h-5 w-5 animate-spin" />
            </span>
            <div className="min-w-0">
              <p className="text-base font-medium text-slate-900">
                Extracting text from your prescription…
              </p>
              <p className="mt-0.5 text-sm text-slate-500">This usually takes a few seconds.</p>
            </div>
          </div>
          <div className="shimmer h-1.5 w-full" />
        </div>
      ) : null}

      {status === 'error' && error ? (
        <div className="space-y-3">
          <Alert variant="error" title="OCR failed">
            {error}
          </Alert>
          <p className="text-sm leading-relaxed text-slate-500">
            The file was not stored. You can retry the extraction or enter medicine names
            manually.
          </p>
        </div>
      ) : null}

      {status === 'idle' && !result ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-900/5">
            <ClipboardIcon className="h-6 w-6" />
          </span>
          <p className="mt-3 text-base font-semibold text-slate-800">No OCR text yet</p>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
            Upload a prescription and run extraction. Extracted text will appear here for review
            before you add any candidates.
          </p>
        </div>
      ) : null}

      {result ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
              <FileIcon className="h-4 w-4 text-slate-500" />
              {result.page_count} {result.page_count === 1 ? 'page' : 'pages'}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
              {result.provider || 'OCR.space'}
            </span>
            {result.processing_time_ms !== null ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                {result.processing_time_ms} ms
              </span>
            ) : null}
            <span className="rounded-full bg-amber-100/80 px-2.5 py-1 font-medium text-amber-900">
              Unverified text
            </span>
          </div>

          {result.warning ? <Alert variant="warning">{result.warning}</Alert> : null}

          <div className="rounded-2xl border border-slate-900/5 bg-white p-4 shadow-soft">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="ocr-text" className="text-base font-semibold text-slate-900">
                Extracted text (editable)
              </label>
              {text !== result.text ? (
                <button
                  type="button"
                  onClick={onResetText}
                  className="rounded-lg px-2 py-1 text-sm font-semibold text-teal-800 underline-offset-2 hover:bg-teal-50 hover:underline"
                >
                  Reset to raw OCR text
                </button>
              ) : null}
            </div>
            <textarea
              id="ocr-text"
              value={text}
              rows={10}
              onChange={(event) => onTextChange(event.target.value)}
              className={textareaClass}
            />
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              If the computer read a word wrong, fix it here. This changes only the text shown for
              review, not the original file.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-900/5 bg-white p-4 shadow-soft">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Lines you can add ({lines.length})
              </h3>
              <span className="rounded-full bg-teal-50 px-2.5 py-1 text-sm font-medium text-teal-800">
                Nothing is added automatically
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              Add the lines that name a medicine. Headings, dates, and instructions can be left
              alone.
            </p>

            {lines.length === 0 ? (
              <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-base text-slate-600">
                No non-empty lines remain. Add medicine names manually instead.
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {lines.map((line, index) => {
                  const alreadyAdded = existingNames.has(line.toLowerCase())
                  return (
                    <li key={`${index}-${line}`}>
                      <button
                        type="button"
                        onClick={() => onSelectLine(line)}
                        disabled={alreadyAdded}
                        aria-label={`Add line ${index + 1} as a candidate medicine`}
                        className="group/line line-row flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2.5 text-left hover:border-teal-200 hover:bg-teal-50/60 disabled:cursor-not-allowed disabled:bg-transparent disabled:hover:border-transparent"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            alreadyAdded
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-500 group-hover/line:bg-white group-hover/line:text-teal-800'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 break-words font-mono text-[0.95rem] leading-relaxed text-slate-800">
                          {line}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold ${
                            alreadyAdded
                              ? 'text-emerald-700'
                              : 'text-teal-800 group-hover/line:bg-white'
                          }`}
                        >
                          {alreadyAdded ? (
                            'Added'
                          ) : (
                            <>
                              <PlusIcon className="h-4 w-4" />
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
