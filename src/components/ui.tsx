import {
  ArrowLeft,
  ChartColumn,
  House,
  Image as ImageIcon,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import type { Item } from '../db/db'
import { tintFor, useApp } from '../lib/app'
import { birrInput, parseBirr } from '../lib/money'

/* ---------------------------------------------------------------- layout */

export function Page({
  title,
  back,
  actions,
  nav = false,
  children,
  footer,
}: {
  title?: ReactNode
  back?: string | true
  actions?: ReactNode
  nav?: boolean
  children: ReactNode
  footer?: ReactNode
}) {
  const navigate = useNavigate()
  const { t } = useApp()
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      <main
        className="flex flex-1 flex-col gap-3.5 px-4 pt-[calc(16px+env(safe-area-inset-top))]"
        style={{ paddingBottom: nav ? 'calc(92px + env(safe-area-inset-bottom))' : footer ? 'calc(96px + env(safe-area-inset-bottom))' : '24px' }}
      >
        {(title || back || actions) && (
          <header className="flex min-h-11 items-center gap-2.5">
            {back && (
              <button
                type="button"
                aria-label={t('Back')}
                onClick={() => (back === true ? navigate(-1) : navigate(back))}
                className="flex size-11 flex-none items-center justify-center rounded-full border border-line bg-white"
              >
                <ArrowLeft size={20} strokeWidth={2.2} aria-hidden />
              </button>
            )}
            {title && <h1 className="num min-w-0 flex-1 truncate text-[26px] font-bold leading-tight">{title}</h1>}
            {actions}
          </header>
        )}
        {children}
      </main>
      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] bg-ground/95 px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] backdrop-blur">
          {footer}
        </div>
      )}
      {nav && <BottomNav />}
    </div>
  )
}

export function BottomNav() {
  const { t } = useApp()
  const tabs = [
    { to: '/', label: t('Home'), Icon: House, end: true },
    { to: '/sell', label: t('Sell'), Icon: ShoppingBag },
    { to: '/items', label: t('Items'), Icon: Package },
    { to: '/expenses', label: t('Expenses'), Icon: Wallet },
    { to: '/reports', label: t('Reports'), Icon: ChartColumn },
  ]
  return (
    <nav
      aria-label={t('Main')}
      className="fixed inset-x-0 bottom-0 z-30 mx-auto grid w-full max-w-[480px] grid-cols-5 border-t border-line bg-white px-1 pt-1.5 pb-[calc(10px+env(safe-area-inset-bottom))]"
    >
      {tabs.map(({ to, label, Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11.5px] font-semibold ${isActive ? 'text-brand' : 'text-muted'}`
          }
        >
          {({ isActive }) => (
            <>
              <span className={`flex h-[30px] w-14 items-center justify-center rounded-full ${isActive ? 'bg-brand-tint' : ''}`}>
                <Icon size={22} strokeWidth={2} aria-hidden />
              </span>
              <span className="max-w-full truncate px-0.5">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/* ---------------------------------------------------------------- pieces */

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-white ${className}`}>{children}</section>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-bold">{children}</h2>
      {action}
    </div>
  )
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-muted">
      {children}
    </label>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'secondary' | 'danger' | 'dark'; size?: 'lg' | 'md' }

export function Button({ tone = 'primary', size = 'lg', className = '', ...rest }: BtnProps) {
  const tones = {
    primary: 'bg-brand text-white disabled:bg-[#9aa39d]',
    secondary: 'border border-line bg-white text-ink disabled:text-faint',
    danger: 'border border-[#f0c4c0] bg-white text-danger',
    dark: 'bg-night text-white',
  }
  const sizes = { lg: 'h-14 rounded-2xl text-[16.5px]', md: 'h-12 rounded-[14px] text-[15px]' }
  return (
    <button
      type="button"
      {...rest}
      className={`flex items-center justify-center gap-2 px-4 font-bold ${tones[tone]} ${sizes[size]} ${className}`}
    />
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  small = false,
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  small?: boolean
}) {
  return (
    <div
      className="grid gap-1 rounded-2xl bg-seg p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`truncate rounded-xl px-1 font-bold ${small ? 'h-[38px] text-[13.5px]' : 'h-11 text-[14.5px]'} ${
              on ? 'bg-white text-ink shadow-[0_1px_2px_rgba(21,32,26,0.18)]' : 'text-[#4f5953]'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Chip({
  on,
  onClick,
  children,
  tone = 'dark',
  className = '',
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
  tone?: 'dark' | 'warn'
  className?: string
}) {
  const style = on
    ? tone === 'warn'
      ? 'bg-warn text-white'
      : 'bg-night text-white'
    : tone === 'warn'
      ? 'bg-warn-tint text-warn shadow-[inset_0_0_0_1px_#f0d7a8]'
      : 'bg-white text-ink shadow-[inset_0_0_0_1px_var(--color-line)]'
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-9 flex-none whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-semibold ${style} ${className}`}
    >
      {children}
    </button>
  )
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = Infinity,
  label,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  label: string
}) {
  const { t } = useApp()
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={t('One less {x}', { x: label })}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="flex size-10 items-center justify-center rounded-xl border border-line bg-ground disabled:opacity-40"
      >
        <Minus size={16} strokeWidth={2.6} aria-hidden />
      </button>
      <span className="num w-7 text-center text-[17px] font-bold">{value}</span>
      <button
        type="button"
        aria-label={t('One more {x}', { x: label })}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex size-10 items-center justify-center rounded-xl border border-line bg-ground disabled:opacity-40"
      >
        <Plus size={16} strokeWidth={2.6} aria-hidden />
      </button>
    </div>
  )
}

/** Birr amount input. value and onChange are in santim. */
export function MoneyInput({
  id,
  value,
  onChange,
  big = false,
  placeholder,
  invalid = false,
  ariaLabel,
}: {
  id?: string
  value: number
  onChange: (santim: number) => void
  big?: boolean
  placeholder?: string
  invalid?: boolean
  ariaLabel?: string
}) {
  const [text, setText] = useState(birrInput(value))
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(birrInput(value))
    }
  }, [value])
  return (
    <div
      className={`flex items-center gap-2 rounded-[14px] border-[1.5px] bg-white px-3.5 ${big ? 'h-16' : 'h-[52px]'} ${
        invalid ? 'border-[#a85f00] bg-warn-tint' : 'border-ink'
      }`}
    >
      <span className={`font-semibold text-muted ${big ? 'text-lg' : 'text-[15px]'}`}>Br</span>
      <input
        id={id}
        aria-label={ariaLabel}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder ?? '0'}
        onChange={(e) => {
          const clean = e.target.value.replace(/[^0-9.,]/g, '')
          setText(clean)
          const v = parseBirr(clean)
          last.current = v
          onChange(v)
        }}
        className={`num w-full min-w-0 flex-1 bg-transparent font-bold outline-none placeholder:text-[#b5bcb7] ${big ? 'text-[32px]' : 'text-[21px]'}`}
      />
    </div>
  )
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-[52px] w-full rounded-[14px] border border-line bg-white px-3.5 text-base outline-none placeholder:text-[#9aa39d] focus:border-ink ${props.className ?? ''}`}
    />
  )
}

/** Item photo, or a tinted placeholder in the category's colour. */
export function Thumb({ item, size = 48, rounded = 12 }: { item?: Pick<Item, 'photo' | 'categoryId'>; size?: number | '100%'; rounded?: number }) {
  const url = useObjectUrl(item?.photo)
  const [bg, ink] = tintFor(item?.categoryId ?? '')
  const style = { width: size, height: size === '100%' ? '100%' : size, borderRadius: rounded }
  if (url) return <img src={url} alt="" style={style} className="flex-none object-cover" />
  return (
    <span style={{ ...style, background: bg, color: ink }} className="flex flex-none items-center justify-center">
      <ImageIcon size={typeof size === 'number' ? Math.max(16, Math.round(size * 0.42)) : 26} strokeWidth={1.8} aria-hidden />
    </span>
  )
}

export function useObjectUrl(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob])
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url])
  return url
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#c9cfc9] px-5 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </div>
  )
}

