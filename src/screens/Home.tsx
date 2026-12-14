import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Package, Plus, SlidersHorizontal, TriangleAlert, UserPlus, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, Page, SectionTitle, Thumb } from '../components/ui'
import { db } from '../db/db'
import { variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useBalances, useCategories, useMethods, useReportData, useStockedItems } from '../lib/data'
import { addDays, daysBetween, startOfDay, weekday } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { summarize } from '../lib/reports'

export default function Home() {
  const { t, date, lang, time, settings, label } = useApp()
  const today = startOfDay(Date.now())
  const data = useReportData(today, addDays(today, 1))
  const balances = useBalances()
  const items = useStockedItems()
  const methods = useMethods(true)
  const cats = useCategories('item')
  const recent = useLiveQuery(() => db.sales.orderBy('createdAt').reverse().filter((s) => s.status === 'completed').limit(3).toArray())

  const s = data ? summarize(data, today, addDays(today, 1)) : undefined
  const owed = balances?.filter((b) => b.owed > 0) ?? []
  const owedTotal = owed.reduce((t, b) => t + b.owed, 0)
  const overdue = owed.filter((b) => b.oldestOpenAt && daysBetween(b.oldestOpenAt, Date.now()) > 14).length
  const low = (items ?? [])
    .filter((it) => it.lowVariants.length > 0)
    .map((it) => ({ it, min: Math.min(...it.lowVariants.map((v) => v.stockQty)) }))
    .sort((a, b) => a.min - b.min || a.it.name.localeCompare(b.it.name))
  const hasData = (items?.length ?? 0) > 0
  const backupDays = settings.lastBackupAt ? daysBetween(settings.lastBackupAt, Date.now()) : Infinity
  const methodName = (id: string) => label(methods?.find((m) => m.id === id))

  const split = s
    ? [
        { key: 'cash', name: t('Cash'), v: s.moneyInByKind.cash, color: '#E8ECE9' },
        { key: 'mobile', name: 'telebirr', v: s.moneyInByKind.mobile, color: '#34C987' },
        { key: 'bank', name: t('Bank'), v: s.moneyInByKind.bank, color: 'var(--color-bank)' },
        { key: 'credit', name: t('Credit'), v: s.creditGiven, color: 'var(--color-credit)' },
      ].filter((x) => x.v > 0)
    : []
  const splitTotal = split.reduce((t, x) => t + x.v, 0)

  return (
    <Page nav>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-muted">
            {weekday(today, lang)}, {date(today)}
            {settings.stallName ? ` · ${settings.stallName}` : ''}
          </p>
          <h1 className="num mt-0.5 text-[28px] font-bold">{t('Today')}</h1>
        </div>
        <Link to="/settings" aria-label={t('Settings')} className="flex size-11 flex-none items-center justify-center rounded-full border border-line bg-white">
          <SlidersHorizontal size={20} aria-hidden />
        </Link>
      </div>

      <section className="flex flex-col gap-3.5 rounded-[20px] bg-night p-[18px] pb-4 text-white">
        <div>
          <p className="text-[13px] font-medium text-night-muted">
            {t('Sales today')} · {t('{n} sales', { n: s?.salesCount ?? 0 })}
          </p>
          <p className="num mt-1.5 text-[42px] leading-none font-bold">{s ? fmtBr(s.salesTotal) : '\u00a0'}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-night-2 px-3 py-2.5">
            <p className="text-xs text-night-muted">{t('Profit')}</p>
            <p className={`num mt-0.5 text-xl font-bold ${s && s.net < 0 ? 'text-[#ffb4a9]' : 'text-brand-bright'}`}>{s ? fmtBr(s.net) : '\u00a0'}</p>
          </div>
          <div className="rounded-xl bg-night-2 px-3 py-2.5">
            <p className="text-xs text-night-muted">{t('Expenses')}</p>
            <p className="num mt-0.5 text-xl font-bold">{s ? fmtBr(s.expenses) : '\u00a0'}</p>
          </div>
        </div>
        {splitTotal > 0 && (
          <div>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded">
              {split.map((x) => (
                <div key={x.key} style={{ flexGrow: x.v, background: x.color }} />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-night-muted">
              {split.map((x) => (
                <span key={x.key} className="flex items-center gap-1.5">
                  <span className="size-2 rounded-sm" style={{ background: x.color }} />
                  {x.name} <b className="text-white">{fmtNum(x.v)}</b>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-3 gap-2">
        <Link to="/sell" className="flex h-[52px] items-center justify-center gap-1.5 rounded-[14px] bg-brand text-sm font-semibold text-white">
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('New sale')}
        </Link>
        <Link to="/expenses/new" className="flex h-[52px] items-center justify-center gap-1.5 rounded-[14px] border border-line bg-white text-sm font-semibold">
          <Wallet size={18} aria-hidden />
          {t('Expense')}
        </Link>
        <Link to="/items" className="flex h-[52px] items-center justify-center gap-1.5 rounded-[14px] border border-line bg-white text-sm font-semibold">
          <Package size={18} aria-hidden />
          {t('Restock')}
        </Link>
      </div>

      <Link to="/credit" className="flex items-center gap-3 rounded-[14px] border border-line bg-white px-3 py-2.5">
        <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-rule">
          <UserPlus size={20} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold">{t('Owed to you')}</span>
          <span className={`block text-[12.5px] ${overdue ? 'font-semibold text-warn' : 'text-muted'}`}>
            {owed.length
              ? t('{n} people', { n: owed.length }) + (overdue ? ' · ' + t('{n} over 14 days', { n: overdue }) : '')
              : t('Nobody owes you')}
          </span>
        </span>
        <span className="num text-lg font-bold">{balances ? fmtBr(owedTotal) : ''}</span>
        <ChevronRight size={18} className="text-faint" aria-hidden />
      </Link>

      {hasData && backupDays > 7 && (
        <div className="flex items-center gap-2.5 rounded-[14px] bg-warn-tint py-2.5 pr-2.5 pl-3.5">
          <TriangleAlert size={20} className="flex-none text-[#a85f00]" aria-hidden />
          <p className="flex-1 text-[13px] leading-snug text-warn-ink">
            <b>{backupDays === Infinity ? t('No backup yet.') : t('Last backup {n} days ago.', { n: backupDays })}</b>{' '}
            {t('Save a copy in case the phone is lost.')}
          </p>
          <Link to="/settings" className="flex h-11 flex-none items-center rounded-xl bg-night px-3.5 text-[13px] font-semibold text-white">
            {t('Back up')}
          </Link>
        </div>
      )}

      {!hasData && items && (
        <Card className="p-4">
          <p className="font-semibold">{t('Start by adding the things you sell.')}</p>
          <p className="mt-1 text-sm text-muted">{t('Add each item with its price and how many you have. Shoes and clothes can have sizes and colours.')}</p>
          <Link to="/items/new" className="mt-3 flex h-12 items-center justify-center rounded-[14px] bg-brand font-bold text-white">
            {t('Add your first item')}
          </Link>
        </Card>
      )}

      {low.length > 0 && (
        <Card className="px-3.5 pt-3.5 pb-1">
          <SectionTitle action={<Link to="/items?filter=low" className="text-[13px] font-semibold text-brand">{t('View items')}</Link>}>
            {t('Running low')}
          </SectionTitle>
          {low.slice(0, 4).map(({ it }, i) => {
            const single = it.lowVariants.length === 1
            const v = it.lowVariants[0]
            return (
              <Link key={it.id} to={`/items/${it.id}`} className={`flex items-center gap-3 py-2.5 ${i < Math.min(low.length, 4) - 1 ? 'border-b border-rule' : ''}`}>
                <Thumb item={it} size={40} rounded={10} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-semibold">{it.name}</span>
                  <span className="block truncate text-[12.5px] text-muted">
                    {it.lowVariants.map((x) => variantLabel(x)).filter(Boolean).join(' · ') || label(cats?.find((c) => c.id === it.categoryId))}
                  </span>
                </span>
                <span className="flex-none rounded-full bg-warn-tint px-2.5 py-1 text-[13px] font-semibold text-warn">
                  {single ? (v.stockQty <= 0 ? t('Sold out') : t('{n} left', { n: v.stockQty })) : t(it.sizes.length ? '{n} sizes low' : '{n} colours low', { n: it.lowVariants.length })}
                </span>
              </Link>
            )
          })}
        </Card>
      )}

      {recent && recent.length > 0 && (
        <Card className="px-3.5 pt-3.5 pb-1">
          <SectionTitle action={<Link to="/sales" className="text-[13px] font-semibold text-brand">{t('See all')}</Link>}>
            {t('Recent sales')}
          </SectionTitle>
          {recent.map((sale, i) => (
            <Link key={sale.id} to={`/sales/${sale.id}`} className={`flex items-center gap-3 py-2.5 ${i < recent.length - 1 ? 'border-b border-rule' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {sale.lines.map((l) => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join(', ')}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {sale.createdAt >= today ? time(sale.createdAt) : date(sale.createdAt, false)} · {methodName(sale.methodId)}
                </p>
              </div>
              <p className="num text-base font-bold">{fmtBr(sale.total)}</p>
            </Link>
          ))}
        </Card>
      )}
    </Page>
  )
}
