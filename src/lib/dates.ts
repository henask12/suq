import { ETH_MONTHS_AM, ETH_MONTHS_EN, ethiopianMonthLength, fromEthiopian, toEthiopian } from './ethiopian'

export type Calendar = 'eth' | 'greg'
export type Lang = 'en' | 'am'

const DAY = 86_400_000

export const startOfDay = (ts: number) => {
  const d = new Date(ts)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export const addDays = (ts: number, n: number) => {
  const d = new Date(ts)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime()
}

export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY)

/** "2026-12-14" for a local day, used to group and for <input type="date">. */
export const dayKey = (ts: number) => {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const fromDayKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).getTime()
}

const GREG_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const GREG_MONTHS_EN_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const GREG_MONTHS_AM = [
  'ጃንዩወሪ', 'ፌብሩወሪ', 'ማርች', 'ኤፕሪል', 'ሜይ', 'ጁን',
  'ጁላይ', 'ኦገስት', 'ሴፕቴምበር', 'ኦክቶበር', 'ኖቬምበር', 'ዲሴምበር',
]
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const WEEKDAYS_AM = ['እሑድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ']

export const weekday = (ts: number, lang: Lang, short = false) => {
  const w = (lang === 'am' ? WEEKDAYS_AM : WEEKDAYS_EN)[new Date(ts).getDay()]
  return short && lang === 'en' ? w.slice(0, 3) : w
}

export function monthName(ts: number, cal: Calendar, lang: Lang, long = true): string {
  const d = new Date(ts)
  if (cal === 'eth') {
    const e = toEthiopian(d)
    const name = (lang === 'am' ? ETH_MONTHS_AM : ETH_MONTHS_EN)[e.month - 1]
    return long || lang === 'am' ? name : name.slice(0, 3)
  }
  if (lang === 'am') return GREG_MONTHS_AM[d.getMonth()]
  return (long ? GREG_MONTHS_EN_LONG : GREG_MONTHS_EN)[d.getMonth()]
}

/** "Tahsas 5, 2019" / "14 Dec 2026"; withYear=false drops the year. */
export function fmtDate(ts: number, cal: Calendar, lang: Lang, withYear = true, short = false): string {
  const d = new Date(ts)
  if (cal === 'eth') {
    const e = toEthiopian(d)
    const m = monthName(ts, cal, lang, !short)
    return withYear ? `${m} ${e.day}, ${e.year}` : `${m} ${e.day}`
  }
  const m = monthName(ts, cal, lang, !short)
  return withYear ? `${d.getDate()} ${m} ${d.getFullYear()}` : `${d.getDate()} ${m}`
}

export const fmtTime = (ts: number) => {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Calendar month that contains ts: [start, end) in ms. */
export function monthRange(ts: number, cal: Calendar): [number, number] {
  const d = new Date(ts)
  if (cal === 'eth') {
    const e = toEthiopian(d)
    const start = fromEthiopian(e.year, e.month, 1).getTime()
    return [start, addDays(start, ethiopianMonthLength(e.year, e.month))]
  }
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  return [start, new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()]
}

export type PeriodKind = 'today' | 'week' | 'month' | 'lastMonth' | 'custom'

export interface Period {
  start: number
  end: number // exclusive
  prevStart: number
  prevEnd: number
}

/** Ranges for reports. Week = the last 7 days including today. */
export function periodRange(kind: PeriodKind, cal: Calendar, now = Date.now(), custom?: [number, number]): Period {
  const today = startOfDay(now)
  if (kind === 'today') {
    return { start: today, end: addDays(today, 1), prevStart: addDays(today, -1), prevEnd: today }
  }
  if (kind === 'week') {
    const start = addDays(today, -6)
    return { start, end: addDays(today, 1), prevStart: addDays(start, -7), prevEnd: start }
  }
  if (kind === 'month' || kind === 'lastMonth') {
    let [start, end] = monthRange(today, cal)
    if (kind === 'lastMonth') [start, end] = monthRange(addDays(start, -1), cal)
    const days = daysBetween(start, Math.min(end, addDays(today, 1)))
    const [ps] = monthRange(addDays(start, -1), cal)
    // Compare with the same number of days at the start of the month before.
    return { start, end, prevStart: ps, prevEnd: Math.min(start, addDays(ps, Math.max(days, 1))) }
  }
  const [a, b] = custom ?? [today, today]
  const start = startOfDay(Math.min(a, b))
  const end = addDays(startOfDay(Math.max(a, b)), 1)
  const len = daysBetween(start, end)
  return { start, end, prevStart: addDays(start, -len), prevEnd: start }
}

/** The year in her calendar. */
export const calYear = (ts: number, cal: Calendar) => (cal === 'eth' ? toEthiopian(new Date(ts)).year : new Date(ts).getFullYear())

/** "Tahsas", or "Tahsas 2018" when it is not this year. */
export function monthLabel(ts: number, cal: Calendar, lang: Lang, now = Date.now()) {
  const name = monthName(ts, cal, lang)
  return calYear(ts, cal) === calYear(now, cal) ? name : `${name} ${calYear(ts, cal)}`
}

/** The month `offset` months before (negative) the one containing ts. */
export function monthAt(ts: number, offset: number, cal: Calendar): [number, number] {
  let r = monthRange(ts, cal)
  for (let i = 0; i > offset; i--) r = monthRange(addDays(r[0], -1), cal)
  for (let i = 0; i < offset; i++) r = monthRange(r[1], cal)
  return r
}
