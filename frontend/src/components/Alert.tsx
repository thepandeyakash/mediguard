import type { ReactNode } from 'react'
import { AlertTriangleIcon, CheckCircleIcon, InfoIcon } from './Icons'

type AlertVariant = 'error' | 'warning' | 'success' | 'info'

interface AlertProps {
  variant: AlertVariant
  title?: string
  children: ReactNode
  className?: string
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: 'border-rose-200/80 bg-rose-50/70 text-rose-950',
  warning: 'border-amber-200/80 bg-amber-50/70 text-amber-950',
  success: 'border-emerald-200/80 bg-emerald-50/70 text-emerald-950',
  info: 'border-sky-200/80 bg-sky-50/70 text-sky-950',
}

const ICON_BADGE: Record<AlertVariant, string> = {
  error: 'bg-rose-100/90 text-rose-700',
  warning: 'bg-amber-100/90 text-amber-700',
  success: 'bg-emerald-100/90 text-emerald-700',
  info: 'bg-sky-100/90 text-sky-700',
}

function AlertIcon({ variant }: { variant: AlertVariant }) {
  const className = 'h-4 w-4'
  if (variant === 'success') {
    return <CheckCircleIcon className={className} />
  }
  if (variant === 'info') {
    return <InfoIcon className={className} />
  }
  return <AlertTriangleIcon className={className} />
}

export function Alert({ variant, title, children, className = '' }: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-2xl border p-3.5 text-[0.95rem] leading-relaxed shadow-[inset_0_1px_0_rgb(255_255_255/0.55)] ${VARIANT_STYLES[variant]} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${ICON_BADGE[variant]}`}
      >
        <AlertIcon variant={variant} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  )
}
