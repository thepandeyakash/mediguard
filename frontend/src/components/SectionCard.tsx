import type { ReactNode } from 'react'

interface SectionCardProps {
  step: string
  title: string
  description?: string
  children: ReactNode
  action?: ReactNode
  id?: string
}

export function SectionCard({
  step,
  title,
  description,
  children,
  action,
  id,
}: SectionCardProps) {
  const headingId = id ? `${id}-heading` : undefined

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700 ring-1 ring-inset ring-teal-600/20">
            {step}
          </span>
          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
            ) : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
