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
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
}

const ICON_STYLES: Record<AlertVariant, string> = {
  error: 'text-rose-600',
  warning: 'text-amber-600',
  success: 'text-emerald-600',
  info: 'text-sky-600',
}

function AlertIcon({ variant }: { variant: AlertVariant }) {
  const className = `mt-0.5 h-5 w-5 shrink-0 ${ICON_STYLES[variant]}`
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
      className={`flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${VARIANT_STYLES[variant]} ${className}`}
    >
      <AlertIcon variant={variant} />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="leading-relaxed">{children}</div>
      </div>
    </div>
  )
}
