import { useState } from 'react'
import { Card, Page, Segmented } from '../components/ui'
import { useApp } from '../lib/app'
import { useCategories, useReportData } from '../lib/data'
import { addDays, dayKey, fromDayKey, periodRange, startOfDay, weekday, type PeriodKind } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { summarize, type Summary } from '../lib/reports'

export default function Reports() {
  const { t, cal, lang, label, date, shortDate } = useApp()
  const cats = useCategories('item')
  const [kind, setKind] = useState<PeriodKind>('week')
  const [from, setFrom] = useState(dayKey(addDays(Date.now(), -13)))
  const [to, setTo] = useState(dayKey(Date.now()))
  const p = periodRange(kind, cal, Date.now(), [fromDayKey(from), fromDayKey(to)])
  const data = useReportData(p.start, p.end)
  const prevData = useReportData(p.prevStart, p.prevEnd)

  if (!data || !prevData) return <Page nav title={t('Reports')}>{null}</Page>
  const s = summarize(data, p.start, p.end)
  const prev = summarize(prevData, p.prevStart, p.prevEnd)
  const lastDay = addDays(Math.min(p.end, addDays(startOfDay(Date.now()), 1)), -1)
  const rangeText = kind === 'today' ? date(p.start) : `${date(p.start, false)} – ${date(lastDay)}`

  return (
    <Page nav title={t('Reports')}>
      <div>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'today', label: t('Today') },
            { value: 'week', label: t('Week') },
            { value: 'month', label: t('Month') },
            { value: 'custom', label: t('Custom') },
          ]}
        />
        {kind === 'custom' && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <DateBox label={t('From')} value={from} onChange={setFrom} shown={date(fromDayKey(from))} />
            <DateBox label={t('To')} value={to} onChange={setTo} shown={date(fromDayKey(to))} />
          </div>
        )}
        <p className="mt-2 px-0.5 text-[13px] text-muted">
          {rangeText} · {t('compared with the period before')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Kpi k={t('Sales')} v={s.salesTotal} sub={withCount(change(s.salesTotal, prev.salesTotal, t), t('{n} sales', { n: s.salesCount }))} />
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

      {s.byCategory.length > 0 && (
        <Card className="p-3.5">
          <h2 className="mb-2.5 text-[15px] font-bold">{t('Sales by category')}</h2>
          {s.byCategory.map((c) => (
            <div key={c.categoryId} className="grid h-[30px] grid-cols-[88px_1fr_70px] items-center gap-2.5">
              <span className="truncate text-[13.5px] font-medium">{label(cats?.find((x) => x.id === c.categoryId)) || t('Other')}</span>
              <div className="h-3 overflow-hidden rounded-full bg-rule">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (c.total / s.byCategory[0].total) * 100)}%` }} />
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
            <div key={b.itemId} className={`flex items-center gap-3 py-2 ${i < Math.min(5, s.best.length) - 1 ? 'border-b border-rule' : ''}`}>
              <span className="num flex size-6 flex-none items-center justify-center rounded-full bg-rule text-[13px] font-bold">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{b.name}</span>
                <span className="block text-[12.5px] text-muted">{t('{n} sold', { n: b.qty })}</span>
              </span>
              <span className="num text-[15px] font-bold text-brand">{fmtBr(b.profit)}</span>
            </div>
          ))}
          {s.bestSizes.length > 0 && (
            <p className="mt-1.5 mb-1.5 text-[13px] text-muted">
              {t('Best sizes:')} {s.bestSizes.slice(0, 3).map((x) => `${t(x.group)} ${x.size}`).join(', ')}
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
    </Page>
  )
}

function DateBox({ label: l, value, onChange, shown }: { label: string; value: string; onChange: (v: string) => void; shown: string }) {
  return (
    <label className="relative flex h-[52px] flex-col justify-center rounded-[14px] border border-line bg-white px-3">
      <span className="text-xs font-semibold text-muted">{l}</span>
      <span className="truncate text-sm font-semibold">{shown}</span>
      <input type="date" aria-label={l} value={value} max={dayKey(Date.now())} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 opacity-0" />
    </label>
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
      <p className={`mt-0.5 text-xs ${good === null ? 'text-muted' : good ? 'font-semibold text-brand' : 'font-semibold text-danger'}`}>{text || ' '}</p>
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

function DailyChart({ s, lang, shortDate, t }: { s: Summary; lang: 'en' | 'am'; shortDate: (ts: number) => string; t: (x: string) => string }) {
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
              <span className={`num text-[10.5px] font-semibold ${d === best ? 'text-ink' : 'text-muted'}`}>{(d.total / 100000).toFixed(1)}k</span>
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
