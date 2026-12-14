// All money is stored as whole santim (100 santim = 1 birr) and shown in whole birr.

export const toSantim = (birr: number) => Math.round(birr * 100)

export const toBirr = (santim: number) => santim / 100

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** "1,250" */
export const fmtNum = (santim: number) => nf.format(Math.round(santim / 100))

/** "Br 1,250" */
export const fmtBr = (santim: number) => `Br ${fmtNum(santim)}`

/** Signed, for changes: "+ Br 20" / "− Br 20" */
export const fmtSigned = (santim: number) => (santim < 0 ? `− ${fmtBr(-santim)}` : fmtBr(santim))

/** Parse what she typed ("1,250", "1250 br") into santim. Empty → 0. */
export function parseBirr(text: string): number {
  const clean = String(text).replace(/[^0-9.]/g, '')
  if (!clean) return 0
  const n = Number.parseFloat(clean)
  return Number.isFinite(n) ? toSantim(n) : 0
}

/** Text for an input box from santim ("" for zero). */
export const birrInput = (santim: number) => (santim ? String(Math.round(santim / 100)) : '')

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  // Fallback for plain-http testing on a phone over the local network.
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}
