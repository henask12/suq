import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Chip, ChipRow, Empty, LoadingBlock, Page } from '../components/ui'
import { db, type SupplierOrder } from '../db/db'
import { useApp } from '../lib/app'
import { daysBetween } from '../lib/dates'
import { fmtBr } from '../lib/money'
import { fmtQty } from '../lib/units'

export const orderTotal = (o: Pick<SupplierOrder, 'lines'>) => o.lines.reduce((s, l) => s + Math.round(l.qty * l.unitCost), 0)

export default function SupplierOrders() {
  const { t, date } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState<SupplierOrder['status']>('ordered')
  const list = useLiveQuery(() => db.supplierOrders.orderBy('createdAt').reverse().toArray())
  const shown = (list ?? []).filter((o) => o.status === tab)
  const waiting = (list ?? []).filter((o) => o.status === 'ordered').length

  return (
    <Page
      wide
      back="/"
      title={t('Stock orders')}
      actions={
        <button
          type="button"
          onClick={() => navigate('/orders/new')}
          className="flex h-11 items-center gap-1.5 rounded-[14px] bg-brand px-4 text-[14.5px] font-semibold text-white hover:bg-brand-dark"
        >
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('New order')}
        </button>
      }
    >
      <p className="-mt-1.5 text-sm text-muted">{t('A log of new stock you ordered from suppliers. Mark an order received and the stock goes up.')}</p>
      <ChipRow bleed>
        <Chip on={tab === 'ordered'} onClick={() => setTab('ordered')}>
          {t('Waiting')} {waiting}
        </Chip>
        <Chip on={tab === 'received'} onClick={() => setTab('received')}>
          {t('Received')}
        </Chip>
        <Chip on={tab === 'cancelled'} onClick={() => setTab('cancelled')}>
          {t('Cancelled')}
        </Chip>
      </ChipRow>

      {!list && <LoadingBlock />}
      {list && shown.length === 0 && (
        <Empty title={tab === 'ordered' ? t('No orders waiting') : t('Nothing here yet')}>
          {tab === 'ordered' && t('Tip: in Items, choose "Running low", then "Order these from a supplier".')}
        </Empty>
      )}

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((o) => {
          const late = o.status === 'ordered' && o.expectedAt && daysBetween(Date.now(), o.expectedAt) < 0
          return (
            <Link key={o.id} to={`/orders/${o.id}`} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-white p-3.5 hover:border-[#c9cfc9]">
              <p className="text-[15px] font-bold">
                <span className="num text-muted">#{o.number}</span> {o.supplier}
              </p>
              <p className="truncate text-[13.5px] text-muted">{o.lines.map((l) => `${l.name} ×${fmtQty(l.qty)}`).join(', ')}</p>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className={late ? 'font-semibold text-warn' : 'text-muted'}>
                  {o.status === 'received' && o.receivedAt
                    ? t('Received {d}', { d: date(o.receivedAt, false) })
                    : o.expectedAt
                      ? (late ? t('Was expected {d}', { d: date(o.expectedAt, false) }) : t('Expected {d}', { d: date(o.expectedAt, false) }))
                      : t('Ordered {d}', { d: date(o.createdAt, false) })}
                </span>
                <b className="num text-[15px]">{fmtBr(orderTotal(o))}</b>
              </div>
            </Link>
          )
        })}
      </div>
    </Page>
  )
}
