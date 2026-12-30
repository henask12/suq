import { useLiveQuery } from 'dexie-react-hooks'
import { Ban, ClipboardList, RotateCcw, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ShareSheet } from '../components/pickers'
import { Button, Card, Label, LoadingPage, MoneyInput, Page, Sheet, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { returnLine, voidSale } from '../db/logic'
import { useApp } from '../lib/app'
import { useMethods } from '../lib/data'
import { fmtBr, fmtNum } from '../lib/money'
import { saleReceipt } from '../lib/share'
import { fmtQty, isMeasured } from '../lib/units'

export default function SaleDetail() {
  const { id = '' } = useParams()
  const app = useApp()
  const { t, date, time, label } = app
  const [params, setParams] = useSearchParams()
  const { confirm, toast } = useUi()
  const methods = useMethods(true)
  const sale = useLiveQuery(async () => (await db.sales.get(id)) ?? null, [id])
  const returns = useLiveQuery(() => db.returns.where('saleId').equals(id).toArray(), [id])
  const customer = useLiveQuery(async () => (sale?.customerId ? db.customers.get(sale.customerId) : undefined), [sale?.customerId])
  const units = useLiveQuery(
    async () => (sale ? (await db.items.bulkGet(sale.lines.map((l) => l.itemId))).map((it) => it?.unit) : []),
    [sale],
  )
  const [returning, setReturning] = useState<number | null>(null)
  const sharing = params.get('receipt') === '1'
  const setSharing = (on: boolean) => setParams(on ? { receipt: '1' } : {}, { replace: true })

  if (sale === undefined || !returns) return <LoadingPage back="/sales" title={t('Sales')} />
  if (!sale) return <Navigate to="/sales" replace />
  const method = methods?.find((m) => m.id === sale.methodId)
  const returnedQty = (i: number) => returns.filter((r) => r.lineIndex === i).reduce((s, r) => s + r.qty, 0)
  const refunded = returns.reduce((s, r) => s + r.refund, 0)
  const voided = sale.status === 'voided'

  const doVoid = async () => {
    const ok = await confirm({
      title: t('Void this sale?'),
      body: t('The items go back into stock and the sale no longer counts in reports.'),
      yes: t('Void sale'),
      danger: true,
    })
    if (!ok) return
    await voidSale(sale.id)
    toast(t('Sale voided'))
  }

  return (
    <Page wide back={true} title={fmtBr(sale.total)}>
      <p className="-mt-2 text-sm text-muted">
        {date(sale.createdAt)} · {time(sale.createdAt)}
        {voided && <b className="ml-2 rounded-full bg-danger-tint px-2 py-0.5 text-[12.5px] text-danger">{t('Voided')}</b>}
      </p>

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <Card className="px-3.5 py-1">
          {sale.lines.map((l, i) => {
            const back = returnedQty(i)
            return (
              <div key={i} className={`flex items-center gap-3 py-3 ${i < sale.lines.length - 1 ? 'border-b border-rule' : ''}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold">
                    {!l.itemId && l.name === 'Delivery' ? t('Delivery') : l.name} <span className="text-[13px] font-medium text-muted">{l.variantLabel}</span>
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {fmtQty(l.qty)} × {fmtNum(l.unitPrice)}
                    {l.unitPrice !== l.listPrice && ` (${t('was')} ${fmtNum(l.listPrice)})`}
                    {back > 0 && <b className="text-warn"> · {t('{n} returned', { n: fmtQty(back) })}</b>}
                  </p>
                </div>
                {!voided && back < l.qty && l.name !== 'Delivery' ? (
                  <button
                    type="button"
                    onClick={() => setReturning(i)}
                    className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-semibold"
                  >
                    <RotateCcw size={15} aria-hidden />
                    {t('Return')}
                  </button>
                ) : (
                  <span className="num font-bold">{fmtBr(Math.round(l.qty * l.unitPrice))}</span>
                )}
              </div>
            )
          })}
        </Card>

        <div className="flex flex-col gap-3.5">
          <Card className="flex flex-col gap-1.5 p-3.5 text-sm">
            <Row k={t('Paid with')} v={[label(method), sale.bankName].filter(Boolean).join(' · ')} />
            {customer && <Row k={t('Customer')} v={customer.name} />}
            {sale.reference && <Row k={t('Reference')} v={sale.reference} />}
            {sale.cashReceived ? <Row k={t('Amount received')} v={fmtBr(sale.cashReceived)} /> : null}
            {sale.prepaid ? <Row k={t('Paid before (preorder)')} v={fmtBr(sale.prepaid)} /> : null}
            {refunded > 0 && <Row k={t('Refunded')} v={`− ${fmtBr(refunded)}`} />}
            {sale.note && <Row k={t('Note')} v={sale.note} />}
          </Card>

          <Button size="md" onClick={() => setSharing(true)} className="!bg-[#229ED9]">
            <Send size={18} aria-hidden />
            {t('Send receipt')}
          </Button>
          {sale.preorderId && (
            <Link
              to={`/preorders/${sale.preorderId}`}
              className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-line bg-white text-[15px] font-semibold text-brand"
            >
              <ClipboardList size={18} aria-hidden />
              {t('See the preorder')}
            </Link>
          )}

          {!voided && (
            <Button tone="danger" size="md" onClick={doVoid}>
              <Ban size={18} aria-hidden />
              {t('Void this sale')}
            </Button>
          )}
          <p className="text-[13px] leading-relaxed text-muted">
            {t('For an exchange, return the item here, then make a new sale for the one they take instead.')}
          </p>
        </div>
      </div>

      <ShareSheet open={sharing} onClose={() => setSharing(false)} title={t('Send receipt')} text={saleReceipt(sale, methods ?? [], app)} />

      {returning !== null && (
        <ReturnSheet
          name={sale.lines[returning].name}
          maxQty={sale.lines[returning].qty - returnedQty(returning)}
          unitPrice={sale.lines[returning].unitPrice}
          credit={method?.kind === 'credit'}
          decimal={isMeasured(units?.[returning]) || !Number.isInteger(sale.lines[returning].qty)}
          onClose={() => setReturning(null)}
          onSave={async (qty, refund, reason) => {
            await returnLine(sale.id, returning, qty, refund, reason)
            setReturning(null)
            toast(t('Return saved · stock updated'))
          }}
        />
      )}
    </Page>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{k}</span>
      <span className="text-right font-semibold">{v}</span>
    </div>
  )
}

function ReturnSheet({
  name,
  maxQty,
  unitPrice,
  credit,
  decimal,
  onClose,
  onSave,
}: {
  name: string
  maxQty: number
  unitPrice: number
  credit: boolean
  decimal: boolean
  onClose: () => void
  onSave: (qty: number, refund: number, reason: string) => Promise<void>
}) {
  const { t } = useApp()
  const [qty, setQty] = useState(Math.min(1, maxQty))
  const [refund, setRefund] = useState(Math.round(Math.min(1, maxQty) * unitPrice))
  const [reason, setReason] = useState('')
  return (
    <Sheet open onClose={onClose} title={t('Return {x}', { x: name })}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-muted">{t('How many come back?')}</span>
          <Stepper
            value={qty}
            onChange={(q) => {
              setQty(q)
              setRefund(Math.round(q * unitPrice))
            }}
            min={decimal ? 0.1 : 1}
            max={maxQty}
            label={name}
            decimal={decimal}
          />
        </div>
        <div>
          <Label htmlFor="refund">{credit ? t('Take off what they owe') : t('Money given back')}</Label>
          <MoneyInput id="refund" value={refund} onChange={setRefund} />
        </div>
        <TextInput
          aria-label={t('Reason (optional)')}
          placeholder={t('Reason, e.g. wrong size')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button onClick={() => onSave(qty, refund, reason)}>{t('Save return')}</Button>
      </div>
    </Sheet>
  )
}
