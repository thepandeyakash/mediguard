import { AlertTriangleIcon, ShieldPlusIcon } from './Icons'

export function Header() {
  return (
    <header className="glass sticky top-0 z-40 border-b border-slate-900/5">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 via-teal-700 to-teal-900 shadow-md shadow-teal-900/20 ring-1 ring-inset ring-white/25">
            <span
              aria-hidden="true"
              className="absolute -inset-1 -z-10 rounded-2xl bg-teal-400/20 blur-md"
            />
            <ShieldPlusIcon className="relative h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[1.35rem] font-semibold leading-tight tracking-tight text-slate-900">
              MediGuard
            </h1>
            <p className="text-[0.9rem] leading-snug text-slate-500">
              Prescription review and drug-interaction research.
            </p>
          </div>
        </div>

        <p className="inline-flex items-start gap-2 self-start rounded-full border border-amber-300/60 bg-amber-50/80 px-3.5 py-1.5 text-sm font-medium leading-relaxed text-amber-950 md:self-auto">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>Research prototype — not for clinical decision-making.</span>
        </p>
      </div>
    </header>
  )
}
