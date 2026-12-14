// Ethiopian calendar conversion through Julian Day Numbers.
// The Ethiopian year has 12 months of 30 days and a 13th month (Pagume)
// of 5 days, or 6 in the year before a Gregorian leap year.

const ETHIOPIAN_EPOCH = 1723856 // JDN offset for the Amete Mihret era

const mod = (a: number, b: number) => ((a % b) + b) % b

export interface YMD {
  year: number
  month: number // 1-based
  day: number
}

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  )
}

export function jdnToGregorian(jdn: number): YMD {
  const a = jdn + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d) / 4)
  const m = Math.floor((5 * e + 2) / 153)
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: 100 * b + d - 4800 + Math.floor(m / 10),
  }
}

export function jdnToEthiopian(jdn: number): YMD {
  const r = mod(jdn - ETHIOPIAN_EPOCH, 1461)
  const n = mod(r, 365) + 365 * Math.floor(r / 1460)
  const year =
    4 * Math.floor((jdn - ETHIOPIAN_EPOCH) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460)
  return { year, month: Math.floor(n / 30) + 1, day: mod(n, 30) + 1 }
}

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return ETHIOPIAN_EPOCH + 365 + 365 * (year - 1) + Math.floor(year / 4) + 30 * month + day - 31
}

/** Ethiopian date for a local JS Date. */
export function toEthiopian(date: Date): YMD {
  return jdnToEthiopian(gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate()))
}

/** Local midnight (ms) of an Ethiopian date. */
export function fromEthiopian(year: number, month: number, day: number): Date {
  const g = jdnToGregorian(ethiopianToJdn(year, month, day))
  return new Date(g.year, g.month - 1, g.day)
}

export function ethiopianMonthLength(year: number, month: number): number {
  if (month < 13) return 30
  return mod(year, 4) === 3 ? 6 : 5
}

export const ETH_MONTHS_EN = [
  'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit',
  'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume',
]

export const ETH_MONTHS_AM = [
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት',
  'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ',
]
