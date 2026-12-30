import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Empty, LoadingBlock, Page } from '../components/ui'
import { db, type Sale } from '../db/db'
import { useApp } from '../lib/app'
import { useMethods } from '../lib/data'
import { dayKey } from '../lib/dates'
import { fmtQty } from '../lib/units'
import { fmtBr } from '../lib/money'

export default function Sales() {
  const { t, dayLabel, time, label } = useApp()
  const methods = useMethods(true)
  const customers = useLiveQuery(() => db.customers.toArray())
  const sales = useLiveQuery(() => db.sales.orderBy('createdAt').reverse().limit(300).toArray())

  const groups: { key: string; ts: number; sales: Sale[] }[] = []
  for (const s of sales ?? []) {
    const k = dayKey(s.createdAt)
    const g = groups[groups.length - 1]
    if (g && g.key === k) g.sales.push(s)
    else groups.push({ key: k, ts: s.createdAt, sales: [s] })
  }
  const how = (s: Sale) => {
    const m = methods?.find((x) => x.id === s.methodId)
    if (m?.kind === 'credit') return `${label(m)} · ${customers?.find((c) => c.id === s.customerId)?.name ?? ''}`
    return [label(m), s.bankName].filter(Boolean).join(' · ')
  }

  return (
    <Page back="/sell" title={t('Sales history')} nav>
      {!sales && <LoadingBlock />}
      {sales && sales.length === 0 && <Empty title={t('No sales yet')} />}
      {groups.map((g) => (
        <section key={g.key}>
          <div className="flex items-baseline justify-between px-1 pb-1.5 text-[13px] font-semibold text-muted">
            <span>{dayLabel(g.ts)}</span>
            <span className="num">{fmtBr(g.sales.filter((s) => s.status === 'completed').reduce((t, s) => t + s.total, 0))}</span>
          </div>
          <div className="rounded-2xl border border-line bg-white px-3.5">
            {g.sales.map((s, i) => (
              <Link key={s.id} to={`/sales/${s.id}`} className={`flex items-center gap-3 py-2.5 ${i < g.sales.length - 1 ? 'border-b border-rule' : ''}`}>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-semibold ${s.status === 'voided' ? 'text-faint line-through' : ''}`}>
                    {s.lines.map((l) => (l.qty !== 1 ? `${l.name} ×${fmtQty(l.qty)}` : l.name)).join(', ')}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] text-muted">
                    {time(s.createdAt)} · {s.status === 'voided' ? t('Voided') : how(s)}
                  </p>
                </div>
                <p className={`num text-base font-bold ${s.status === 'voided' ? 'text-faint line-through' : ''}`}>{fmtBr(s.total)}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </Page>
  )
}
