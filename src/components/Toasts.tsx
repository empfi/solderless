import { useCallback, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, Info, X } from 'lucide-react'
import { IconButton } from './ui/IconButton'

export type ToastKind = 'success' | 'error' | 'info'
export type Toast = { id: number; kind: ToastKind; text: string }

const ICONS = { success: Check, error: AlertTriangle, info: Info }

/**
 * Short confirmations and complaints, stacked under the top bar. A success
 * goes away on its own; a failure stays longer, because it is the one worth
 * reading twice.
 */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (kind: ToastKind, text: string) => {
      const id = next.current
      next.current += 1
      // The same message twice is one message; never more than four at once.
      setToasts((list) => [...list.filter((toast) => toast.text !== text), { id, kind, text }].slice(-4))
      window.setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 4200)
    },
    [dismiss],
  )

  return { toasts, notify, dismiss }
}

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null

  return createPortal(
    <div className="toasts" role="region" aria-label="Notifications">
      {toasts.map((toast) => {
        const Icon = ICONS[toast.kind]
        return (
          <div
            key={toast.id}
            className={`toast ${toast.kind}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            <span className="toast-badge">
              <Icon size={13} strokeWidth={2} aria-hidden />
            </span>
            <span className="toast-body">
              <span className="toast-source">Solderless</span>
              <span className="toast-text">{toast.text}</span>
            </span>
            <IconButton
              className="toast-close"
              label="Dismiss"
              icon={<X size={11} strokeWidth={2} aria-hidden />}
              onClick={() => onDismiss(toast.id)}
            />
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
