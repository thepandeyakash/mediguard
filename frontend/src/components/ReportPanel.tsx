import { useEffect, useRef, useState } from 'react'
import type {
  AnalysisReport,
  ExplainFindingResponse,
  FdaEvidenceStatus,
  MedicineResolution,
  Severity,
} from '../types/analysis'
import { ANALYSIS_IDLE_MESSAGE } from '../types/analysis'
import { findingKey } from '../lib/findings'
import { Alert } from './Alert'
import { ClipboardIcon, InfoIcon, SpinnerIcon } from './Icons'
import { SectionCard } from './SectionCard'

interface ReportPanelProps {
  confirmedCount: number
  report: AnalysisReport | null
  loading: boolean
  error: string | null
  onCheck: () => void
  onApplySuggestion: (rawName: string, ddinterName: string) => void
  explanations: Record<string, ExplainFindingResponse>
  explanationLoading: Record<string, boolean>
  explanationErrors: Record<string, string>
  onExplain: (medicineA: string, medicineB: string) => void
  focusedFindingKey?: string | null
}

type SeverityKey = Severity | 'Unknown'

const SEVERITY_BADGE: Record<Severity, string> = {
  Major: 'bg-rose-50 text-rose-800 ring-rose-200',
  Moderate: 'bg-amber-50 text-amber-800 ring-amber-200',
  Minor: 'bg-sky-50 text-sky-800 ring-sky-200',
}

const SEVERITY_DOT: Record<SeverityKey, string> = {
  Major: 'bg-rose-500',
  Moderate: 'bg-amber-500',
  Minor: 'bg-sky-500',
  Unknown: 'bg-slate-400',
}

const SEVERITY_TILE: Record<SeverityKey, string> = {
  Major: 'border-rose-100 bg-rose-50/60 text-rose-900',
  Moderate: 'border-amber-100 bg-amber-50/60 text-amber-900',
  Minor: 'border-sky-100 bg-sky-50/60 text-sky-900',
  Unknown: 'border-slate-200 bg-slate-50 text-slate-700',
}

const SEVERITY_ACCENT: Record<SeverityKey, string> = {
  Major: 'border-l-rose-500',
  Moderate: 'border-l-amber-500',
  Minor: 'border-l-sky-500',
  Unknown: 'border-l-slate-300',
}

const STATUS_LABEL: Record<MedicineResolution['status'], string> = {
  resolved: 'Resolved',
  needs_selection: 'Needs DDInter selection',
  ambiguous: 'Ambiguous',
  unresolved: 'Unresolved',
}

