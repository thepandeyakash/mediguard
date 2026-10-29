import type { AnalysisReport, Severity } from '../types/analysis'
import { InteractionGraph } from './InteractionGraph'

interface InteractionOverviewProps {
  report: AnalysisReport | null
  focusedFindingKey?: string | null
  onFindingFocus?: (key: string) => void
  onNodeSelect?: (medicine: string) => void
}

type SeverityCount = Severity | 'Unknown'

const COUNT_STYLES: Record<
  SeverityCount,
  { dot: string; card: string; value: string }
> = {
  Major: {
    dot: 'bg-rose-500',
    card: 'border-rose-200 bg-rose-50/70',
    value: 'text-rose-900',
  },
  Moderate: {
    dot: 'bg-amber-500',
    card: 'border-amber-200 bg-amber-50/70',
    value: 'text-amber-900',
  },
  Minor: {
    dot: 'bg-sky-500',
    card: 'border-sky-200 bg-sky-50/70',
    value: 'text-sky-900',
  },
  Unknown: {
    dot: 'bg-slate-400',
    card: 'border-slate-200 bg-slate-50',
    value: 'text-slate-800',
  },
}

const COUNT_ORDER: SeverityCount[] = ['Major', 'Moderate', 'Minor', 'Unknown']

function SeverityCounts({ report }: { report: AnalysisReport }) {
  const counts: Record<SeverityCount, number> = {
    Major: 0,
    Moderate: 0,
    Minor: 0,
    Unknown: 0,
  }

  report.findings.forEach((finding) => {
    const severity: SeverityCount = finding.severity ?? 'Unknown'
    counts[severity] += 1
  })

  return (
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {COUNT_ORDER.map((severity) => (
        <div
          key={severity}
          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${COUNT_STYLES[severity].card}`}
        >
          <dt className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${COUNT_STYLES[severity].dot}`}
            />
            {severity}
          </dt>
          <dd className={`text-base font-semibold tabular-nums ${COUNT_STYLES[severity].value}`}>
            {counts[severity]}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function InteractionOverview({
  report,
  focusedFindingKey,
  onFindingFocus,
  onNodeSelect,
}: InteractionOverviewProps) {
  const findings = report?.findings ?? []
  const medicines =
    report?.medicines.map((medicine) => medicine.ddinterName ?? medicine.rawName) ?? []

  return (
    <section
      id="interaction-overview"
      aria-labelledby="interaction-overview-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="interaction-overview-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Interaction overview
          </h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">
            Edge colours show the severity recorded for the current report. Select an edge to jump
            to its finding.
          </p>
        </div>
        {report ? (
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            {report.pairsChecked} pair{report.pairsChecked === 1 ? '' : 's'} checked
          </span>
        ) : null}
      </div>

      {report ? (
        <SeverityCounts report={report} />
      ) : (
        <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Severity counts will appear here after an interaction check.
        </p>
      )}

      <div className="mt-4">
        <InteractionGraph
          medicines={medicines}
          findings={findings}
          focusedFindingKey={focusedFindingKey}
          hasReport={Boolean(report)}
          onEdgeSelect={onFindingFocus}
          onNodeSelect={onNodeSelect}
        />
      </div>

      {report && findings.length === 0 ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900">
          No interaction edges are shown for this report. A missing DDInter record does not
          establish that a combination is safe.
        </p>
      ) : null}

      <p className="mt-3 text-xs leading-relaxed text-slate-500">
        Counts only include findings with a matching record in the current report. Unknown severity
        is distinct from Minor. Do not treat a missing interaction as evidence of safety.
      </p>
    </section>
  )
}
