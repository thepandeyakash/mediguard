import type {
  AnalysisReport,
  MedicineResolution,
  Severity,
} from '../types/analysis'
import { ANALYSIS_IDLE_MESSAGE } from '../types/analysis'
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

const WORKFLOW = [
  {
    label: 'Conservative name normalization',
    note: 'RxNorm exact-or-normalized search, then an unambiguous ingredient',
  },
  {
    label: 'Exact DDInter name match',
    note: 'No fuzzy or brand-to-generic guessing',
  },
  {
    label: 'Pairwise source lookup',
    note: 'Only the level stored in the local DDInter bulk dataset',
  },
]

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

function SeverityBadge({ severity }: { severity?: Severity }) {
  if (!severity) {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
        Severity unavailable
      </span>
    )
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${SEVERITY_STYLES[severity]}`}
    >
      {severity}
    </span>
  )
}

function FindingCard({
  finding,
  explanationNote,
}: {
  finding: AnalysisReport['findings'][number]
  explanationNote: string
}) {
  const rawMatches =
    finding.medicineA.trim().toLowerCase() === finding.matchedA.toLowerCase() &&
    finding.medicineB.trim().toLowerCase() === finding.matchedB.toLowerCase()

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            {finding.medicineA} + {finding.medicineB}
          </p>
          {!rawMatches ? (
            <p className="mt-0.5 text-[11px] text-slate-500">
              Matched as {finding.matchedA} + {finding.matchedB}
            </p>
          ) : null}
        </div>
        <SeverityBadge severity={finding.severity} />
      </div>

      <dl className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
        <div>
          <dt className="font-semibold text-slate-700">Source evidence (DDInter)</dt>
          <dd className="mt-1 space-y-1">
            {finding.evidence.map((evidence, index) => (
              <div
                key={`${evidence.identifier ?? 'evidence'}-${index}`}
                className="rounded-md bg-slate-50 px-2 py-1.5"
              >
                <p className="font-medium text-slate-800">{evidence.source}</p>
                {evidence.identifier ? (
                  <p className="text-[11px] text-slate-500">
                    Record pair: {evidence.identifier}
                  </p>
                ) : null}
                {evidence.files.length > 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Source file{evidence.files.length === 1 ? '' : 's'}:{' '}
                    {evidence.files.join(', ')}
                  </p>
                ) : null}
                {evidence.url ? (
                  <a
                    href={evidence.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-block text-[11px] font-medium text-teal-800 underline underline-offset-2"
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
          <dt className="font-semibold text-slate-700">
            Automated explanation — not available
          </dt>
          <dd>{explanationNote}</dd>
        </div>
      </dl>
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
    <li className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{resolution.rawName}</p>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
          {STATUS_LABEL[resolution.status]}
        </span>
      </div>

      <p className="mt-1 text-xs leading-relaxed text-amber-950/90">{resolution.note}</p>

      {resolution.rxnormRxcui || resolution.ingredientName ? (
        <p className="mt-1 text-[11px] text-amber-900/80">
          RxNorm:
          {resolution.rxnormRxcui ? ` RxCUI ${resolution.rxnormRxcui}` : ''}
          {resolution.ingredientName ? ` · ${resolution.ingredientName}` : ''}
        </p>
      ) : null}

      {resolution.suggestions.length > 0 ? (
        <div className="mt-2">
          <p className="text-[11px] font-medium text-amber-900">
            Real DDInter names to consider (choose one in step 3):
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {resolution.suggestions.map((suggestion) => (
              <button
                key={`${suggestion.name}-${suggestion.ddinterId}`}
                type="button"
                onClick={() => onApplySuggestion(resolution.rawName, suggestion.name)}
                className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Use {suggestion.name}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-amber-900/70">
            Selecting a name only matches the source entry. It is not clinical verification.
          </p>
        </div>
      ) : (
        <p className="mt-1 text-[11px] text-amber-900/80">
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
}: ReportPanelProps) {
  const canCheck = confirmedCount >= 2 && !loading

  return (
    <SectionCard
      id="report"
      step="4"
      title="Interaction report"
      description="Exact-name lookups in the local, partial DDInter dataset. Not clinical validation."
    >
      {error ? (
        <Alert variant="error" title="Interaction check failed" className="mb-3">
          {error}
        </Alert>
      ) : null}

      {!report ? (
        <>
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
              <ClipboardIcon className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">No analysis run yet</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-slate-600">
              {ANALYSIS_IDLE_MESSAGE}
            </p>
          </div>

          {confirmedCount > 0 ? (
            <Alert variant="info" className="mt-3">
              {confirmedCount} confirmed{' '}
              {confirmedCount === 1 ? 'medicine entry is' : 'medicine entries are'} saved for this
              session only. They have not been normalized or checked for interactions.
            </Alert>
          ) : null}

          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              How this check works
            </p>
            <ul className="mt-2 space-y-1.5">
              {WORKFLOW.map((item) => (
                <li
                  key={item.label}
                  className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600"
                >
                  <span className="font-medium text-slate-800">{item.label}.</span> {item.note}
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <div className="space-y-4">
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
            <span className="text-[11px] text-slate-500">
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

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Dataset used
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-600">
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
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              {report.dataset.source}. This is a partial bulk export; its coverage is limited.
            </p>
            {report.dataset.partial ? (
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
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

          <section aria-labelledby="findings-heading">
            <h3 id="findings-heading" className="text-sm font-semibold text-slate-900">
              Findings ({report.findings.length})
            </h3>

            {report.findings.length > 0 ? (
              <ul className="mt-2 space-y-2.5">
                {report.findings.map((finding, index) => (
                  <FindingCard
                    key={`${finding.matchedA}-${finding.matchedB}-${index}`}
                    finding={finding}
                    explanationNote={report.explanationNote}
                  />
                ))}
              </ul>
            ) : report.pairsChecked === 0 ? (
              <Alert variant="warning" title="No medicine pairs could be checked" className="mt-2">
                Fewer than two names resolved to the DDInter list. No pair-level result is
                available, and this does not establish that any combination is safe.
              </Alert>
            ) : (
              <Alert variant="warning" title="No matching DDInter record" className="mt-2">
                <p>{report.noMatchMessage}</p>
                <p className="mt-1">
                  {report.pairsChecked} pair{report.pairsChecked === 1 ? '' : 's'} checked,{' '}
                  {report.pairsWithoutRecords} without a matching record.
                </p>
              </Alert>
            )}

            {report.findings.length > 0 && report.pairsWithoutRecords > 0 ? (
              <Alert variant="info" className="mt-2">
                {report.pairsWithoutRecords} of {report.pairsChecked} checked pair
                {report.pairsChecked === 1 ? '' : 's'} had no matching record. That absence does not
                establish safety.
              </Alert>
            ) : null}
          </section>

          {report.unresolved.length > 0 ? (
            <section aria-labelledby="unresolved-heading">
              <h3 id="unresolved-heading" className="text-sm font-semibold text-slate-900">
                Names needing review ({report.unresolved.length})
              </h3>
              <ul className="mt-2 space-y-2">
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

          <section aria-labelledby="limitations-heading">
            <h3 id="limitations-heading" className="text-sm font-semibold text-slate-900">
              Limitations
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
              {report.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
            <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
              {report.disclaimer}
            </p>
          </section>
        </div>
      )}

      <div className="mt-4">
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

        {confirmedCount < 2 ? (
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Confirm at least two medicines in step 3 to check a pair. A single medicine has no pair
            to check.
          </p>
        ) : null}
      </div>
    </SectionCard>
  )
}
