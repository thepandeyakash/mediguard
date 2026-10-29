import { ShieldPlusIcon, AlertTriangleIcon } from './Icons'

export function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 shadow-sm">
            <ShieldPlusIcon className="h-6 w-6 text-white" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">MediGuard</h1>
            <p className="text-sm text-slate-600">
              Prescription review and drug-interaction research.
            </p>
          </div>
        </div>

        <p className="inline-flex items-start gap-2 self-start rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 sm:self-auto">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Research prototype — not for clinical decision-making.</span>
        </p>
      </div>
    </header>
  )
}
