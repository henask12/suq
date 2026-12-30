import { useLiveQuery } from 'dexie-react-hooks'
import { Bike, Plus, Store, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Chip, ChipRow, Empty, LoadingBlock, Page } from '../components/ui'
import { db, type Preorder } from '../db/db'
import { preorderPaid, preorderTotal } from '../db/logic'
import { useApp } from '../lib/app'
import { daysBetween } from '../lib/dates'
import { fmtBr } from '../lib/money'
import { fmtQty } from '../lib/units'

export function useStatusText() {
  const { t } = useApp()
  return (p: Pick<Preorder, 'status' | 'fulfilment'>) =>
    ({
      ordered: t('Ordered'),
      ready: p.fulfilment === 'pickup' ? t('Ready for pickup') : t('Ready to deliver'),
      out: t('Out for delivery'),
      done: p.fulfilment === 'pickup' ? t('Picked up') : t('Delivered'),
      cancelled: t('Cancelled'),
    })[p.status]
}

export function FulfilmentIcon({ f, size = 16 }: { f: Preorder['fulfilment']; size?: number }) {
  return f === 'pickup' ? <Store size={size} aria-hidden /> : f === 'motor' ? <Bike size={size} aria-hidden /> : <Truck size={size} aria-hidden />
}

export default function Preorders() {
  const { t, date } = useApp()
  const navigate = useNavigate()
  const status = useStatusText()
  const [tab, setTab] = useState<'open' | 'done' | 'cancelled'>('open')
  const list = useLiveQuery(() => db.preorders.orderBy('createdAt').reverse().toArray())

  const open = (list ?? []).filter((p) => p.status !== 'done' && p.status !== 'cancelled')
  const shown = (list ?? [])
    .filter((p) => (tab === 'open' ? open.includes(p) : p.status === tab))
    .sort((a, b) => (tab === 'open' ? (a.dueDate ?? Infinity) - (b.dueDate ?? Infinity) : b.updatedAt - a.updatedAt))

  return (
    <Page
      wide
      back="/"
      title={t('Preorders')}
      actions={
        <button
          type="button"
          onClick={() => navigate('/preorders/new')}
          className="flex h-11 items-center gap-1.5 rounded-[14px] bg-brand px-4 text-[14.5px] font-semibold text-white hover:bg-brand-dark"
        >
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('New preorder')}
        </button>
      }
    >
      <ChipRow bleed>
        <Chip on={tab === 'open'} onClick={() => setTab('open')}>
          {t('Open')} {open.length}
        </Chip>
        <Chip on={tab === 'done'} onClick={() => setTab('done')}>
          {t('Done')}
        </Chip>
        <Chip on={tab === 'cancelled'} onClick={() => setTab('cancelled')}>
          {t('Cancelled')}
        </Chip>
      </ChipRow>

      {!list && <LoadingBlock />}
      {list && shown.length === 0 && (
        <Empty title={tab === 'open' ? t('No open preorders') : t('Nothing here yet')}>
          {tab === 'open' && t('When a customer orders something you will get for them, record it here with their phone number and any prepayment.')}
        </Empty>
      )}

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => {
          const total = preorderTotal(p)
          const paid = preorderPaid(p)
          const days = p.dueDate ? daysBetween(Date.now(), p.dueDate) : null
          const late = days !== null && days < 0 && tab === 'open'
          return (
            <Link key={p.id} to={`/preorders/${p.id}`} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3.5 hover:border-[#c9cfc9]">
              <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1 text-[15px] font-bold">
                  <span className="num text-muted">#{p.number}</span> {p.customerName}
                </p>
                <span
                  className={`flex flex-none items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    p.status === 'ready' || p.status === 'out' ? 'bg-brand-tint text-brand-dark' : p.status === 'cancelled' ? 'bg-rule text-muted' : 'bg-ground text-ink'
                  }`}
                >
                  <FulfilmentIcon f={p.fulfilment} size={13} />
                  {status(p)}
                </span>
              </div>
              <p className="truncate text-[13.5px] text-muted">
                {p.lines.map((l) => (l.qty !== 1 ? `${l.name} ×${fmtQty(l.qty)}` : l.name)).join(', ')}
              </p>
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className={late ? 'font-semibold text-warn' : 'text-muted'}>
                  {p.dueDate
                    ? late
                      ? t('Was due {d}', { d: date(p.dueDate, false) })
                      : days === 0
                        ? t('Due today')
                        : t('Due {d}', { d: date(p.dueDate, false) })
                    : t('No date set')}
                </span>
                <span>
                  <b className="num text-[15px]">{fmtBr(total)}</b>
                  <span className="text-muted"> · {paid >= total ? t('paid') : t('{x} paid', { x: fmtBr(paid) })}</span>
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </Page>
  )
}
