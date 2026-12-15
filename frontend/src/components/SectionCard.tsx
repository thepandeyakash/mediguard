import type { ReactNode } from 'react'

interface SectionCardProps {
  step: string
  eyebrow?: string
  title: string
  description?: string
  children: ReactNode
  action?: ReactNode
  id?: string
}

export function SectionCard({
  step,
  eyebrow,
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
      className="group/card relative scroll-mt-24 rounded-3xl border border-slate-900/5 bg-white p-5 shadow-soft transition-shadow duration-300 hover:shadow-lift sm:p-7"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-50 via-white to-white text-base font-semibold text-teal-800 ring-1 ring-inset ring-teal-700/15 shadow-[inset_0_1px_0_rgb(255_255_255/0.9)]"
          >
            {step}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700/80">
              {eyebrow ?? `Step ${step}`}
            </p>
            <h2
              id={headingId}
              className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1.5 max-w-2xl text-[0.95rem] leading-relaxed text-slate-500">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
