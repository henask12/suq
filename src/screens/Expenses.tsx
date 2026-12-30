import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Plus, Repeat, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, Chip, Empty, LoadingBlock, Page, SectionTitle, useUi } from '../components/ui'
import { db, type Expense } from '../db/db'
import { payRecurring } from '../db/logic'
import { useApp } from '../lib/app'
import { useCategories, useMethods } from '../lib/data'
import { addDays, dayKey, daysBetween, monthAt, monthLabel, monthName, monthRange, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'

const COLORS = ['#15201A', '#0E7A4C', '#7DC4A0', '#C9CFC9']

export default function Expenses() {
  const { t, cal, lang, label, dayLabel, date } = useApp()
  const { confirm, toast } = useUi()
  const navigate = useNavigate()
  const recurring = useLiveQuery(() =>
    db.recurring
      .orderBy('nextDate')
      .filter((r) => r.active)
      .toArray(),
  )
  const cats = useCategories('expense')
  const methods = useMethods(true)
  // 0 = this month, -1 = last month … ; null = all time
  const [offset, setOffset] = useState<number | null>(0)

  const now = Date.now()
  const [thisStart, thisEnd] = monthRange(now, cal)
  const [mStart, mEnd] = monthAt(now, offset ?? 0, cal)
  const [from, to] = offset === null ? [0, Number.MAX_SAFE_INTEGER] : [mStart, mEnd]
  const list = useLiveQuery(() => db.expenses.where('date').between(from, to, true, false).reverse().sortBy('date'), [from, to])

  const sorted = (list ?? []).slice().sort((a, b) => b.date - a.date)
  const total = sorted.reduce((s, e) => s + e.amount, 0)
  const byCat = new Map<string, number>()
  for (const e of sorted) byCat.set(e.categoryId, (byCat.get(e.categoryId) ?? 0) + e.amount)
  const ranked = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const parts = ranked.slice(0, 3).map(([id, v]) => ({ name: label(cats?.find((c) => c.id === id)), v }))
  const rest = ranked.slice(3).reduce((s, [, v]) => s + v, 0)
  if (rest > 0) parts.push({ name: t('Other'), v: rest })

  const groups: { key: string; ts: number; rows: Expense[] }[] = []
  for (const e of sorted) {
    const k = dayKey(e.date)
    const g = groups[groups.length - 1]
    if (g?.key === k) g.rows.push(e)
    else groups.push({ key: k, ts: e.date, rows: [e] })
  }

  const days = Math.max(1, daysBetween(thisStart, Math.min(thisEnd, addDays(startOfDay(now), 1))))
  const heading =
    offset === 0
      ? t('{m} so far · {n} days', { m: monthName(now, cal, lang), n: days })
      : offset === null
        ? t('All expenses')
        : monthName(mStart, cal, lang)

  return (
    <Page
      nav
      wide
      title={t('Expenses')}
      actions={
        <button
          type="button"
          onClick={() => navigate('/expenses/new')}
          className="flex h-11 items-center gap-1.5 rounded-[14px] bg-brand px-4 text-[14.5px] font-semibold text-white"
        >
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('Add')}
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-11 items-center rounded-full border border-line bg-white">
          <button
            type="button"
            aria-label={t('Previous month')}
            onClick={() => setOffset((offset ?? 0) - 1)}
            className="flex size-11 items-center justify-center rounded-full hover:bg-ground"
          >
            <ChevronLeft size={20} aria-hidden />
          </button>
          <span className="num min-w-[120px] text-center text-[14.5px] font-semibold">
            {offset === null
              ? t('All time')
              : monthLabel(mStart, cal, lang)}
          </span>
          <button
            type="button"
            aria-label={t('Next month')}
            disabled={offset === 0}
            onClick={() => setOffset(offset === null ? 0 : Math.min(0, offset + 1))}
            className="flex size-11 items-center justify-center rounded-full hover:bg-ground disabled:opacity-30"
          >
            <ChevronRight size={20} aria-hidden />
          </button>
        </div>
        {offset !== 0 && (
          <Chip on={false} onClick={() => setOffset(0)}>
            {t('This month')}
          </Chip>
        )}
        <Chip on={offset === null} onClick={() => setOffset(offset === null ? 0 : null)}>
          {t('All')}
        </Chip>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-start lg:gap-5">
        <div className="flex flex-col gap-3.5">
          <Card className="p-3.5">
            <p className="text-[13px] text-muted">{heading}</p>
            <p className="num mt-0.5 mb-3 text-[32px] leading-tight font-bold">{fmtBr(total)}</p>
            {total > 0 && (
              <>
                <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                  {parts.map((p, i) => (
                    <div key={p.name} style={{ flexGrow: p.v, background: COLORS[i] }} />
                  ))}
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                  {parts.map((p, i) => (
                    <span key={p.name} className="flex min-w-0 items-center gap-1.5">
                      <span className="size-2.5 flex-none rounded-[3px]" style={{ background: COLORS[i] }} />
                      <span className="truncate">{p.name}</span>
                      <b className="num ml-auto">{fmtNum(p.v)}</b>
                    </span>
                  ))}
                </div>
              </>
            )}
          </Card>

          {!!recurring?.length && (
            <Card className="px-3.5 pt-3.5 pb-1.5">
              <SectionTitle>
                <span className="flex items-center gap-1.5">
                  <Repeat size={16} aria-hidden /> {t('Repeating bills')}
                </span>
              </SectionTitle>
              {recurring.map((r, i) => {
                const due = r.nextDate <= addDays(startOfDay(now), 1) - 1
                return (
                  <div key={r.id} className={`flex items-center gap-2 py-2 ${i < recurring.length - 1 ? 'border-b border-rule' : ''}`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14.5px] font-semibold">{r.note || label(cats?.find((c) => c.id === r.categoryId))}</p>
                      <p className={`text-[12.5px] ${due ? 'font-semibold text-warn' : 'text-muted'}`}>
                        {fmtBr(r.amount)} · {r.every === 'week' ? t('every week') : t('every month')} ·{' '}
                        {t('next {d}', { d: date(r.nextDate, false) })}
                      </p>
                    </div>
                    {due && (
                      <button
                        type="button"
                        onClick={async () => {
                          await payRecurring(r.id, cal)
                          toast(t('Expense of {x} saved', { x: fmtBr(r.amount) }))
                        }}
                        className="h-10 rounded-xl bg-night px-3.5 text-[13px] font-semibold text-white"
                      >
                        {t('Paid')}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={t('Stop repeating {x}', {
                        x: r.note || label(cats?.find((c) => c.id === r.categoryId)),
                      })}
                      onClick={async () => {
                        if (
                          await confirm({
                            title: t('Stop this repeating bill?'),
                            body: t('Past expenses stay. You will not be reminded again.'),
                            yes: t('Stop'),
                            danger: true,
                          })
                        )
                          await db.recurring.update(r.id, { active: false })
                      }}
                      className="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-ground"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                )
              })}
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-3.5">
          {!list && <LoadingBlock />}
          {list && sorted.length === 0 && (
            <Empty title={t('No expenses here yet')}>{t('Add rent, transport, bags and other running costs.')}</Empty>
          )}

          {groups.map((g) => (
            <section key={g.key}>
              <div className="flex items-baseline justify-between px-1 pb-1.5 text-[13px] font-semibold text-muted">
                <span>{dayLabel(g.ts)}</span>
                <span className="num">{fmtBr(g.rows.reduce((s, e) => s + e.amount, 0))}</span>
              </div>
              <div className="rounded-2xl border border-line bg-white px-3.5">
                {g.rows.map((e, i) => (
                  <Link
                    key={e.id}
                    to={`/expenses/${e.id}`}
                    className={`flex items-center gap-3 py-2.5 ${i < g.rows.length - 1 ? 'border-b border-rule' : ''}`}
                  >
                    <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-rule">
                      <Wallet size={18} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold">{label(cats?.find((c) => c.id === e.categoryId))}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                        {[e.note, label(methods?.find((m) => m.id === e.methodId))].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="num text-base font-bold">{fmtBr(e.amount)}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </Page>
  )
}