const EVIDENCE_STATUS_LABEL: Record<FdaEvidenceStatus, string> = {
  supporting_label_evidence_found: 'Supporting label evidence found',
  general_label_warning_only: 'General label warning only',
  insufficient_evidence: 'Insufficient evidence',
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

function humanizeEvidenceStatus(status: string): string {
  return (
    EVIDENCE_STATUS_LABEL[status as FdaEvidenceStatus] ??
    status.replaceAll('_', ' ')
  )
}

function buildSummary(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) {
    return ''
  }

  const sentences = normalized.match(/[^.!?]+[.!?]+(?:["')\]]*)?|[^.!?]+$/g) ?? [
    normalized,
  ]
  const selected = sentences.slice(0, 3).map((sentence) => sentence.trim()).join(' ')
  const words = selected.split(' ')

  if (words.length > 100) {
    return `${words.slice(0, 100).join(' ').replace(/[.,;:!?…]+$/, '')}…`
  }

  return sentences.length > 3
    ? `${selected.replace(/[.,;:!?…]+$/, '')}…`
    : selected
}

function buildExcerptPreview(text: string): { text: string; truncated: boolean } {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const maxLength = 240

  if (normalized.length <= maxLength) {
    return { text: normalized, truncated: false }
  }

  const clipped = normalized.slice(0, maxLength)
  const lastSpace = clipped.lastIndexOf(' ')
  const preview = lastSpace > maxLength * 0.6 ? clipped.slice(0, lastSpace) : clipped

  return { text: `${preview.trim()}…`, truncated: true }
}

function SeverityBadge({ severity }: { severity?: Severity }) {
  if (!severity) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-sm font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        Unknown severity
      </span>
    )
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ring-1 ring-inset ${SEVERITY_BADGE[severity]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${SEVERITY_DOT[severity]}`}
      />
      {severity}
    </span>
  )
}

function SeveritySummary({ report }: { report: AnalysisReport }) {
  const counts: Record<SeverityKey, number> = {
    Major: 0,
    Moderate: 0,
    Minor: 0,
    Unknown: 0,
  }

  report.findings.forEach((finding) => {
    const key: SeverityKey = finding.severity ?? 'Unknown'
    counts[key] += 1
  })

  const order: SeverityKey[] = ['Major', 'Moderate', 'Minor', 'Unknown']

  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {order.map((severity) => (
        <div
          key={severity}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${SEVERITY_TILE[severity]}`}
        >
          <dt className="flex items-center gap-1.5 text-sm font-medium">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${SEVERITY_DOT[severity]}`}
            />
            {severity}
          </dt>
          <dd className="text-lg font-semibold tabular-nums">{counts[severity]}</dd>
        </div>
      ))}
    </dl>
  )
}

function FdaEvidenceBlock({ explanation }: { explanation: ExplainFindingResponse }) {
  const [expandedExcerpts, setExpandedExcerpts] = useState<Record<string, boolean>>({})
  const summary = explanation.aiExplanation.summary
    ? buildSummary(explanation.aiExplanation.summary)
    : ''
  const excerpts = explanation.fdaEvidence.excerpts
  const evidenceStatus = humanizeEvidenceStatus(explanation.fdaEvidence.evidenceStatus)

  return (
    <div className="mt-3 rounded-2xl border border-teal-200/70 bg-gradient-to-b from-teal-50/70 to-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">FDA label evidence</p>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-teal-950 ring-1 ring-inset ring-teal-200">
          {evidenceStatus}
        </span>
      </div>

      <div className="mt-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          AI-generated summary — may be incomplete
        </p>
        <p className="mt-1 text-[0.95rem] leading-relaxed text-slate-800">
          {summary || explanation.aiExplanation.message}
        </p>
      </div>

      <details className="mt-2.5 rounded-xl border border-teal-100 bg-white">
        <summary className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-800">
          <span className="flex-1">FDA evidence and details</span>
          <span className="text-xs font-normal text-slate-500">
            {excerpts.length} excerpt{excerpts.length === 1 ? '' : 's'}
          </span>
        </summary>

        <div className="space-y-3 border-t border-slate-100 p-3.5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-slate-500">Retrieval</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {explanation.fdaEvidence.retrievalStatus === 'available'
                  ? 'Available'
                  : 'Evidence unavailable'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Evidence status</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{evidenceStatus}</dd>
            </div>
            {explanation.fdaEvidence.ambiguousLabelCount > 0 ? (
              <div className="col-span-2">
                <dt className="text-slate-500">Ambiguous label matches</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {explanation.fdaEvidence.ambiguousLabelCount}
                </dd>
              </div>
            ) : null}
          </dl>

          {explanation.fdaEvidence.retrievalReason ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-600">
              {explanation.fdaEvidence.retrievalReason}
            </p>
          ) : null}

          {excerpts.length > 0 ? (
            <ul className="space-y-2.5">
              {excerpts.map((excerpt) => {
                const preview = buildExcerptPreview(excerpt.text)
                const isExpanded = Boolean(expandedExcerpts[excerpt.excerptId])

                return (
                  <li
                    key={excerpt.excerptId}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3"
                  >
                    <p className="text-sm leading-relaxed text-slate-700">
                      {isExpanded ? excerpt.text : preview.text}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                      {preview.truncated ? (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedExcerpts((previous) => ({
                              ...previous,
                              [excerpt.excerptId]: !previous[excerpt.excerptId],
                            }))
                          }
                          className="font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900"
                        >
                          {isExpanded ? 'Show less' : 'Show full excerpt'}
                        </button>
                      ) : null}
                      <a
                        href={excerpt.sourceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900"
                      >
                        FDA label · {excerpt.section.replaceAll('_', ' ')}
                      </a>
                      {excerpt.explicitlyNamesPartner ? (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-900 ring-1 ring-inset ring-teal-200">
                          Names both medicines
                        </span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-600">
              No matching FDA label excerpts were returned for this pair. The evidence status
              above reflects the backend result.
            </p>
          )}

          <p className="text-sm leading-relaxed text-slate-500">{explanation.disclaimer}</p>
        </div>
      </details>
    </div>
  )
}

function FindingCard({
  finding,
  explanationNote,
  explanation,
  loading,
  error,
  onExplain,
  isFocused,
}: {
  finding: AnalysisReport['findings'][number]
  explanationNote: string
  explanation?: ExplainFindingResponse
  loading: boolean
  error?: string
  onExplain: () => void
  isFocused: boolean
}) {
  const cardRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (!isFocused) {
      return
    }
    const card = cardRef.current
    if (!card) {
      return
    }
    card.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
    card.focus({ preventScroll: true })
  }, [isFocused])

  const rawMatches =
    finding.medicineA.trim().toLowerCase() === finding.matchedA.toLowerCase() &&
    finding.medicineB.trim().toLowerCase() === finding.matchedB.toLowerCase()
  const primaryEvidence = finding.evidence[0]

  return (
    <li
      ref={cardRef}
      tabIndex={isFocused ? -1 : undefined}
      className={`card-lift rounded-2xl border border-l-4 bg-white p-4 shadow-soft transition-shadow focus:outline-none sm:p-5 ${
        isFocused
          ? 'border-teal-500 shadow-lift ring-2 ring-teal-500/25'
          : `border-slate-900/5 ${SEVERITY_ACCENT[finding.severity ?? 'Unknown']}`
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <SeverityBadge severity={finding.severity} />
        {!rawMatches ? (
          <p className="pt-1 text-right text-xs leading-relaxed text-slate-500">
            matched as {finding.matchedA} + {finding.matchedB}
          </p>
        ) : null}
      </div>

      <h4 className="mt-2 text-lg font-semibold leading-snug tracking-tight text-slate-900">
        {finding.medicineA} + {finding.medicineB}
      </h4>

      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
        <span>{primaryEvidence?.source ?? 'DDInter source record'}</span>
        {primaryEvidence?.url ? (
          <>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <a
              href={primaryEvidence.url}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-teal-800 underline underline-offset-2 hover:text-teal-900"
            >
              View source
            </a>
          </>
        ) : null}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onExplain}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/60 px-3 py-1.5 text-sm font-semibold text-teal-900 hover:border-teal-300 hover:bg-teal-100/60 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? 'Loading FDA evidence…'
            : explanation
              ? 'Refresh FDA evidence'
              : 'Explain with FDA evidence'}
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      ) : null}

      <details className="mt-3 rounded-xl border border-slate-200/70 bg-slate-50/50">
        <summary className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700">
          DDInter source details
        </summary>
        <dl className="space-y-3 border-t border-slate-200/70 p-3.5 text-sm leading-relaxed text-slate-600">
          <div>
            <dt className="font-semibold text-slate-800">Source evidence (DDInter)</dt>
            <dd className="mt-1.5 space-y-2">
              {finding.evidence.map((evidence, index) => (
                <div
                  key={`${evidence.identifier ?? 'evidence'}-${index}`}
                  className="rounded-lg bg-white p-2.5 ring-1 ring-slate-900/5"
                >
                  <p className="font-medium break-words text-slate-900">{evidence.source}</p>
                  {evidence.identifier ? (
                    <p className="mt-1 break-words text-slate-500">
                      Record pair: {evidence.identifier}
                    </p>
                  ) : null}
                  {evidence.files.length > 0 ? (
                    <p className="mt-1 break-words text-slate-500">
                      Source file{evidence.files.length === 1 ? '' : 's'}:{' '}
                      {evidence.files.join(', ')}
                    </p>
                  ) : null}
                  {evidence.url ? (
                    <a
                      href={evidence.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-block font-semibold text-teal-800 underline underline-offset-2"
                    >
                      DDInter dataset site
                    </a>
                  ) : null}
                </div>
              ))}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-800">Source description</dt>
            <dd>
              {finding.sourceDescription
                ? finding.sourceDescription
                : 'Not provided by the DDInter bulk dataset.'}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-800">Severity meaning</dt>
            <dd>
              {finding.severityDefinition ??
                'Severity unavailable: the source provides no classification for this pair.'}{' '}
              {finding.severity ? (
                <span className="text-slate-500">
                  This is the source's general category definition, not a patient-specific risk
                  assessment.
                </span>
              ) : null}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-800">Automated explanation</dt>
            <dd>{explanationNote}</dd>
          </div>
        </dl>
      </details>

      {explanation ? <FdaEvidenceBlock explanation={explanation} /> : null}
    </li>
  )
}

