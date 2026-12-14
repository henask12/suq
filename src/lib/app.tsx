import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { db, type Category, type PaymentMethod } from '../db/db'
import { AM } from '../i18n/am'
import { fmtDate, fmtTime, weekday, type Calendar, type Lang } from './dates'

export interface Settings {
  setupDone: boolean
  lang: Lang
  cal: Calendar
  stallName: string
  lowStockDefault: number
  lastBackupAt: number
  pinHash: string
  pinSalt: string
  expiryWarnDays: number
  cashFloat: number // cash she usually starts the day with
  shopTypes: string[] // kinds of shop picked at setup, for the starter categories
}

export const DEFAULT_SETTINGS: Settings = {
  setupDone: false,
  lang: 'en',
  cal: 'eth',
  stallName: '',
  lowStockDefault: 3,
  lastBackupAt: 0,
  pinHash: '',
  pinSalt: '',
  expiryWarnDays: 30,
  cashFloat: 0,
  shopTypes: ['fashion'],
}

export function useSettings(): Settings | undefined {
  return useLiveQuery(async () => {
    const rows = await db.settings.toArray()
    const s: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    for (const r of rows) s[r.key] = r.value
    return s as unknown as Settings
  })
}

type Vars = Record<string, string | number>

export interface AppCtx {
  settings: Settings
  lang: Lang
  cal: Calendar
  /** Translate an English phrase; {name} placeholders are filled from vars. */
  t: (en: string, vars?: Vars) => string
  /** Display name of a category or payment method in the current language. */
  label: (x?: Pick<Category | PaymentMethod, 'name' | 'nameAm'>) => string
  date: (ts: number, withYear?: boolean) => string
  shortDate: (ts: number) => string
  /** "Today", "Yesterday" or "Saturday · Tahsas 3" */
  dayLabel: (ts: number) => string
  time: (ts: number) => string
}

const Ctx = createContext<AppCtx | null>(null)

export function AppProvider({ settings, children }: { settings: Settings; children: ReactNode }) {
  const { lang, cal } = settings
  const t = useCallback(
    (en: string, vars?: Vars) => {
      let s = lang === 'am' ? (AM[en] ?? en) : en
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
      return s
    },
    [lang],
  )
  const value = useMemo<AppCtx>(() => {
    const date = (ts: number, withYear = true) => fmtDate(ts, cal, lang, withYear)
    return {
      settings,
      lang,
      cal,
      t,
      label: (x) => (x ? (lang === 'am' && x.nameAm ? x.nameAm : x.name) : ''),
      date,
      shortDate: (ts) => fmtDate(ts, cal, lang, false, true),
      dayLabel: (ts) => {
        const today = new Date()
        const d = new Date(ts)
        const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
        const yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
        if (same(d, today)) return `${t('Today')} · ${date(ts, false)}`
        if (same(d, yest)) return `${t('Yesterday')} · ${date(ts, false)}`
        return `${weekday(ts, lang)} · ${date(ts, d.getFullYear() !== today.getFullYear())}`
      },
      time: fmtTime,
    }
  }, [settings, lang, cal, t])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useApp outside AppProvider')
  return c
}

/* Colours for item photos' placeholders, by category. */
const TINTS: Record<string, [string, string]> = {
  'cat-bags': ['#F3E6D8', '#7A4A1E'],
  'cat-shoes': ['#E3ECF7', '#2F5487'],
  'cat-clothes': ['#EDE5F6', '#5B3A86'],
  'cat-jewelry': ['#FFF0C7', '#7A5A00'],
  'cat-cosmetics': ['#FBE4EA', '#9A2F4F'],
}
const EXTRA: [string, string][] = [
  ['#E0F0EE', '#1F5F58'],
  ['#F6E3DC', '#8A3B22'],
  ['#E8EEDC', '#4A5C1E'],
]
export function tintFor(categoryId: string): [string, string] {
  if (TINTS[categoryId]) return TINTS[categoryId]
  let h = 0
  for (const ch of categoryId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return EXTRA[h % EXTRA.length]
}
