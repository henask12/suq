import {
  ArrowLeft,
  CalendarDays,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Coins,
  HandCoins,
  House,
  Image as ImageIcon,
  Minus,
  Package,
  Plus,
  Settings2,
  ShoppingBag,
  Store,
  Truck,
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
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import type { Item } from '../db/db'
import { tintFor, useApp } from '../lib/app'
import { dayKey, fromDayKey } from '../lib/dates'
import { birrInput, parseBirr } from '../lib/money'
import { fmtQty, parseQty } from '../lib/units'

/* ---------------------------------------------------------------- layout */

export function Page({
  title,
  back,
  actions,
  nav = false,
  wide = false,
  children,
  footer,
}: {
  title?: ReactNode
  back?: string | true
  actions?: ReactNode
  nav?: boolean
  /** Lists and dashboards use the full width on a computer; forms stay narrower. */
  wide?: boolean
  children: ReactNode
  footer?: ReactNode
}) {
  const navigate = useNavigate()
  const { t } = useApp()
  const width = wide ? 'max-w-6xl' : 'max-w-2xl'
  const pad = footer ? 'pb-[calc(100px+env(safe-area-inset-bottom))]' : nav ? 'pb-[calc(92px+env(safe-area-inset-bottom))] md:pb-10' : 'pb-8'
  return (
    <div className="min-h-dvh md:pl-60">
      <SideNav />
      <div className={`mx-auto flex min-h-dvh w-full flex-col ${width}`}>
        <main className={`flex flex-1 flex-col gap-3.5 px-4 pt-[calc(16px+env(safe-area-inset-top))] md:gap-4 md:px-8 md:pt-8 ${pad}`}>
          {(title || back || actions) && (
            <header className="flex min-h-11 flex-wrap items-center gap-2.5">
              {back && (
                <button
                  type="button"
                  aria-label={t('Back')}
                  onClick={() => (back === true ? navigate(-1) : navigate(back))}
                  className="flex size-11 flex-none items-center justify-center rounded-full border border-line bg-white hover:bg-ground"
                >
                  <ArrowLeft size={20} strokeWidth={2.2} aria-hidden />
                </button>
              )}
              {title && <h1 className="num min-w-0 flex-1 truncate text-[26px] leading-tight font-bold md:text-[30px]">{title}</h1>}
              {actions}
            </header>
          )}
          {children}
        </main>
      </div>
      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-ground/95 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] backdrop-blur md:left-60">
          <div className={`mx-auto w-full px-4 md:px-8 ${width}`}>{footer}</div>
        </div>
      )}
      {nav && <BottomNav />}
    </div>
  )
}

function useTabs() {
  const { t } = useApp()
  return [
    { to: '/', label: t('Home'), Icon: House, end: true },
    { to: '/sell', label: t('Sell'), Icon: ShoppingBag },
    { to: '/items', label: t('Items'), Icon: Package },
    { to: '/expenses', label: t('Expenses'), Icon: Wallet },
    { to: '/reports', label: t('Reports'), Icon: ChartColumn },
  ]
}

