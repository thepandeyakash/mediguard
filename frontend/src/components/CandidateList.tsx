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
  'w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-base font-medium text-slate-900 ' +
  'shadow-[inset_0_1px_2px_rgb(15_23_42/0.04)] focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-600/15'

function ResolutionNote({ resolution }: { resolution: MedicineResolution }) {
  if (resolution.status === 'resolved') {
    return (
      <p className="mt-2 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-600">
        <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <span>
          <span className="font-semibold text-slate-800">Matched:</span> {resolution.ddinterName}
          {resolution.ingredientName &&
          resolution.ingredientName.toLowerCase() !==
            (resolution.ddinterName ?? '').toLowerCase()
            ? ` (RxNorm ingredient: ${resolution.ingredientName})`
            : ''}
          . This is a name match, not clinical verification.
        </span>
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
      className="mt-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-sm leading-relaxed text-amber-950"
    >
      <span className="font-semibold">Needs review:</span> {message}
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
      eyebrow="Your medicine list"
      title="Reviewed medicines"
      description="These are the medicines you chose to check. Correct, remove, or add names, then confirm the list."
      action={
        hasCandidates ? (
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 ring-1 ring-inset ring-teal-700/10">
              {candidates.length}
            </span>
            <button
              type="button"
              onClick={onClear}
              className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              Clear all
            </button>
          </div>
        ) : null
      }
    >
      {!hasCandidates ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-900/5">
            <ClipboardIcon className="h-6 w-6" />
          </span>
          <p className="mt-3 text-base font-semibold text-slate-800">
            No candidate medicines yet
          </p>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
            Add lines from the OCR review, or type a medicine name in the input card.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {candidates.map((candidate, index) => {
            const inputId = `candidate-name-${candidate.id}`
            const isBlank = candidate.name.trim().length === 0
            const resolution = resolutions.find(
              (item) => item.rawName.trim() === candidate.name.trim(),
            )
            return (
              <li
                key={candidate.id}
                className="card-lift rounded-2xl border border-slate-900/5 bg-white p-4 shadow-soft"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${
                      candidate.source === 'ocr'
                        ? 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200/70'
                        : 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200/70'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        candidate.source === 'ocr' ? 'bg-sky-500' : 'bg-violet-500'
                      }`}
                    />
                    {candidate.source === 'ocr' ? 'From OCR line' : 'Manual entry'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemove(candidate.id)}
                    aria-label={`Remove ${candidate.name.trim() || `candidate ${index + 1}`}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <TrashIcon className="h-4 w-4" />
                    Remove
                  </button>
                </div>

                <label
                  htmlFor={inputId}
                  className="mb-1.5 block text-sm font-medium text-slate-600"
                >
                  Medicine {index + 1}
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={candidate.name}
                  maxLength={120}
                  aria-label={`Candidate medicine ${index + 1}`}
                  aria-invalid={isBlank ? true : undefined}
                  onChange={(event) => onUpdate(candidate.id, event.target.value)}
                  className={`${inputClass} ${isBlank ? 'border-rose-400 ring-4 ring-rose-500/10' : ''}`}
                />
                {isBlank ? (
                  <p className="mt-1.5 text-sm text-rose-700">
                    Medicine name cannot be blank. Edit or remove this entry.
                  </p>
                ) : null}

                {resolution ? <ResolutionNote resolution={resolution} /> : null}

                {candidate.ddinterName ? (
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-teal-200/70 bg-teal-50/70 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-teal-950">
                        DDInter name: {candidate.ddinterName}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-teal-950/70">
                        {DDINTER_MATCH_NOTE}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetDdinterName(candidate.id, null)}
                      className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-sm font-semibold text-teal-900 shadow-sm underline-offset-2 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <details className="group/dd mt-3 rounded-xl border border-slate-200/70 bg-slate-50/50">
                    <summary className="rounded-xl px-3 py-2 text-sm font-semibold text-teal-800">
                      Search DDInter names (optional)
                    </summary>
                    <div className="px-3 pb-3">
                      <DrugNameAutocomplete
                        label={`DDInter drug name search for candidate ${index + 1}`}
                        onSelect={(name) => onSetDdinterName(candidate.id, name)}
                      />
                    </div>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {hasCandidates ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={onConfirm}
            disabled={!canConfirm || confirmed}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-semibold shadow-md ring-1 ring-inset transition-all ${
              confirmed
                ? 'bg-emerald-600 text-white shadow-emerald-900/20 ring-white/10'
                : 'bg-gradient-to-b from-slate-900 to-slate-950 text-white shadow-slate-900/20 ring-white/10 hover:from-slate-800 hover:to-slate-900'
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {confirmed ? (
              <>
                <CheckCircleIcon className="h-5 w-5" />
                Medicine list confirmed
              </>
            ) : (
              'Confirm medicine list'
            )}
          </button>

          {hasBlankName && !confirmed ? (
            <p className="mt-2 text-sm text-rose-700">
              Fix blank medicine names before confirming the list.
            </p>
          ) : null}

          {confirmed ? (
            <div className="mt-3">
              <Alert variant="success" title="Entries confirmed for interaction checking">
                <p>
                  {candidates.length} reviewed{' '}
                  {candidates.length === 1 ? 'entry is' : 'entries are'} marked ready.
                  Confirmation is not medical validation. Editing an entry reopens the list for
                  review.
                </p>
                <p className="mt-1">
                  {!canCheckPair
                    ? 'Add at least two medicines to check a pair.'
                    : 'Choose Check drug interactions in the report panel.'}
                </p>
              </Alert>
            </div>
          ) : (
            <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
              Confirmation only records that you reviewed these names. It does not check them for
              interactions or verify them clinically.
            </p>
          )}
        </div>
      ) : null}
    </SectionCard>
  )
}
