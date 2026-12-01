import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../lib/cx'

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> & {
  label: string
  icon: ReactNode
}

export function IconButton({ label, icon, className, type = 'button', ...rest }: Props) {
  return (
    <button {...rest} type={type} className={cx('icon-btn', className)} aria-label={label} title={label}>
      {icon}
    </button>
  )
}
