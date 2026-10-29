import { useEffect, useRef, useState } from 'react';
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
import { ClipboardIcon, SpinnerIcon } from './Icons'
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

const SEVERITY_STYLES: Record<Severity, string> = {
  Major: 'bg-rose-50 text-rose-800 ring-rose-200',
  Moderate: 'bg-amber-50 text-amber-800 ring-amber-200',
  Minor: 'bg-sky-50 text-sky-800 ring-sky-200',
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
      <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
        Unknown severity
      </span>
    )
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${SEVERITY_STYLES[severity]}`}
    >
      {severity}
    </span>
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
    <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">FDA label evidence</p>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-teal-900 ring-1 ring-inset ring-teal-200">
          {evidenceStatus}
        </span>
      </div>

      {summary ? (
        <div className="mt-2.5">
          <p className="text-xs font-semibold text-slate-700">
            AI-generated summary — may be incomplete
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate-800">{summary}</p>
        </div>
      ) : (
        <p className="mt-2.5 text-sm leading-relaxed text-slate-800">
          {explanation.aiExplanation.message}
        </p>
      )}

      <details className="mt-3 rounded-lg border border-teal-100 bg-white">
        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold text-slate-800 marker:text-teal-700">
          <span>FDA evidence and details</span>
          <span className="text-xs font-normal text-slate-500">
            {excerpts.length} excerpt{excerpts.length === 1 ? '' : 's'}
          </span>
        </summary>

        <div className="space-y-3 border-t border-slate-100 p-3">
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-500">Retrieval</dt>
              <dd className="mt-0.5 font-medium text-slate-800">
                {explanation.fdaEvidence.retrievalStatus === 'available'
                  ? 'Available'
                  : 'Evidence unavailable'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Evidence status</dt>
              <dd className="mt-0.5 font-medium text-slate-800">{evidenceStatus}</dd>
            </div>
            {explanation.fdaEvidence.ambiguousLabelCount > 0 ? (
              <div className="col-span-2">
                <dt className="text-slate-500">Ambiguous label matches</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {explanation.fdaEvidence.ambiguousLabelCount}
                </dd>
              </div>
            ) : null}
          </dl>

          {explanation.fdaEvidence.retrievalReason ? (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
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
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                  >
                    <p className="text-xs leading-relaxed text-slate-700">
                      {isExpanded ? excerpt.text : preview.text}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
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
                          className="font-medium text-teal-800 underline underline-offset-2 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          {isExpanded ? 'Show less' : 'Show full excerpt'}
                        </button>
                      ) : null}
                      <a
                        href={excerpt.sourceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-teal-800 underline underline-offset-2 hover:text-teal-900"
                      >
                        FDA label · {excerpt.section.replaceAll('_', ' ')}
                      </a>
                      {excerpt.explicitlyNamesPartner ? (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-inset ring-teal-200">
                          Names both medicines
                        </span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
              No matching FDA label excerpts were returned for this pair. The evidence status
              above reflects the backend result.
            </p>
          )}

          <p className="text-xs leading-relaxed text-slate-500">{explanation.disclaimer}</p>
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
      className={`rounded-xl border bg-white p-4 transition-shadow focus:outline-none ${
        isFocused
          ? 'border-teal-500 shadow-md ring-2 ring-teal-500/25'
          : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">
            {finding.medicineA} + {finding.medicineB}
          </p>
          {!rawMatches ? (
            <p className="mt-0.5 text-xs text-slate-500">
              Matched as {finding.matchedA} + {finding.matchedB}
            </p>
          ) : null}
        </div>
        <SeverityBadge severity={finding.severity} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        <span className="font-medium text-slate-700">
          {primaryEvidence?.source ?? 'DDInter source record'}
        </span>
        {primaryEvidence?.url ? (
          <a
            href={primaryEvidence.url}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-teal-800 underline underline-offset-2 hover:text-teal-900"
          >
            View source
          </a>
        ) : null}
      </div>

      <details className="mt-2 rounded-lg border border-slate-200 bg-slate-50/70">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-slate-700 marker:text-teal-700">
          DDInter source details
        </summary>
        <dl className="space-y-2.5 border-t border-slate-200 p-3 text-xs leading-relaxed text-slate-600">
          <div>
            <dt className="font-semibold text-slate-700">Source evidence (DDInter)</dt>
            <dd className="mt-1 space-y-1.5">
              {finding.evidence.map((evidence, index) => (
                <div
                  key={`${evidence.identifier ?? 'evidence'}-${index}`}
                  className="rounded-md bg-white px-2.5 py-2"
                >
                  <p className="font-medium break-words text-slate-800">{evidence.source}</p>
                  {evidence.identifier ? (
                    <p className="mt-0.5 break-words text-slate-500">
                      Record pair: {evidence.identifier}
                    </p>
                  ) : null}
                  {evidence.files.length > 0 ? (
                    <p className="mt-0.5 break-words text-slate-500">
                      Source file{evidence.files.length === 1 ? '' : 's'}:{' '}
                      {evidence.files.join(', ')}
                    </p>
                  ) : null}
                  {evidence.url ? (
                    <a
                      href={evidence.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block font-medium text-teal-800 underline underline-offset-2"
                    >
                      DDInter dataset site
                    </a>
                  ) : null}
                </div>
              ))}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-700">Source description</dt>
            <dd>
              {finding.sourceDescription
                ? finding.sourceDescription
                : 'Not provided by the DDInter bulk dataset.'}
            </dd>
          </div>

          <div>
            <dt className="font-semibold text-slate-700">Severity meaning</dt>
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
            <dt className="font-semibold text-slate-700">Automated explanation</dt>
            <dd>{explanationNote}</dd>
          </div>
        </dl>
      </details>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onExplain}
          disabled={loading}
          className="rounded-lg border border-teal-700 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? 'Loading FDA evidence…'
            : explanation
              ? 'Refresh FDA evidence'
              : 'Explain with FDA evidence'}
        </button>
        {error ? (
          <p role="alert" className="text-xs text-rose-700">
            {error}
          </p>
        ) : null}
      </div>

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
    <li className="rounded-lg border border-amber-200 bg-amber-50/60 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{resolution.rawName}</p>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
          {STATUS_LABEL[resolution.status]}
        </span>
      </div>

      <p className="mt-1 text-xs leading-relaxed text-amber-950/90">{resolution.note}</p>

      {resolution.rxnormRxcui || resolution.ingredientName ? (
        <p className="mt-1 text-xs text-amber-900/80">
          RxNorm:
          {resolution.rxnormRxcui ? ` RxCUI ${resolution.rxnormRxcui}` : ''}
          {resolution.ingredientName ? ` · ${resolution.ingredientName}` : ''}
        </p>
      ) : null}

      {resolution.suggestions.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-amber-900">
            Real DDInter names to consider (choose one in step 3):
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {resolution.suggestions.map((suggestion) => (
              <button
                key={`${suggestion.name}-${suggestion.ddinterId}`}
                type="button"
                onClick={() => onApplySuggestion(resolution.rawName, suggestion.name)}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Use {suggestion.name}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-amber-900/70">
            Selecting a name only matches the source entry. It is not clinical verification.
          </p>
        </div>
      ) : (
        <p className="mt-1 text-xs text-amber-900/80">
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
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <>
          <SpinnerIcon className="h-4 w-4 animate-spin" />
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
      title="Interaction report"
      description="Only pairs with a matching record in the local, partial DDInter dataset are listed. This is not clinical validation."
    >
      {error ? (
        <Alert variant="error" title="Interaction check failed" className="mb-3">
          {error}
        </Alert>
      ) : null}

      {!report ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
              <ClipboardIcon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">No analysis run yet</p>
            <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-slate-600">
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

          <p className="text-sm leading-relaxed text-slate-600">
            Results only include pairs with a matching record in the local DDInter dataset. A
            missing record does not establish that a combination is safe.
          </p>

          {checkButton}

          {confirmedCount < 2 ? (
            <p className="text-xs leading-relaxed text-slate-500">
              Confirm at least two medicines in step 3 to check a pair. A single medicine has no
              pair to check.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                report.status === 'completed'
                  ? 'bg-slate-100 text-slate-700 ring-slate-200'
                  : 'bg-amber-50 text-amber-900 ring-amber-200'
              }`}
            >
              {report.status === 'completed' ? 'Analysis completed' : 'Partial analysis'}
            </span>
            <span className="text-xs text-slate-500">
              {report.pairsChecked} pair{report.pairsChecked === 1 ? '' : 's'} checked
            </span>
          </div>

          {report.status === 'partial' ? (
            <Alert variant="warning" title="This result is partial">
              At least one name could not be resolved, or the local dataset is incomplete. Only
              resolved names were checked. A missing result is not evidence that a combination is
              safe.
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <section aria-labelledby="findings-heading">
                <h3 id="findings-heading" className="text-base font-semibold text-slate-900">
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
                  <h3 id="unresolved-heading" className="text-base font-semibold text-slate-900">
                    Names needing review ({report.unresolved.length})
                  </h3>
                  <ul className="mt-3 space-y-2.5">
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

            <aside className="min-w-0 space-y-4">
              <section aria-labelledby="limitations-heading">
                <h3 id="limitations-heading" className="text-base font-semibold text-slate-900">
                  Limitations
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-slate-600">
                  {report.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-600">
                  {report.disclaimer}
                </p>
              </section>

              <details className="rounded-xl border border-slate-200 bg-slate-50/70">
                <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-slate-800 marker:text-teal-700">
                  Dataset details
                </summary>
                <div className="border-t border-slate-200 p-3">
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-600">
                    <div>
                      <dt className="text-slate-500">Files</dt>
                      <dd className="font-medium text-slate-800">
                        {report.dataset.filesLoaded}/{report.dataset.filesExpected} loaded
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Drug names</dt>
                      <dd className="font-medium text-slate-800">
                        {formatNumber(report.dataset.uniqueDrugs)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Unique pairs</dt>
                      <dd className="font-medium text-slate-800">
                        {formatNumber(report.dataset.uniquePairs)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Rows loaded</dt>
                      <dd className="font-medium text-slate-800">
                        {formatNumber(report.dataset.rowsLoaded)}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    {report.dataset.source}. This is a partial bulk export; its coverage is limited.
                  </p>
                  {report.dataset.partial ? (
                    <p className="mt-1.5 text-xs leading-relaxed text-amber-800">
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

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                {checkButton}
                {confirmedCount < 2 ? (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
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
