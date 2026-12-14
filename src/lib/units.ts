import type { Unit } from '../db/db'

type T = (en: string, vars?: Record<string, string | number>) => string

export const UNITS: Unit[] = ['piece', 'pair', 'set', 'pack', 'kg', 'litre', 'metre']

/** kg, litre and metre can be sold in parts (1.5 kg). */
export const isMeasured = (u: Unit | undefined) => u === 'kg' || u === 'litre' || u === 'metre'

/** "2", "2.5", "0.25" */
export const fmtQty = (n: number) => {
  const r = Math.round(n * 1000) / 1000
  return Number.isInteger(r) ? String(r) : String(r)
}

export function unitName(u: Unit, t: T) {
  return ({ piece: t('Pieces'), pair: t('Pairs'), set: t('Sets'), pack: t('Packs'), kg: 'kg', litre: t('Litres'), metre: t('Metres') } as const)[u]
}

/** "3 pairs", "2.5 kg", "4 left" */
export function qtyText(n: number, u: Unit, t: T) {
  const q = fmtQty(n)
  switch (u) {
    case 'pair':
      return t(n === 1 ? '{n} pair' : '{n} pairs', { n: q })
    case 'set':
      return t(n === 1 ? '{n} set' : '{n} sets', { n: q })
    case 'pack':
      return t(n === 1 ? '{n} pack' : '{n} packs', { n: q })
    case 'kg':
      return `${q} kg`
    case 'litre':
      return t('{n} L', { n: q })
    case 'metre':
      return t('{n} m', { n: q })
    default:
      return t('{n} left', { n: q })
  }
}

/** Price label suffix: "per kg" etc. */
export function perUnit(u: Unit, t: T) {
  return u === 'kg' ? t('per kg') : u === 'litre' ? t('per litre') : u === 'metre' ? t('per metre') : ''
}

export const parseQty = (text: string) => {
  const n = Number.parseFloat(String(text).replace(',', '.').replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** "4 left", "2.5 kg left", "3 pairs left" */
export function leftText(n: number, u: Unit | undefined, t: T) {
  return !u || u === 'piece' ? t('{n} left', { n: fmtQty(n) }) : t('{x} left', { x: qtyText(n, u, t) })
}
