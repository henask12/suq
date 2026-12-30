import { useLiveQuery } from 'dexie-react-hooks'
import { Ban, PackageCheck, Phone } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button, Card, LoadingPage, Page, useUi } from '../components/ui'
import { db } from '../db/db'
import { cancelSupplierOrder, receiveSupplierOrder } from '../db/logic'
import { useApp } from '../lib/app'
import { useMethods } from '../lib/data'
import { fmtBr, fmtNum } from '../lib/money'
import { telLink } from '../lib/share'
import { fmtQty } from '../lib/units'
import { orderTotal } from './SupplierOrders'

export default function SupplierOrderDetail() {
  const { id = '' } = useParams()
  const { t, date, label } = useApp()
  const { confirm, toast } = useUi()
  const methods = useMethods(true)
  const o = useLiveQuery(async () => (await db.supplierOrders.get(id)) ?? null, [id])
  if (o === undefined) return <LoadingPage back="/orders" title={t('Stock orders')} />
  if (o === null) return <Navigate to="/orders" replace />
  const total = orderTotal(o)

  const receive = async () => {
    const ok = await confirm({
      title: t('Did order #{n} arrive?', { n: o.number }),
      body: t('The stock goes up for every line, and new products are added to your items.'),
      yes: t('Yes, received'),
    })
    if (!ok) return
    await receiveSupplierOrder(o.id)
    toast(t('Stock added from order #{n}', { n: o.number }))
  }

  return (
    <Page
      wide
      back="/orders"
      title={
        <>
          <span className="text-muted">#{o.number}</span> {o.supplier}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <section className="rounded-2xl bg-night p-4 text-white">
            <p className="text-[13px] text-night-muted">
              {o.status === 'ordered' ? t('Waiting') : o.status === 'received' ? t('Received') : t('Cancelled')} · {t('Ordered {d}', { d: date(o.createdAt) })}
            </p>
            <p className="num mt-1.5 text-[32px] leading-none font-bold">{fmtBr(total)}</p>
            <p className="mt-2 text-[13px] text-night-muted">
              {t('Paid so far')} <b className="text-white">{fmtBr(o.paid)}</b> · {label(methods?.find((m) => m.id === o.methodId))}
            </p>
          </section>
          {o.status === 'ordered' && (
            <Button onClick={receive}>
              <PackageCheck size={20} aria-hidden />
              {t('It arrived, add to stock')}
            </Button>
          )}
          <Card className="flex flex-col gap-1.5 p-3.5 text-sm">
            {o.phone && (
              <a href={telLink(o.phone)} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line font-semibold hover:bg-ground">
                <Phone size={16} aria-hidden /> {t('Call')} {o.phone}
              </a>
            )}
            {o.expectedAt && <p><span className="text-muted">{t('Expected')}:</span> <b>{date(o.expectedAt)}</b></p>}
            {o.receivedAt && <p><span className="text-muted">{t('Received')}:</span> <b>{date(o.receivedAt)}</b></p>}
            {o.note && <p className="text-muted">{o.note}</p>}
          </Card>
        </div>
        <div className="flex flex-col gap-3.5">
          <Card className="px-3.5 pt-3 pb-1">
            <h2 className="text-[15px] font-bold">{t('Items')}</h2>
            {o.lines.map((l, i) => {
              const body = (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{l.name}</p>
                    <p className="text-[12.5px] text-muted">{[l.detail, `${fmtQty(l.qty)} × ${fmtNum(l.unitCost)}`, l.itemId ? '' : t('new product')].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="num font-bold">{fmtBr(Math.round(l.qty * l.unitCost))}</span>
                </>
              )
              return l.itemId ? (
                <Link key={i} to={`/items/${l.itemId}`} className="flex items-center gap-3 border-b border-rule py-2.5">
                  {body}
                </Link>
              ) : (
                <div key={i} className="flex items-center gap-3 border-b border-rule py-2.5">
                  {body}
                </div>
              )
            })}
            <div className="flex justify-between py-2.5 text-[15px] font-bold">
              <span>{t('Total')}</span>
              <span className="num">{fmtBr(total)}</span>
            </div>
          </Card>
          {o.status === 'ordered' && (
            <Button
              tone="danger"
              size="md"
              onClick={async () => {
                if (await confirm({ title: t('Cancel order #{n}?', { n: o.number }), yes: t('Cancel order'), danger: true })) {
                  await cancelSupplierOrder(o.id)
                  toast(t('Order cancelled'))
                }
              }}
            >
              <Ban size={18} aria-hidden />
              {t('Cancel this order')}
            </Button>
          )}
        </div>
      </div>
    </Page>
  )
}