function ResolutionCard({
  resolution,
  onApplySuggestion,
}: {
  resolution: MedicineResolution
  onApplySuggestion: (rawName: string, ddinterName: string) => void
}) {
  return (
    <li className="rounded-2xl border border-amber-200/70 bg-amber-50/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-base font-semibold text-slate-900">{resolution.rawName}</p>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-900 ring-1 ring-inset ring-amber-200">
          {STATUS_LABEL[resolution.status]}
        </span>
      </div>

      <p className="mt-1.5 text-sm leading-relaxed text-amber-950/90">{resolution.note}</p>

      {resolution.rxnormRxcui || resolution.ingredientName ? (
        <p className="mt-1.5 text-sm text-amber-950/70">
          RxNorm:
          {resolution.rxnormRxcui ? ` RxCUI ${resolution.rxnormRxcui}` : ''}
          {resolution.ingredientName ? ` · ${resolution.ingredientName}` : ''}
        </p>
      ) : null}

      {resolution.suggestions.length > 0 ? (
        <div className="mt-3">
          <p className="text-sm font-semibold text-amber-950">
            Real DDInter names to consider (choose one in step 3):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {resolution.suggestions.map((suggestion) => (
              <button
                key={`${suggestion.name}-${suggestion.ddinterId}`}
                type="button"
                onClick={() => onApplySuggestion(resolution.rawName, suggestion.name)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-semibold text-amber-950 shadow-sm hover:bg-amber-100"
              >
                Use {suggestion.name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-amber-950/70">
            Selecting a name only matches the source entry. It is not clinical verification.
          </p>
        </div>
      ) : (
        <p className="mt-1.5 text-sm text-amber-950/70">
          No name suggestions from the loaded list. Use the DDInter name search in step 3 if you can
          identify the correct source entry.
        </p>
      )}
    </li>
  )
}

export function ReportPanel({
  confirmedCount,
  report,
  loading,
  error,
  onCheck,
  onApplySuggestion,
  explanations,
  explanationLoading,
  explanationErrors,
  onExplain,
  focusedFindingKey,
}: ReportPanelProps) {
  const canCheck = confirmedCount >= 2 && !loading

  const checkButton = (
    <button
      type="button"
      onClick={onCheck}
      disabled={!canCheck}
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-600 to-teal-700 px-4 py-3 text-base font-semibold text-white shadow-md shadow-teal-900/20 ring-1 ring-inset ring-white/10 hover:from-teal-700 hover:to-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <>
          <SpinnerIcon className="h-5 w-5 animate-spin" />
          Checking DDInter records…
        </>
      ) : report ? (
        'Check drug interactions again'
      ) : (
        'Check drug interactions'
      )}
    </button>
  )

  return (
    <SectionCard
      id="report"
      step="4"
      eyebrow="Your results"
      title="Interaction report"
      description="Each pair below comes from the local DDInter dataset. Read the list, then open any pair for full source details. This is not clinical validation."
    >
      {error ? (
        <Alert variant="error" title="Interaction check failed" className="mb-4">
          {error}
        </Alert>
      ) : null}

      {!report ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-5 py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-900/5">
              <ClipboardIcon className="h-6 w-6" />
            </span>
            <p className="mt-3 text-base font-semibold text-slate-800">No analysis run yet</p>
            <p className="mx-auto mt-2 max-w-xl text-[0.95rem] leading-relaxed text-slate-600">
              {ANALYSIS_IDLE_MESSAGE}
            </p>
          </div>

          {confirmedCount > 0 ? (
            <Alert variant="info">
              {confirmedCount} confirmed{' '}
              {confirmedCount === 1 ? 'medicine entry is' : 'medicine entries are'} saved for this
              session only. They have not been normalized or checked for interactions.
            </Alert>
          ) : null}

          <p className="text-[0.95rem] leading-relaxed text-slate-500">
            Results only include pairs with a matching record in the local DDInter dataset. A
            missing record does not establish that a combination is safe.
          </p>

          {checkButton}

          {confirmedCount < 2 ? (
            <p className="text-sm leading-relaxed text-slate-500">
              Confirm at least two medicines in step 3 to check a pair. A single medicine has no
              pair to check.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset ${
                  report.status === 'completed'
                    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                    : 'bg-amber-50 text-amber-900 ring-amber-200'
                }`}
              >
                {report.status === 'completed' ? 'Analysis completed' : 'Partial analysis'}
              </span>
              <span className="text-sm text-slate-500">
                {report.pairsChecked} pair{report.pairsChecked === 1 ? '' : 's'} checked
              </span>
            </div>
          </div>

          {report.status === 'partial' ? (
            <Alert variant="warning" title="This result is partial">
              At least one name could not be resolved, or the local dataset is incomplete. Only
              resolved names were checked. A missing result is not evidence that a combination is
              safe.
            </Alert>
          ) : null}

          <div className="rounded-2xl border border-slate-900/5 bg-slate-50/50 p-3.5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Findings by severity
            </p>
            <SeveritySummary report={report} />
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-3">
            <div className="min-w-0 space-y-5 lg:col-span-2">
              <section aria-labelledby="findings-heading">
                <h3 id="findings-heading" className="text-lg font-semibold text-slate-900">
                  Findings ({report.findings.length})
                </h3>

                {report.findings.length > 0 ? (
                  <ul className="mt-3 space-y-3">
                    {report.findings.map((finding) => {
                      const key = findingKey(finding)
                      return (
                        <FindingCard
                          key={key}
                          finding={finding}
                          explanationNote={report.explanationNote}
                          explanation={explanations[key]}
                          loading={Boolean(explanationLoading[key])}
                          error={explanationErrors[key]}
                          onExplain={() => onExplain(finding.matchedA, finding.matchedB)}
                          isFocused={focusedFindingKey === key}
                        />
                      )
                    })}
                  </ul>
                ) : report.pairsChecked === 0 ? (
                  <Alert variant="warning" title="No medicine pairs could be checked" className="mt-3">
                    Fewer than two names resolved to the DDInter list. No pair-level result is
                    available, and this does not establish that any combination is safe.
                  </Alert>
                ) : (
                  <Alert variant="warning" title="No matching DDInter record" className="mt-3">
                    <p>{report.noMatchMessage}</p>
                    <p className="mt-1">
                      {report.pairsChecked} pair{report.pairsChecked === 1 ? '' : 's'} checked,{' '}
                      {report.pairsWithoutRecords} without a matching record.
                    </p>
                  </Alert>
                )}

                {report.findings.length > 0 && report.pairsWithoutRecords > 0 ? (
                  <Alert variant="info" className="mt-3">
                    {report.pairsWithoutRecords} of {report.pairsChecked} checked pair
                    {report.pairsChecked === 1 ? '' : 's'} had no matching record. That absence does
                    not establish safety.
                  </Alert>
                ) : null}
              </section>

              {report.unresolved.length > 0 ? (
                <section aria-labelledby="unresolved-heading">
                  <h3 id="unresolved-heading" className="text-lg font-semibold text-slate-900">
                    Names needing review ({report.unresolved.length})
                  </h3>
                  <ul className="mt-3 space-y-3">
                    {report.unresolved.map((resolution) => (
                      <ResolutionCard
                        key={`${resolution.rawName}-${resolution.status}`}
                        resolution={resolution}
                        onApplySuggestion={onApplySuggestion}
                      />
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>

            <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
              <section aria-labelledby="limitations-heading" className="rounded-2xl border border-slate-900/5 bg-white p-4 shadow-soft">
                <h3
                  id="limitations-heading"
                  className="flex items-center gap-2 text-base font-semibold text-slate-900"
                >
                  <InfoIcon className="h-4 w-4 text-teal-700" />
                  About these results
                </h3>
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-relaxed text-slate-600">
                  {report.disclaimer}
                </p>

                <details className="mt-2.5 rounded-xl border border-slate-200/70 bg-slate-50/50">
                  <summary className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700">
                    Dataset limitations
                  </summary>
                  <ul className="mt-1 list-disc space-y-2 border-t border-slate-200/70 px-3 py-3 pl-7 text-sm leading-relaxed text-slate-600">
                    {report.limitations.map((limitation) => (
                      <li key={limitation}>{limitation}</li>
                    ))}
                  </ul>
                </details>

                <details className="mt-2 rounded-xl border border-slate-200/70 bg-slate-50/50">
                  <summary className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700">
                    Dataset details
                  </summary>
                  <div className="border-t border-slate-200/70 p-3">
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm text-slate-600">
                      <div>
                        <dt>Files</dt>
                        <dd className="font-medium text-slate-900">
                          {report.dataset.filesLoaded}/{report.dataset.filesExpected} loaded
                        </dd>
                      </div>
                      <div>
                        <dt>Drug names</dt>
                        <dd className="font-medium text-slate-900">
                          {formatNumber(report.dataset.uniqueDrugs)}
                        </dd>
                      </div>
                      <div>
                        <dt>Unique pairs</dt>
                        <dd className="font-medium text-slate-900">
                          {formatNumber(report.dataset.uniquePairs)}
                        </dd>
                      </div>
                      <div>
                        <dt>Rows loaded</dt>
                        <dd className="font-medium text-slate-900">
                          {formatNumber(report.dataset.rowsLoaded)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
                      {report.dataset.source}. This is a partial bulk export; its coverage is
                      limited.
                    </p>
                    {report.dataset.partial ? (
                      <p className="mt-2 text-sm leading-relaxed text-amber-800">
                        Missing or unreadable dataset files:{' '}
                        {report.dataset.filesMissing.length > 0
                          ? report.dataset.filesMissing.join(', ')
                          : 'file error'}{' '}
                        {report.dataset.fileErrorCount > 0
                          ? `(${report.dataset.fileErrorCount} file error${
                              report.dataset.fileErrorCount === 1 ? '' : 's'
                            })`
                          : ''}
                      </p>
                    ) : null}
                  </div>
                </details>
              </section>

              <div className="rounded-2xl border border-slate-900/5 bg-white p-3.5 shadow-soft">
                {checkButton}
                {confirmedCount < 2 ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">
                    Confirm at least two medicines in step 3 to check a pair.
                  </p>
                ) : null}
              </div>
            </aside>
          </div>
        </div>
      )}
    </SectionCard>
  )
}
