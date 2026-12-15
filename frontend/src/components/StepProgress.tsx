import type { CSSProperties } from 'react'
import { CheckCircleIcon } from './Icons'

interface StepProgressProps {
  hasFile: boolean
  hasOcrText: boolean
  isConfirmed: boolean
  hasReport: boolean
}

interface StepItem {
  id: string
  label: string
  done: boolean
}

/**
 * Visual progress indicator for the four existing workflow steps.
 * It only reflects state the dashboard already tracks and links to
 * sections that already exist on the page.
 */
export function StepProgress({
  hasFile,
  hasOcrText,
  isConfirmed,
  hasReport,
}: StepProgressProps) {
  const steps: StepItem[] = [
    { id: 'prescription-input', label: 'Add prescription', done: hasFile },
    { id: 'ocr-review', label: 'Review text', done: hasOcrText },
    { id: 'candidates', label: 'Confirm medicines', done: isConfirmed },
    { id: 'report', label: 'Read report', done: hasReport },
  ]

  const doneCount = steps.filter((step) => step.done).length
  const furthestDoneIndex = steps.reduce(
    (last, step, index) => (step.done ? index : last),
    -1,
  )
  const activeIndex = Math.min(doneCount, steps.length - 1)
  const railProgress =
    furthestDoneIndex > 0 ? (furthestDoneIndex / (steps.length - 1)) * 100 : 0
  const clampedProgress = Math.min(100, Math.max(0, railProgress))

  return (
    <nav
      aria-label="Review steps"
      className="rounded-3xl border border-slate-900/5 bg-white/85 p-4 shadow-soft ring-1 ring-white/60 backdrop-blur sm:p-5"
    >
      <ol className="relative grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        {/* Rail behind the dots (desktop only). */}
        <span
          aria-hidden="true"
          className="step-rail pointer-events-none absolute left-[12.5%] right-[12.5%] top-[18px] hidden h-1 rounded-full sm:block"
          style={{ '--rail-progress': `${clampedProgress}%` } as CSSProperties}
        />

        {steps.map((step, index) => {
          const isActive = !step.done && index === activeIndex
          return (
            <li key={step.id} className="relative flex sm:block">
              <a
                href={`#${step.id}`}
                className="group flex items-center gap-3 rounded-xl px-1 py-0.5 sm:flex-col sm:gap-2 sm:text-center"
                aria-current={isActive ? 'step' : undefined}
              >
                <span
                  className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-all duration-300 ${
                    step.done
                      ? 'bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm shadow-teal-900/25 ring-4 ring-white'
                      : isActive
                        ? 'bg-white text-teal-800 ring-4 ring-teal-600/20 shadow-sm'
                        : 'bg-slate-100 text-slate-500 ring-4 ring-white'
                  }`}
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full ring-2 ring-teal-600/30 animate-pulse"
                    />
                  ) : null}
                  {step.done ? <CheckCircleIcon className="h-5 w-5" /> : index + 1}
                </span>
                <span
                  className={`text-sm leading-tight sm:max-w-[9rem] ${
                    step.done
                      ? 'font-semibold text-teal-900'
                      : isActive
                        ? 'font-semibold text-slate-900'
                        : 'font-medium text-slate-500'
                  } group-hover:text-teal-900 group-hover:underline`}
                >
                  {step.label}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      <p className="mt-4 border-t border-slate-900/5 pt-3 text-sm text-slate-500">
        {doneCount === 0
          ? 'Start with step 1 below. Nothing is saved or checked until you say so.'
          : `${doneCount} of ${steps.length} steps done. Each step links to its section.`}
      </p>
    </nav>
  )
}
