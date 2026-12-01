import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'

type Props = {
  open: boolean
  /** The dialog's title: a sentence, at title size - never in capitals. */
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
}

/** Rendered at the body, so no pane's overflow or stacking can trap it. */
export function Modal({ open, title, subtitle, onClose, children }: Props) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title" id={titleId}>
              {title}
            </h2>
            {subtitle && <span className="modal-sub">{subtitle}</span>}
          </div>
          <IconButton
            className="modal-close"
            label="Close"
            icon={<X size={14} strokeWidth={2} aria-hidden />}
            onClick={onClose}
          />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
