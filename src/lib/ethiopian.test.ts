import { describe, expect, it } from 'vitest'
import { ethiopianMonthLength, fromEthiopian, toEthiopian } from './ethiopian'

describe('Ethiopian calendar', () => {
  it('converts known dates', () => {
    expect(toEthiopian(new Date(2026, 11, 14))).toEqual({ year: 2019, month: 4, day: 5 }) // Tahsas 5, 2019
    expect(toEthiopian(new Date(2026, 8, 11))).toEqual({ year: 2019, month: 1, day: 1 }) // New Year
    expect(toEthiopian(new Date(2023, 8, 12))).toEqual({ year: 2016, month: 1, day: 1 }) // New Year before a leap year
    expect(toEthiopian(new Date(2027, 0, 7))).toEqual({ year: 2019, month: 4, day: 29 }) // Genna
    expect(toEthiopian(new Date(2026, 8, 10))).toEqual({ year: 2018, month: 13, day: 5 }) // Pagume 5
    expect(toEthiopian(new Date(2023, 8, 11))).toEqual({ year: 2015, month: 13, day: 6 }) // Pagume 6
  })

  it('round-trips every day across several years', () => {
    const start = new Date(2020, 0, 1)
    for (let i = 0; i < 365 * 8; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      const e = toEthiopian(d)
      expect(fromEthiopian(e.year, e.month, e.day).getTime()).toBe(d.getTime())
      expect(e.day).toBeLessThanOrEqual(ethiopianMonthLength(e.year, e.month))
    }
  })
})
