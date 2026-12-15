import type { AnalysisReport } from '../types/analysis'
import { InteractionGraph } from './InteractionGraph'

interface InteractionOverviewProps {
  report: AnalysisReport | null
  focusedFindingKey?: string | null
  onFindingFocus?: (key: string) => void
  onNodeSelect?: (medicine: string) => void
}

const LEGEND: Array<{ label: string; dot: string }> = [
  { label: 'Major', dot: 'bg-rose-500' },
  { label: 'Moderate', dot: 'bg-amber-500' },
  { label: 'Minor', dot: 'bg-sky-500' },
  { label: 'Unknown severity', dot: 'bg-slate-500' },
]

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
      className="scroll-mt-24 rounded-3xl border border-slate-900/5 bg-white/80 p-5 shadow-soft backdrop-blur sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="interaction-overview-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Interaction overview
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
            A secondary visual summary of the same records. Each medicine is a dot and each line
            is a dataset record. Select a connection to jump to its finding.
          </p>
        </div>
        {report ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {LEGEND.map((item) => (
              <span key={item.label} className="flex items-center gap-1.5 text-slate-500">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${item.dot}`} />
                {item.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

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
        <p className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/60 px-3.5 py-2.5 text-sm leading-relaxed text-amber-950">
          No interaction edges are shown for this report. A missing DDInter record does not
          establish that a combination is safe.
        </p>
      ) : null}

      <p className="mt-3 text-sm leading-relaxed text-slate-500">
        Only findings with a matching record appear here. Unknown severity is distinct from Minor.
        Do not treat a missing interaction as evidence of safety.
      </p>
    </section>
  )
}