export function BottomNav() {
  const { t } = useApp()
  const tabs = useTabs()
  return (
    <nav
      aria-label={t('Main')}
      className="fixed inset-x-0 bottom-0 z-30 mx-auto grid w-full max-w-[560px] grid-cols-5 border-t border-line bg-white px-1 pt-1.5 pb-[calc(10px+env(safe-area-inset-bottom))] md:hidden"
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

/** The menu down the left side on a computer or tablet. */
function SideNav() {
  const { t, settings } = useApp()
  const tabs = useTabs()
  const more = [
    { to: '/preorders', label: t('Preorders'), Icon: ClipboardList },
    { to: '/orders', label: t('Stock orders'), Icon: Truck },
    { to: '/credit', label: t('Owed to you'), Icon: HandCoins },
    { to: '/cashup', label: t('Cash-up'), Icon: Coins },
    { to: '/settings', label: t('Settings'), Icon: Settings2 },
  ]
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold ${isActive ? 'bg-brand-tint text-brand-dark' : 'text-ink hover:bg-ground'}`
  return (
    <nav aria-label={t('Main')} className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-1 overflow-y-auto border-r border-line bg-white px-3 py-5 md:flex">
      <div className="mb-4 flex items-center gap-2.5 px-2">
        <span className="flex size-10 items-center justify-center rounded-xl bg-brand text-white">
          <Store size={22} aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="num block text-xl leading-none font-extrabold">
            Suq <span className="font-sans text-base text-brand">ሱቅ</span>
          </span>
          {settings.stallName && <span className="mt-1 block truncate text-xs text-muted">{settings.stallName}</span>}
        </span>
      </div>
      {tabs.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={link}>
          <Icon size={20} aria-hidden />
          {label}
        </NavLink>
      ))}
      <div className="my-2 border-t border-rule" />
      {more.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className={link}>
          <Icon size={20} aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Chips that wrap onto a second line instead of running off the edge. */
/**
 * One line of chips that scrolls sideways. Edges fade where there is more to see, and on a
 * computer arrow buttons and the mouse wheel move it. The chosen chip is kept in view.
 * `bleed` lets a page-level row run to the screen edge on a phone. `wrap` is for short
 * lists that should all be visible at once.
 */
export function ChipRow({ children, bleed = false, wrap = false }: { children: ReactNode; bleed?: boolean; wrap?: boolean }) {
  const { t } = useApp()
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })
  const chosen = useRef<string | null>(null)

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const left = el.scrollLeft > 2
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }))
  }, [])

  // Children change often (counts, new categories), so measure after every render. It is cheap.
  useEffect(() => {
    const el = ref.current
    if (!el || wrap) return
    measure()
    const on = el.querySelector<HTMLElement>('[aria-pressed="true"]')
    const key = on?.textContent ?? null
    if (on && key !== chosen.current) {
      chosen.current = key
      const pad = 24
      if (on.offsetLeft - pad < el.scrollLeft) el.scrollLeft = on.offsetLeft - pad
      else if (on.offsetLeft + on.offsetWidth + pad > el.scrollLeft + el.clientWidth)
        el.scrollLeft = on.offsetLeft + on.offsetWidth + pad - el.clientWidth
    }
  })

  useEffect(() => {
    const el = ref.current
    if (!el || wrap) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    // A mouse wheel scrolls the row sideways while there is room to move.
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0) return
      const next = el.scrollLeft + e.deltaY
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max)) return
      e.preventDefault()
      el.scrollLeft = Math.max(0, Math.min(max, next))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      ro.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [measure, wrap])

  if (wrap) return <div className="flex flex-wrap gap-2">{children}</div>

  const fade = 28
  const mask = `linear-gradient(to right, ${edge.left ? 'transparent' : '#000'} 0, #000 ${edge.left ? fade : 0}px, #000 calc(100% - ${edge.right ? fade : 0}px), ${edge.right ? 'transparent' : '#000'} 100%)`
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: 'smooth' })
  const arrow = 'absolute top-1/2 z-[1] hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white shadow-[0_2px_8px_rgba(0,0,0,0.12)] hover:bg-ground md:flex'

  return (
    <div className={`relative ${bleed ? '-mx-4 md:mx-0' : ''}`}>
      <div
        ref={ref}
        onScroll={measure}
        className={`no-scrollbar flex gap-2 overflow-x-auto overscroll-x-contain py-0.5 ${bleed ? 'px-4 md:px-0' : ''}`}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
      >
        {children}
      </div>
      {edge.left && (
        <button type="button" aria-label={t('Scroll left')} onClick={() => go(-1)} className={`${arrow} -left-2`}>
          <ChevronLeft size={18} aria-hidden />
        </button>
      )}
      {edge.right && (
        <button type="button" aria-label={t('Scroll right')} onClick={() => go(1)} className={`${arrow} -right-2`}>
          <ChevronRight size={18} aria-hidden />
        </button>
      )}
    </div>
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
  decimal = false,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  label: string
  /** For kg, litres and metres: type any amount, buttons step by 0.5. */
  decimal?: boolean
}) {
  const { t } = useApp()
  const step = decimal ? 0.5 : 1
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 1000) / 1000))
  const [text, setText] = useState(fmtQty(value))
  useEffect(() => setText(fmtQty(value)), [value])
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={t('One less {x}', { x: label })}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
        className="flex size-10 items-center justify-center rounded-xl border border-line bg-ground hover:bg-rule disabled:opacity-40"
      >
        <Minus size={16} strokeWidth={2.6} aria-hidden />
      </button>
      {decimal ? (
        <input
          aria-label={label}
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            const v = parseQty(e.target.value)
            if (e.target.value.trim() !== '' && v >= 0) onChange(Math.min(max, v))
          }}
          onBlur={() => setText(fmtQty(value))}
          className="num h-10 w-14 rounded-lg border border-line bg-white text-center text-[16px] font-bold outline-none focus:border-ink"
        />
      ) : (
        <span className="num w-7 text-center text-[17px] font-bold">{value}</span>
      )}
      <button
        type="button"
        aria-label={t('One more {x}', { x: label })}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
        className="flex size-10 items-center justify-center rounded-xl border border-line bg-ground hover:bg-rule disabled:opacity-40"
      >
        <Plus size={16} strokeWidth={2.6} aria-hidden />
      </button>
    </div>
  )
}

