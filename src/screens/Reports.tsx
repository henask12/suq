import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { Card, Chip, DateField, LoadingBlock, Page, Segmented } from '../components/ui'
import { useApp } from '../lib/app'
import { useCategories, useReportData } from '../lib/data'
import {
  addDays,
  dayKey,
  daysBetween,
  fromDayKey,
  monthAt,
  monthLabel,
  monthName,
  periodRange,
  startOfDay,
  weekday,
  type Calendar,
  type Period,
} from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { summarize, type Summary } from '../lib/reports'
import { fmtQty } from '../lib/units'

type Kind = 'day' | 'week' | 'month' | 'custom'

/** The period to show: `offset` steps back from today (0 = the current one). */
function rangeFor(kind: Kind, offset: number, cal: Calendar, custom: [number, number], now = Date.now()): Period {
  const today = startOfDay(now)
  if (kind === 'day') {
    const start = addDays(today, offset)
    return { start, end: addDays(start, 1), prevStart: addDays(start, -1), prevEnd: start }
  }
  if (kind === 'week') {
    const start = addDays(today, -6 + 7 * offset)
    return { start, end: addDays(start, 7), prevStart: addDays(start, -7), prevEnd: start }
  }
  if (kind === 'month') {
    if (offset === 0) return periodRange('month', cal, now)
    const [start, end] = monthAt(now, offset, cal)
    const [prevStart, prevEnd] = monthAt(now, offset - 1, cal)
    return { start, end, prevStart, prevEnd }
  }
  return periodRange('custom', cal, now, custom)
}

