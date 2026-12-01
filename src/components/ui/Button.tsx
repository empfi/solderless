import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../lib/cx'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary: the one action that matters; ghost: everything else. */
  variant?: 'primary' | 'ghost'
  /** A lucide icon, sized 12–14, drawn before the label. */
  icon?: ReactNode
}

export function Button({ variant = 'ghost', icon, className, children, type = 'button', ...rest }: Props) {
  return (
    <button {...rest} type={type} className={cx('btn', variant, className)}>
      {icon}
      {children}
    </button>
  )
}
