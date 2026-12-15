import { useMemo } from 'react'
import type { AnalysisReport } from '../types/analysis'
import { findingKey } from '../lib/findings'
import { ClipboardIcon } from './Icons'

interface InteractionGraphProps {
  /** List of medicine display names (raw or DDInter) */
  medicines: string[]
  /** Findings from the analysis report */
  findings: AnalysisReport['findings']
  /** Finding key to emphasise, usually selected from an edge */
  focusedFindingKey?: string | null
  /** Whether an interaction report has already been run */
  hasReport?: boolean
  /** Callback when a medicine node is clicked */
  onNodeSelect?: (medicine: string) => void
  /** Callback when an interaction edge is clicked */
  onEdgeSelect?: (findingKey: string) => void
}

// Severity colours match the badges used in the interaction report.
const SEVERITY_COLOR: Record<string, string> = {
  Major: '#e11d48', // rose-600
  Moderate: '#d97706', // amber-600
  Minor: '#0284c7', // sky-600
  Unknown: '#64748b', // slate-500
}

const VIEWBOX_WIDTH = 640
const VIEWBOX_HEIGHT = 320
const NODE_RADIUS = 10

interface NodePosition {
  x: number
  y: number
  labelX: number
  labelY: number
  labelAnchor: 'start' | 'middle' | 'end'
}

function shortenLabel(name: string): string {
  return name.length > 22 ? `${name.slice(0, 21)}…` : name
}

function buildNodePositions(nodeNames: string[]): Record<string, NodePosition> {
  const positions: Record<string, NodePosition> = {}
  const count = nodeNames.length

  if (count === 0) {
    return positions
  }

  if (count === 1) {
    positions[nodeNames[0]] = {
      x: VIEWBOX_WIDTH / 2,
      y: VIEWBOX_HEIGHT / 2,
      labelX: 0,
      labelY: 30,
      labelAnchor: 'middle',
    }
    return positions
  }

  if (count === 2) {
    positions[nodeNames[0]] = {
      x: 155,
      y: VIEWBOX_HEIGHT / 2,
      labelX: 0,
      labelY: 30,
      labelAnchor: 'middle',
    }
    positions[nodeNames[1]] = {
      x: VIEWBOX_WIDTH - 155,
      y: VIEWBOX_HEIGHT / 2,
      labelX: 0,
      labelY: 30,
      labelAnchor: 'middle',
    }
    return positions
  }

  const center = { x: VIEWBOX_WIDTH / 2, y: VIEWBOX_HEIGHT / 2 }
  const radius = 110
  const step = (2 * Math.PI) / count

  nodeNames.forEach((name, index) => {
    const angle = index * step - Math.PI / 2 // start at the top
    const labelDirection = Math.cos(angle)
    const labelAnchor: NodePosition['labelAnchor'] =
      labelDirection > 0.3 ? 'start' : labelDirection < -0.3 ? 'end' : 'middle'

    positions[name] = {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
      labelX: labelDirection * 30,
      labelY: Math.sin(angle) * 30 + 4,
      labelAnchor,
    }
  })

  return positions
}

function GraphEmptyState({ hasReport }: { hasReport: boolean }) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200">
        <ClipboardIcon className="h-6 w-6" />
      </span>
      <p className="mt-3 text-base font-semibold text-slate-900">
        {hasReport ? 'No resolvable medicine nodes' : 'No interaction graph yet'}
      </p>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-600">
        {hasReport
          ? 'No medicine names from this report could be placed on the graph. Review any names needing attention in the interaction report above.'
          : 'Confirm at least two medicines and run the interaction check to see how their records connect.'}
      </p>
    </div>
  )
}

export function InteractionGraph({
  medicines,
  findings,
  focusedFindingKey,
  hasReport = false,
  onNodeSelect,
  onEdgeSelect,
}: InteractionGraphProps) {
  const nodeNames = useMemo(() => {
    const seen = new Set<string>()
    const names: string[] = []
    const addName = (value: string | undefined) => {
      const name = value?.trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        names.push(name)
      }
    }

    medicines.forEach(addName)
    findings.forEach((finding) => {
      addName(finding.matchedA ?? finding.medicineA)
      addName(finding.matchedB ?? finding.medicineB)
    })

    return names
  }, [medicines, findings])

  const nodePositions = useMemo(() => buildNodePositions(nodeNames), [nodeNames])

  if (nodeNames.length === 0) {
    return <GraphEmptyState hasReport={hasReport} />
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
      <svg
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
        className="mx-auto h-auto w-full min-w-[520px] max-w-[760px] sm:min-w-0"
        role="group"
        aria-label="Interaction graph. Select a connection to jump to its finding."
      >
        {findings.map((finding, index) => {
          const start =
            nodePositions[finding.matchedA] ??
            nodePositions[finding.medicineA]
          const end =
            nodePositions[finding.matchedB] ??
            nodePositions[finding.medicineB]
          if (!start || !end) {
            return null
          }

          const key = findingKey(finding)
          const isFocused = focusedFindingKey === key
          const colour = SEVERITY_COLOR[finding.severity ?? 'Unknown']
          const label = `${finding.matchedA} and ${finding.matchedB}: ${
            finding.severity ?? 'Unknown'
          } severity`

          return (
            <g key={`${key}-${index}`}>
              <line
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke={colour}
                strokeWidth={isFocused ? 4 : 2.5}
                strokeLinecap="round"
                opacity={focusedFindingKey && !isFocused ? 0.35 : 0.9}
                pointerEvents="none"
              />
              {onEdgeSelect ? (
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="transparent"
                  strokeWidth={18}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select finding: ${label}`}
                  onClick={() => onEdgeSelect(key)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      onEdgeSelect(key)
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                />
              ) : null}
            </g>
          )
        })}

        {nodeNames.map((name) => {
          const position = nodePositions[name]
          if (!position) {
            return null
          }

          return (
            <g
              key={name}
              transform={`translate(${position.x},${position.y})`}
              className="group"
            >
              <title>{name}</title>
              <circle
                r={NODE_RADIUS + 4}
                fill="#ffffff"
                stroke="#0f766e"
                strokeWidth={1.5}
                className="transition group-hover:fill-teal-50"
              />
              <circle
                r={NODE_RADIUS}
                fill="#f0fdfa"
                stroke="#0d9488"
                strokeWidth={1.5}
                pointerEvents="none"
              />
              <text
                x={position.labelX}
                y={position.labelY}
                textAnchor={position.labelAnchor}
                fontSize={14}
                fontWeight={600}
                fill="#1f2937"
                stroke="#ffffff"
                strokeWidth={4}
                paintOrder="stroke"
                pointerEvents="none"
              >
                {shortenLabel(name)}
              </text>
              <circle
                r={20}
                fill="transparent"
                role={onNodeSelect ? 'button' : undefined}
                tabIndex={onNodeSelect ? 0 : undefined}
                aria-label={onNodeSelect ? `Focus findings involving ${name}` : undefined}
                onClick={() => onNodeSelect?.(name)}
                onKeyDown={(event) => {
                  if (onNodeSelect && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    onNodeSelect(name)
                  }
                }}
                style={{ cursor: onNodeSelect ? 'pointer' : 'default' }}
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}