export default function Reports() {
  const { t, cal, lang, label, date, shortDate } = useApp()
  const cats = useCategories('item')
  const [kind, setKind] = useState<Kind>('month')
  const [offset, setOffset] = useState(0)
  const [from, setFrom] = useState(dayKey(addDays(Date.now(), -13)))
  const [to, setTo] = useState(dayKey(Date.now()))
  const dayPicker = useRef<HTMLInputElement>(null)
  const now = Date.now()
  const today = startOfDay(now)
  const p = rangeFor(kind, offset, cal, [fromDayKey(from), fromDayKey(to)], now)
  const data = useReportData(p.start, p.end)
  const prevData = useReportData(p.prevStart, p.prevEnd)
  // Six months ending with the month on screen (or this month).
  const lastMonth = kind === 'month' ? offset : 0
  const [sixStart] = monthAt(now, lastMonth - 5, cal)
  const [, sixEnd] = monthAt(now, lastMonth, cal)
  const six = useReportData(sixStart, sixEnd)

  const pick = (k: Kind) => {
    setKind(k)
    setOffset(0)
  }

  if (!data || !prevData)
    return (
      <Page nav wide title={t('Reports')}>
        <LoadingBlock />
      </Page>
    )
  const s = summarize(data, p.start, p.end)
  const prev = summarize(prevData, p.prevStart, p.prevEnd)
  const lastDay = addDays(Math.min(p.end, addDays(today, 1)), -1)
  const rangeText = kind === 'day' ? date(p.start) : `${date(p.start, false)} – ${date(lastDay)}`
  const navLabel =
    kind === 'day'
      ? offset === 0
        ? t('Today')
        : offset === -1
          ? t('Yesterday')
          : `${weekday(p.start, lang, true)}, ${date(p.start, false)}`
      : kind === 'week'
        ? offset === 0
          ? t('Last 7 days')
          : `${date(p.start, false)} – ${date(lastDay, false)}`
        : monthLabel(p.start, cal, lang, now)
  const compareText = kind === 'month' && offset === 0 ? t('compared with the same days last month') : t('compared with the period before')

  const months = six
    ? Array.from({ length: 6 }, (_, i) => {
        const [a, b] = monthAt(now, lastMonth - 5 + i, cal)
        const m = summarize(six, a, b)
        return { start: a, sales: m.salesTotal, net: m.net, current: a === p.start && kind === 'month' }
      }).filter((m, i, all) => m.sales !== 0 || m.net !== 0 || all.slice(0, i).some((x) => x.sales !== 0))
    : []

  return (
    <Page nav wide title={t('Reports')}>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
        <div className="md:w-[380px]">
          <Segmented
            value={kind}
            onChange={pick}
            options={[
              { value: 'day', label: t('Day') },
              { value: 'week', label: t('Week') },
              { value: 'month', label: t('Month') },
              { value: 'custom', label: t('Custom') },
            ]}
          />
        </div>
        {kind !== 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex h-11 items-center rounded-full border border-line bg-white">
              <button
                type="button"
                aria-label={t('Earlier')}
                onClick={() => setOffset(offset - 1)}
                className="flex size-11 items-center justify-center rounded-full hover:bg-ground"
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (kind !== 'day') return
                  try {
                    dayPicker.current?.showPicker()
                  } catch {
                    dayPicker.current?.focus()
                  }
                }}
                className={`num min-w-[150px] px-1 text-center text-[14.5px] font-semibold ${kind === 'day' ? 'underline decoration-dotted underline-offset-4' : 'cursor-default'}`}
              >
                {navLabel}
              </button>
              <button
                type="button"
                aria-label={t('Later')}
                disabled={offset >= 0}
                onClick={() => setOffset(Math.min(0, offset + 1))}
                className="flex size-11 items-center justify-center rounded-full hover:bg-ground disabled:opacity-30"
              >
                <ChevronRight size={20} aria-hidden />
              </button>
              <input
                ref={dayPicker}
                type="date"
                tabIndex={-1}
                aria-hidden
                value={dayKey(p.start)}
                max={dayKey(now)}
                onChange={(e) => e.target.value && setOffset(Math.min(0, daysBetween(today, fromDayKey(e.target.value))))}
                className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
              />
            </div>
            {offset !== 0 && (
              <Chip on={false} onClick={() => setOffset(0)}>
                {kind === 'month' ? t('This month') : kind === 'week' ? t('This week') : t('Today')}
              </Chip>
            )}
          </div>
        )}
      </div>
      {kind === 'custom' && (
        <div className="grid grid-cols-2 gap-2 md:max-w-[520px]">
          <DateField label={t('From')} value={fromDayKey(from)} max={now} onChange={(v) => v && setFrom(dayKey(v))} />
          <DateField label={t('To')} value={fromDayKey(to)} max={now} onChange={(v) => v && setTo(dayKey(v))} />
        </div>
      )}
      <p className="-mt-1 px-0.5 text-[13px] text-muted">
        {rangeText} · {compareText}
      </p>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 lg:items-start lg:gap-5">
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-2">
            <Kpi
              k={t('Sales')}
              v={s.salesTotal}
              sub={withCount(change(s.salesTotal, prev.salesTotal, t), t('{n} sales', { n: s.salesCount }))}
            />
            <Kpi k={t('Gross profit')} v={s.gross} sub={t('after cost of goods')} />
            <Kpi k={t('Expenses')} v={s.expenses} sub={change(s.expenses, prev.expenses, t).text} />
            <div className="rounded-[14px] bg-night p-3 text-white">
              <p className="text-[12.5px] text-night-muted">{t('Net profit')}</p>
              <p className={`num mt-0.5 text-[22px] font-bold ${s.net < 0 ? 'text-[#ffb4a9]' : 'text-brand-bright'}`}>{fmtBr(s.net)}</p>
              <p className="mt-0.5 text-xs text-night-muted">
                {s.losses > 0 ? t('after {x} damaged or lost', { x: fmtBr(s.losses) }) : change(s.net, prev.net, t).text}
              </p>
            </div>
          </div>
          {s.discounts > 0 && (
            <p className="-mt-1 px-0.5 text-[13px] text-muted">
              {t('Bargaining discounts:')} <b className="num text-ink">{fmtBr(s.discounts)}</b>
            </p>
          )}

          {s.daily.length > 1 && <DailyChart s={s} lang={lang} shortDate={shortDate} t={t} />}

          {months.length > 1 && (
            <MonthByMonth
              months={months}
              name={(ts) => monthName(ts, cal, lang, false)}
              t={t}
              onPick={(start) => {
                setKind('month')
                for (let o = 0; o > -60; o--) if (monthAt(now, o, cal)[0] === start) return setOffset(o)
              }}
            />
          )}
        </div>

        <div className="flex flex-col gap-3.5">
          {s.byCategory.length > 0 && (
            <Card className="p-3.5">
              <h2 className="mb-2.5 text-[15px] font-bold">{t('Sales by category')}</h2>
              {s.byCategory.map((c) => (
                <div key={c.categoryId} className="grid h-[30px] grid-cols-[88px_1fr_70px] items-center gap-2.5">
                  <span className="truncate text-[13.5px] font-medium">
                    {label(cats?.find((x) => x.id === c.categoryId)) || t('Other')}
                  </span>
                  <div className="h-3 overflow-hidden rounded-full bg-rule">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${Math.max(2, (c.total / s.byCategory[0].total) * 100)}%` }}
                    />
                  </div>
                  <span className="num text-right text-sm font-bold">{fmtNum(c.total)}</span>
                </div>
              ))}
            </Card>
          )}

          {s.salesTotal > 0 && <PaySplit s={s} t={t} />}

          {s.best.length > 0 && (
            <Card className="px-3.5 pt-3.5 pb-1.5">
              <h2 className="mb-1 text-[15px] font-bold">{t('Best sellers by profit')}</h2>
              {s.best.slice(0, 5).map((b, i) => (
                <div
                  key={b.itemId}
                  className={`flex items-center gap-3 py-2 ${i < Math.min(5, s.best.length) - 1 ? 'border-b border-rule' : ''}`}
                >
                  <span className="num flex size-6 flex-none items-center justify-center rounded-full bg-rule text-[13px] font-bold">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{b.name}</span>
                    <span className="block text-[12.5px] text-muted">{t('{n} sold', { n: fmtQty(b.qty) })}</span>
                  </span>
                  <span className="num text-[15px] font-bold text-brand">{fmtBr(b.profit)}</span>
                </div>
              ))}
              {s.bestSizes.length > 0 && (
                <p className="mt-1.5 mb-1.5 text-[13px] text-muted">
                  {t('Best sizes:')}{' '}
                  {s.bestSizes
                    .slice(0, 3)
                    .map((x) => `${t(x.group)} ${x.size}`)
                    .join(', ')}
                </p>
              )}
            </Card>
          )}

          <Card className="p-3.5">
            <h2 className="mb-2 text-[15px] font-bold">{t('Money in and out')}</h2>
            <Line k={t('Sales')} v={fmtBr(s.salesTotal)} />
            {s.creditGiven - s.creditPaid !== 0 && (
              <Line
                k={s.creditGiven - s.creditPaid > 0 ? t('Credit not paid yet') : t('Old credit paid back')}
                v={(s.creditGiven - s.creditPaid > 0 ? '− ' : '+ ') + fmtBr(Math.abs(s.creditGiven - s.creditPaid))}
                warn={s.creditGiven - s.creditPaid > 0}
              />
            )}
            <Line k={t('Restock spending')} v={`− ${fmtBr(s.restockSpend)}`} />
            <Line k={t('Expenses')} v={`− ${fmtBr(s.expenses)}`} rule />
            <div className="flex justify-between pt-2 text-[15px] font-bold">
              <span>{s.cashGained >= 0 ? t('Cash gained') : t('Cash spent')}</span>
              <span className="num text-[17px]">{fmtBr(Math.abs(s.cashGained))}</span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              {s.stockChange > 0
                ? t('The shelf went down by {x} at buying price.', { x: fmtBr(s.stockChange) })
                : s.stockChange < 0
                  ? t('The shelf grew by {x} at buying price, so cash went into stock.', { x: fmtBr(-s.stockChange) })
                  : ''}{' '}
              {s.stockChange > 0 && s.salesTotal > 0 && s.stockChange > s.restockSpend ? t('It may be time to restock.') : ''}
            </p>
          </Card>
        </div>
      </div>
    </Page>
  )
}

function withCount(c: { text: string; good: boolean }, count: string) {
  return { text: c.text ? `${count} · ${c.text}` : count, good: c.good }
}

function change(now: number, before: number, t: (s: string, v?: Record<string, string | number>) => string) {
  // Too little to compare against (e.g. the first days of using the app): say nothing.
  if (!before || Math.abs(before) < Math.abs(now) * 0.2) return { text: '', good: true }
  const pct = Math.round(((now - before) / Math.abs(before)) * 100)
  if (pct === 0) return { text: t('same as before'), good: true }
  return { text: pct > 0 ? t('+{n}% on before', { n: pct }) : t('−{n}% on before', { n: -pct }), good: pct > 0 }
}

function Kpi({ k, v, sub }: { k: string; v: number; sub: string | { text: string; good: boolean } }) {
  const text = typeof sub === 'string' ? sub : sub.text
  const good = typeof sub === 'string' ? null : sub.good
  return (
    <div className="rounded-[14px] border border-line bg-white p-3">
      <p className="text-[12.5px] text-muted">{k}</p>
      <p className="num mt-0.5 text-[22px] font-bold">{fmtBr(v)}</p>
      <p className={`mt-0.5 text-xs ${good === null ? 'text-muted' : good ? 'font-semibold text-brand' : 'font-semibold text-danger'}`}>
        {text || ' '}
      </p>
    </div>
  )
}

function Line({ k, v, warn = false, rule = false }: { k: string; v: string; warn?: boolean; rule?: boolean }) {
  return (
    <div className={`flex justify-between py-1 text-sm ${rule ? 'border-b border-rule pb-2' : ''}`}>
      <span>{k}</span>
      <b className={`num ${warn ? 'text-warn' : ''}`}>{v}</b>
    </div>
  )
}

function DailyChart({
  s,
  lang,
  shortDate,
  t,
}: {
  s: Summary
  lang: 'en' | 'am'
  shortDate: (ts: number) => string
  t: (x: string) => string
}) {
  const max = Math.max(...s.daily.map((d) => d.total), 1)
  const best = s.daily.reduce((a, b) => (b.total > a.total ? b : a), s.daily[0])
  const today = dayKey(Date.now())
  const few = s.daily.length <= 7
  const step = few ? 1 : Math.ceil(s.daily.length / 6)
  return (
    <Card className="p-3.5">
      <h2 className="text-[15px] font-bold">{t('Daily sales')}</h2>
      <div
        role="img"
        aria-label={`${t('Daily sales')}. ${t('Best day')}: ${shortDate(best.ts)}, ${fmtBr(best.total)}`}
        className="mt-3 grid h-[150px] items-end gap-[3px] border-b border-[#c9cfc9]"
        style={{ gridTemplateColumns: `repeat(${s.daily.length}, minmax(0, 1fr))` }}
      >
        {s.daily.map((d) => (
          <div key={d.day} className="flex h-full flex-col items-center justify-end gap-1">
            {few && d.total > 0 && (
              <span className={`num text-[10.5px] font-semibold ${d === best ? 'text-ink' : 'text-muted'}`}>
                {(d.total / 100000).toFixed(1)}k
              </span>
            )}
            <div
              className="w-full max-w-7 rounded-t-md"
              style={{
                height: `${Math.round((Math.max(0, d.total) / max) * 120)}px`,
                background: d.day === today ? '#9ED3B7' : d === best ? '#0A5C39' : '#0E7A4C',
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid text-center" style={{ gridTemplateColumns: `repeat(${s.daily.length}, minmax(0, 1fr))` }}>
        {s.daily.map((d, i) => (
          <span key={d.day} className="overflow-visible text-[11px] leading-tight whitespace-nowrap text-muted">
            {i % step === 0 || i === s.daily.length - 1 ? (
              <>
                {few && <b className="block font-semibold text-ink">{d.day === today ? t('Today') : weekdayShort(d.ts, lang)}</b>}
                {few ? shortDate(d.ts).replace(/^(\S{3})\S*/, '$1') : shortDate(d.ts).split(' ').pop()}
              </>
            ) : (
              ''
            )}
          </span>
        ))}
      </div>
      <p className="mt-2.5 text-[13px] text-muted">
        {t('Best day')}: <b className="text-ink">{shortDate(best.ts)}</b>, {fmtBr(best.total)}
      </p>
    </Card>
  )
}

function weekdayShort(ts: number, lang: 'en' | 'am') {
  return weekday(ts, lang, true)
}

function PaySplit({ s, t }: { s: Summary; t: (x: string) => string }) {
  const parts = [
    { name: t('Cash'), v: s.salesByKind.cash, c: '#15201A' },
    { name: 'telebirr', v: s.salesByKind.mobile, c: '#0E7A4C' },
    { name: t('Bank'), v: s.salesByKind.bank, c: '#8DB4FF' },
    { name: t('Credit'), v: s.salesByKind.credit, c: '#E9A23B' },
  ].filter((x) => x.v > 0)
  return (
    <Card className="p-3.5">
      <h2 className="mb-2.5 text-[15px] font-bold">{t('How customers paid')}</h2>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {parts.map((x) => (
          <div key={x.name} style={{ flexGrow: x.v, background: x.c }} />
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
        {parts.map((x) => (
          <span key={x.name} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: x.c }} />
            {x.name}
            <b className="num ml-auto">{fmtNum(x.v)}</b>
          </span>
        ))}
      </div>
    </Card>
  )
}

function MonthByMonth({
  months,
  name,
  t,
  onPick,
}: {
  months: { start: number; sales: number; net: number; current: boolean }[]
  name: (ts: number) => string
  t: (x: string) => string
  onPick: (start: number) => void
}) {
  const max = Math.max(...months.map((m) => Math.max(m.sales, m.net)), 1)
  return (
    <Card className="p-3.5">
      <h2 className="text-[15px] font-bold">{t('Month by month')}</h2>
      <div className="mt-1 flex gap-3 text-[12px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-[#C9CFC9]" />
          {t('Sales')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-brand" />
          {t('Net profit')}
        </span>
      </div>
      <div
        className="mt-3 grid h-[150px] items-end gap-2 border-b border-[#c9cfc9]"
        style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
      >
        {months.map((m) => (
          <button
            key={m.start}
            type="button"
            onClick={() => onPick(m.start)}
            aria-label={`${name(m.start)}: ${t('Sales')} ${fmtBr(m.sales)}, ${t('Net profit')} ${fmtBr(m.net)}`}
            className="flex h-full items-end justify-center gap-[3px] rounded-t-md hover:bg-ground"
          >
            <span
              className="w-full max-w-5 rounded-t-[4px] bg-[#C9CFC9]"
              style={{ height: `${Math.round((Math.max(0, m.sales) / max) * 130)}px` }}
            />
            <span
              className={`w-full max-w-5 rounded-t-[4px] ${m.net < 0 ? 'bg-danger' : 'bg-brand'}`}
              style={{ height: `${Math.max(2, Math.round((Math.abs(m.net) / max) * 130))}px` }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 grid text-center" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((m) => (
          <span key={m.start} className={`text-[11.5px] ${m.current ? 'font-bold text-ink' : 'text-muted'}`}>
            {name(m.start)}
          </span>
        ))}
      </div>
      <div className="mt-3 border-t border-rule pt-1">
        {[...months].reverse().map((m) => (
          <button
            key={m.start}
            type="button"
            onClick={() => onPick(m.start)}
            className={`flex w-full items-center justify-between gap-2 py-1.5 text-left text-[13.5px] hover:bg-ground ${m.current ? 'font-bold' : ''}`}
          >
            <span className="w-20">{name(m.start)}</span>
            <span className="num flex-1 text-right">{fmtBr(m.sales)}</span>
            <span className={`num w-28 text-right font-semibold ${m.net < 0 ? 'text-danger' : 'text-brand'}`}>{fmtBr(m.net)}</span>
          </button>
        ))}
      </div>
    </Card>
  )
}
