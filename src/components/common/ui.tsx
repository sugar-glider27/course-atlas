/** Small shared UI primitives. Status is always conveyed by text (and an icon), never by color alone. */
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 's' | 'm'; icon?: ReactNode }

export function Button({ variant = 'secondary', size = 'm', icon, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={cx('btn', `btn-${variant}`, `btn-${size}`, !children && 'btn-icon-only', className)} {...rest}>
      {icon}
      {children && <span>{children}</span>}
    </button>
  )
}

export type Tone = 'neutral' | 'accent' | 'ok' | 'info' | 'warn' | 'danger'

export function Badge({ tone = 'neutral', icon, children, title }: { tone?: Tone; icon?: ReactNode; children: ReactNode; title?: string }) {
  return <span className={cx('badge', `tone-${tone}`)} title={title}>{icon}{children}</span>
}

const DEPT_VAR: Record<string, string> = { MATH: '--dept-math', DSC: '--dept-dsc', CSE: '--dept-cse' }
export function deptColor(department: string): string {
  return `var(${DEPT_VAR[department] ?? '--dept-other'})`
}

export function DeptMark({ department }: { department: string }) {
  return <span className="dept-mark" style={{ background: deptColor(department) }} aria-hidden="true" />
}

export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className={cx('modal', wide && 'modal-wide')} onClose={onClose} onCancel={onClose} aria-label={title}>
      <header className="modal-header">
        <h2>{title}</h2>
        <Button variant="ghost" size="s" icon={<X size={16} />} onClick={onClose} aria-label="Close" />
      </header>
      <div className="modal-body">{children}</div>
      {footer && <footer className="modal-footer">{footer}</footer>}
    </dialog>
  )
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <div className="empty-icon">{icon}</div>}
      <p className="empty-title">{title}</p>
      {children && <div className="empty-body">{children}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={cx('segment', value === o.value && 'is-active')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