/* ---------------------------------------------------------------- sheet */

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const { t } = useApp()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label={t('Close')} onClick={onClose} className="anim-fade absolute inset-0 bg-[#15201a]/55" />
      <section
        role="dialog"
        aria-modal="true"
        className="anim-sheet relative max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[calc(20px+env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded bg-[#d3d8d3]" />
        <div className="mb-4 flex items-start gap-3">
          <h2 className="min-w-0 flex-1 text-[19px] font-bold leading-snug">{title}</h2>
          <button type="button" aria-label={t('Close')} onClick={onClose} className="flex size-11 flex-none items-center justify-center rounded-full bg-ground">
            <X size={18} strokeWidth={2.4} aria-hidden />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- confirm + toast */

interface ConfirmOpts {
  title: string
  body?: string
  yes: string
  danger?: boolean
}

const UiCtx = createContext<{ confirm: (o: ConfirmOpts) => Promise<boolean>; toast: (msg: string) => void } | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const { t } = useApp()
  const [ask, setAsk] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), [])
  const toast = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])
  const close = (v: boolean) => {
    ask?.resolve(v)
    setAsk(null)
  }
  const value = useMemo(() => ({ confirm, toast }), [confirm, toast])

  return (
    <UiCtx.Provider value={value}>
      {children}
      {ask && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
          <button type="button" aria-label={t('Cancel')} onClick={() => close(false)} className="anim-fade absolute inset-0 bg-[#15201a]/55" />
          <div role="alertdialog" aria-modal="true" className="anim-sheet relative w-full max-w-[480px] rounded-t-3xl bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:rounded-3xl">
            <h2 className="text-lg font-bold">{ask.title}</h2>
            {ask.body && <p className="mt-2 text-[15px] leading-relaxed text-muted">{ask.body}</p>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button tone="secondary" size="md" onClick={() => close(false)}>
                {t('Cancel')}
              </Button>
              <Button tone={ask.danger ? 'dark' : 'primary'} size="md" onClick={() => close(true)} className={ask.danger ? '!bg-danger' : ''}>
                {ask.yes}
              </Button>
            </div>
          </div>
        </div>
      )}
      {msg && (
        <div role="status" className="anim-fade pointer-events-none fixed inset-x-0 bottom-[calc(100px+env(safe-area-inset-bottom))] z-[70] flex justify-center px-6">
          <p className="rounded-full bg-night px-4 py-2.5 text-sm font-semibold text-white shadow-lg">{msg}</p>
        </div>
      )}
    </UiCtx.Provider>
  )
}

export function useUi() {
  const c = useContext(UiCtx)
  if (!c) throw new Error('useUi outside UiProvider')
  return c
}
