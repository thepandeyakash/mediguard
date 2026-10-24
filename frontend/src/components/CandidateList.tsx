import type { MedicineResolution, ReviewedMedicine } from '../types/analysis'
import { DDINTER_MATCH_NOTE } from '../types/analysis'
import { Alert } from './Alert'
import { DrugNameAutocomplete } from './DrugNameAutocomplete'
import { CheckCircleIcon, ClipboardIcon, TrashIcon } from './Icons'
import { SectionCard } from './SectionCard'

interface CandidateListProps {
  candidates: ReviewedMedicine[]
  confirmed: boolean
  resolutions?: MedicineResolution[]
  onUpdate: (id: string, name: string) => void
  onRemove: (id: string) => void
  onClear: () => void
  onConfirm: () => void
  onSetDdinterName: (id: string, name: string | null) => void
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 ' +
  'focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20'

function ResolutionNote({ resolution }: { resolution: MedicineResolution }) {
  if (resolution.status === 'resolved') {
    return (
      <p className="mt-1.5 rounded-md bg-slate-50 px-2 py-1.5 text-[11px] leading-relaxed text-slate-600">
        <span className="font-medium text-slate-800">Matched:</span>{' '}
        {resolution.ddinterName}
        {resolution.ingredientName &&
        resolution.ingredientName.toLowerCase() !==
          (resolution.ddinterName ?? '').toLowerCase()
          ? ` (RxNorm ingredient: ${resolution.ingredientName})`
          : ''}
        . This is a name match, not clinical verification.
      </p>
    )
  }

  const message =
    resolution.status === 'needs_selection'
      ? `RxNorm resolved this to ${
          resolution.ingredientName ?? 'an ingredient'
        }, but no exact DDInter name matched. Select a source name below if appropriate.`
      : resolution.status === 'ambiguous'
        ? 'The name is ambiguous. No DDInter name was selected automatically; choose one below if you can identify it.'
        : 'Not resolved. This medicine is skipped in pair checks unless you select a DDInter source name.'

  return (
    <p
      role="status"
      className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-relaxed text-amber-900"
    >
      <span className="font-medium">Needs review:</span> {message}
    </p>
  )
}

export function CandidateList({
  candidates,
  confirmed,
  resolutions = [],
  onUpdate,
  onRemove,
  onClear,
  onConfirm,
  onSetDdinterName,
}: CandidateListProps) {
  const hasCandidates = candidates.length > 0
  const hasBlankName = candidates.some((candidate) => candidate.name.trim().length === 0)
  const canConfirm = hasCandidates && !hasBlankName
  const canCheckPair = confirmed && candidates.length >= 2

  return (
    <SectionCard
      id="candidates"
      step="3"
      title="Reviewed medicines"
      description="Candidates you explicitly add, correct, and confirm. Nothing here is medically verified."
      action={
        hasCandidates ? (
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
              {candidates.length}
            </span>
            <button
              type="button"
              onClick={onClear}
              className="rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              Clear all
            </button>
          </div>
        ) : null
      }
    >
      {!hasCandidates ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-4 py-7 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
            <ClipboardIcon className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-slate-700">No candidate medicines yet</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
            Add lines from the OCR review, or type a medicine name in the input card.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {candidates.map((candidate, index) => {
            const inputId = `candidate-name-${candidate.id}`
            const isBlank = candidate.name.trim().length === 0
            const resolution = resolutions.find(
              (item) => item.rawName.trim() === candidate.name.trim(),
            )
            return (
              <li
                key={candidate.id}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                      candidate.source === 'ocr'
                        ? 'bg-sky-50 text-sky-800 ring-sky-200'
                        : 'bg-violet-50 text-violet-800 ring-violet-200'
                    }`}
                  >
                    {candidate.source === 'ocr' ? 'From OCR line' : 'Manual entry'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(candidate.id)}
                    aria-label={`Remove ${candidate.name.trim() || `candidate ${index + 1}`}`}
                    className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
                <label htmlFor={inputId} className="sr-only">
                  Candidate medicine {index + 1}
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={candidate.name}
                  maxLength={120}
                  aria-label={`Candidate medicine ${index + 1}`}
                  aria-invalid={isBlank ? true : undefined}
                  onChange={(event) => onUpdate(candidate.id, event.target.value)}
                  className={`${inputClass} ${isBlank ? 'border-rose-400' : ''}`}
                />
                {isBlank ? (
                  <p className="mt-1 text-xs text-rose-700">
                    Medicine name cannot be blank. Edit or remove this entry.
                  </p>
                ) : null}

                {resolution ? <ResolutionNote resolution={resolution} /> : null}

                {candidate.ddinterName ? (
                  <div className="mt-2 flex items-start justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-teal-950">
                        DDInter name: {candidate.ddinterName}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-teal-900/80">
                        {DDINTER_MATCH_NOTE}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetDdinterName(candidate.id, null)}
                      className="shrink-0 rounded-md px-1.5 py-1 text-[11px] font-medium text-teal-900 underline-offset-2 hover:bg-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-teal-800 underline-offset-2 hover:underline">
                      Search DDInter names (optional)
                    </summary>
                    <DrugNameAutocomplete
                      label={`DDInter drug name search for candidate ${index + 1}`}
                      onSelect={(name) => onSetDdinterName(candidate.id, name)}
                    />
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {hasCandidates ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={onConfirm}
            disabled={!canConfirm || confirmed}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {confirmed ? (
              <>
                <CheckCircleIcon className="h-4 w-4" />
                Medicine list confirmed
              </>
            ) : (
              'Confirm medicine list'
            )}
          </button>

          {hasBlankName && !confirmed ? (
            <p className="text-xs text-rose-700">
              Fix blank medicine names before confirming the list.
            </p>
          ) : null}

          {confirmed ? (
            <Alert variant="info" title="Entries confirmed for interaction checking">
              {candidates.length} reviewed{' '}
              {candidates.length === 1 ? 'entry is' : 'entries are'} marked ready. Confirmation is
              not medical validation. Editing an entry reopens the list for review.
              {!canCheckPair
                ? ' Add at least two medicines to check a pair.'
                : ' Choose Check drug interactions in the report panel.'}
            </Alert>
          ) : (
            <p className="text-xs leading-relaxed text-slate-500">
              Confirmation only records that you reviewed these names. It does not check them for
              interactions or verify them clinically.
            </p>
          )}
        </div>
      ) : null}
    </SectionCard>
  )
}
