import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, Chip, Empty, Page } from '../components/ui'
import { db, type Expense } from '../db/db'
import { useApp } from '../lib/app'
import { useCategories, useMethods } from '../lib/data'
import { addDays, dayKey, daysBetween, monthName, monthRange, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'

const COLORS = ['#15201A', '#0E7A4C', '#7DC4A0', '#C9CFC9']

export default function Expenses() {
  const { t, cal, lang, label, dayLabel } = useApp()
  const navigate = useNavigate()
  const cats = useCategories('expense')
  const methods = useMethods(true)
  const [which, setWhich] = useState<'this' | 'last' | 'all'>('this')

  const now = Date.now()
  const [thisStart, thisEnd] = monthRange(now, cal)
  const [lastStart, lastEnd] = monthRange(addDays(thisStart, -1), cal)
  const [from, to] = which === 'this' ? [thisStart, thisEnd] : which === 'last' ? [lastStart, lastEnd] : [0, Number.MAX_SAFE_INTEGER]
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
    which === 'this'
      ? t('{m} so far · {n} days', { m: monthName(now, cal, lang), n: days })
      : which === 'last'
        ? monthName(lastStart, cal, lang)
        : t('All expenses')

  return (
    <Page
      nav
      title={t('Expenses')}
      actions={
        <button type="button" onClick={() => navigate('/expenses/new')} className="flex h-11 items-center gap-1.5 rounded-[14px] bg-brand px-4 text-[14.5px] font-semibold text-white">
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('Add')}
        </button>
      }
    >
      <div className="flex gap-2">
        <Chip on={which === 'this'} onClick={() => setWhich('this')}>
          {monthName(now, cal, lang)}
        </Chip>
        <Chip on={which === 'last'} onClick={() => setWhich('last')}>
          {monthName(lastStart, cal, lang)}
        </Chip>
        <Chip on={which === 'all'} onClick={() => setWhich('all')}>
          {t('All')}
        </Chip>
      </div>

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
              <Link key={e.id} to={`/expenses/${e.id}`} className={`flex items-center gap-3 py-2.5 ${i < g.rows.length - 1 ? 'border-b border-rule' : ''}`}>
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
    </Page>
  )
}