/** A date box that opens the phone's or computer's calendar when tapped. */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  optional = false,
}: {
  label: string
  value?: number
  onChange: (ts: number | undefined) => void
  min?: number
  max?: number
  optional?: boolean
}) {
  const { t, date } = useApp()
  const ref = useRef<HTMLInputElement>(null)
  const open = () => {
    const el = ref.current
    if (!el) return
    try {
      el.showPicker()
    } catch {
      el.focus()
      el.click()
    }
  }
  return (
    <div className="relative">
      <button
        type="button"
        onClick={open}
        className={`flex h-[52px] w-full items-center gap-2.5 rounded-[14px] border border-line bg-white px-3 text-left hover:border-[#c9cfc9] ${optional && value ? 'pr-12' : ''}`}
      >
        <CalendarDays size={18} className="flex-none" aria-hidden />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs font-semibold text-muted">{label}</span>
          <span className="block truncate text-sm font-semibold">{value ? date(value) : t('Choose a date')}</span>
        </span>
      </button>
      {optional && value && (
        <button
          type="button"
          aria-label={t('Clear date')}
          onClick={() => onChange(undefined)}
          className="absolute top-1/2 right-2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-ground"
        >
          <X size={16} aria-hidden />
        </button>
      )}
      <input
        ref={ref}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value ? dayKey(value) : ''}
        min={min ? dayKey(min) : undefined}
        max={max ? dayKey(max) : undefined}
        onChange={(e) => e.target.value && onChange(fromDayKey(e.target.value))}
        className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0"
      />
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

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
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

export function LoadingBlock() {
  const { t } = useApp()
  return (
    <p className="py-12 text-center text-sm font-semibold text-muted" role="status" aria-live="polite">
      {t('Loading…')}
    </p>
  )
}

export function LoadingPage({ back, title }: { back?: string | true; title?: ReactNode }) {
  return (
    <Page back={back} title={title}>
      <LoadingBlock />
    </Page>
  )
}

export function BootScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ground px-6" role="status" aria-live="polite">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand text-white">
        <Store size={30} strokeWidth={2} aria-hidden />
      </span>
      <p className="num text-xl font-extrabold">Suq</p>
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
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <button type="button" aria-label={t('Close')} onClick={onClose} className="anim-fade absolute inset-0 bg-[#15201a]/55" />
      <section
        role="dialog"
        aria-modal="true"
        className="anim-sheet relative max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[calc(20px+env(safe-area-inset-bottom))] md:rounded-3xl md:px-6 md:pt-5 md:pb-6"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded bg-[#d3d8d3] md:hidden" />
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

interface ToastAction {
  label: string
  run: () => void
}

const UiCtx = createContext<{ confirm: (o: ConfirmOpts) => Promise<boolean>; toast: (msg: string, action?: ToastAction) => void } | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const { t } = useApp()
  const [ask, setAsk] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  const [msg, setMsg] = useState<{ text: string; action?: ToastAction } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), [])
  const toast = useCallback((text: string, action?: ToastAction) => {
    setMsg({ text, action })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), action ? 6000 : 2600)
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
        <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
          <button type="button" aria-label={t('Cancel')} onClick={() => close(false)} className="anim-fade absolute inset-0 bg-[#15201a]/55" />
          <div role="alertdialog" aria-modal="true" className="anim-sheet relative w-full max-w-[480px] rounded-t-3xl md:max-w-md bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:rounded-3xl">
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
        <div role="status" className="anim-fade pointer-events-none fixed inset-x-0 bottom-[calc(100px+env(safe-area-inset-bottom))] z-[70] flex justify-center px-6 md:left-60 md:bottom-[104px]">
          <p className="pointer-events-auto flex items-center gap-3 rounded-full bg-night py-2 pr-2 pl-4 text-sm font-semibold text-white shadow-lg">
            <span className="py-0.5">{msg.text}</span>
            {msg.action ? (
              <button
                type="button"
                onClick={() => {
                  msg.action!.run()
                  setMsg(null)
                }}
                className="h-8 rounded-full bg-brand px-3 text-[13px] font-bold"
              >
                {msg.action.label}
              </button>
            ) : (
              <span className="pr-2" />
            )}
          </p>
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
