import { useLiveQuery } from 'dexie-react-hooks'
import { Ban, Check, MessageCircle, Phone, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ShareSheet } from '../components/pickers'
import { Button, Card, Label, LoadingPage, MoneyInput, Page, Segmented, Sheet, useUi } from '../components/ui'
import { db } from '../db/db'
import { addPreorderPayment, cancelPreorder, completePreorder, preorderPaid, preorderTotal, setPreorderStatus } from '../db/logic'
import { useApp } from '../lib/app'
import { useMethods } from '../lib/data'
import { fmtBr, fmtNum } from '../lib/money'
import { preorderText, telLink } from '../lib/share'
import { fmtQty } from '../lib/units'
import { FulfilmentIcon, useStatusText } from './Preorders'

export default function PreorderDetail() {
  const { id = '' } = useParams()
  const app = useApp()
  const { t, date, label } = app
  const { toast } = useUi()
  const methods = useMethods()
  const status = useStatusText()
  const p = useLiveQuery(async () => (await db.preorders.get(id)) ?? null, [id])
  const [paying, setPaying] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [sharing, setSharing] = useState<'receipt' | 'ready' | null>(null)
  const [amount, setAmount] = useState(0)
  const [methodId, setMethodId] = useState('pm-cash')

  if (p === undefined) return <LoadingPage back="/preorders" title={t('Preorders')} />
  if (p === null) return <Navigate to="/preorders" replace />

  const total = preorderTotal(p)
  const paid = preorderPaid(p)
  const left = Math.max(0, total - paid)
  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const open = p.status !== 'done' && p.status !== 'cancelled'
  const delivers = p.fulfilment !== 'pickup'
  const steps = delivers ? (['ordered', 'ready', 'out', 'done'] as const) : (['ordered', 'ready', 'done'] as const)
  const at = steps.indexOf(p.status as never)
  const fulfilText = p.fulfilment === 'pickup' ? t('Pickup at the stall') : p.fulfilment === 'self' ? t('She delivers') : t('Motor delivery')

  const readyMessage = [
    `${t('Hello')} ${p.customerName},`,
    p.fulfilment === 'pickup'
      ? t('Your order #{n} is ready. You can pick it up at {s}.', { n: p.number, s: app.settings.stallName || t('the stall') })
      : t('Your order #{n} is on its way.', { n: p.number }),
    left > 0 ? `${t('Left to pay')}: ${fmtBr(left)}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <Page
      wide
      back="/preorders"
      title={
        <>
          <span className="text-muted">#{p.number}</span> {p.customerName}
        </>
      }
      actions={
        open ? (
          <Link to={`/preorders/${p.id}/edit`} className="flex h-11 items-center px-1.5 text-[14.5px] font-semibold text-brand">
            {t('Edit')}
          </Link>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <section className="rounded-2xl bg-night p-4 text-white">
            <p className="flex items-center gap-1.5 text-[13px] text-night-muted">
              <FulfilmentIcon f={p.fulfilment} size={14} /> {fulfilText} · {status(p)}
            </p>
            <p className="num mt-1.5 text-[32px] leading-none font-bold">{fmtBr(total)}</p>
            <p className="mt-2 text-[13px] text-night-muted">
              {t('Paid')} <b className="text-white">{fmtBr(paid)}</b> · {t('Left to pay')} <b className={left ? 'text-[#f2c77a]' : 'text-brand-bright'}>{fmtBr(left)}</b>
            </p>
          </section>

          {open && (
            <div className="flex gap-1">
              {steps.map((s, i) => (
                <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= at ? 'bg-brand' : 'bg-line'}`} />
              ))}
            </div>
          )}

          {open && (
            <div className="grid gap-2">
              {p.status === 'ordered' && (
                <Button size="md" onClick={() => setPreorderStatus(p.id, 'ready')}>
                  <Check size={18} aria-hidden />
                  {delivers ? t('It arrived, ready to deliver') : t('It arrived, ready for pickup')}
                </Button>
              )}
              {p.status === 'ready' && delivers && (
                <Button size="md" onClick={() => setPreorderStatus(p.id, 'out')}>
                  <FulfilmentIcon f={p.fulfilment} size={18} />
                  {t('Send it out for delivery')}
                </Button>
              )}
              {(p.status === 'out' || (p.status === 'ready' && !delivers)) && (
                <Button
                  size="md"
                  onClick={() => {
                    setMethodId('pm-cash')
                    setFinishing(true)
                  }}
                >
                  <Check size={18} aria-hidden />
                  {delivers ? t('Delivered, finish') : t('Picked up, finish')}
                </Button>
              )}
              {p.status !== 'ordered' && p.status !== 'out' && delivers && (
                <button type="button" onClick={() => setFinishing(true)} className="h-10 text-sm font-semibold text-brand">
                  {t('Already handed over? Finish now')}
                </button>
              )}
            </div>
          )}

          {p.status === 'done' && p.saleId && (
            <Link to={`/sales/${p.saleId}`} className="flex h-12 items-center justify-center rounded-[14px] border border-line bg-white text-[15px] font-semibold text-brand">
              {t('See the sale')}
            </Link>
          )}

          <Card className="flex flex-col gap-2 p-3.5">
            <h2 className="text-[15px] font-bold">{t('Contact')}</h2>
            {p.phone ? (
              <div className="grid grid-cols-2 gap-2">
                <a href={telLink(p.phone)} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold hover:bg-ground">
                  <Phone size={16} aria-hidden /> {p.phone}
                </a>
                <button type="button" onClick={() => setSharing('ready')} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-semibold hover:bg-ground">
                  <MessageCircle size={16} aria-hidden /> {t('Message')}
                </button>
              </div>
            ) : (
              <p className="text-sm text-muted">{t('No phone number saved.')}</p>
            )}
            {p.fulfilment !== 'pickup' && (
              <div className="mt-1 text-sm">
                {p.address && <p><span className="text-muted">{t('Address')}:</span> <b>{p.address}</b></p>}
                {p.fulfilment === 'motor' && (p.riderName || p.riderPhone) && (
                  <p className="mt-1">
                    <span className="text-muted">{t('Rider')}:</span> <b>{p.riderName}</b>{' '}
                    {p.riderPhone && <a className="font-semibold text-brand" href={telLink(p.riderPhone)}>{p.riderPhone}</a>}
                    {p.riderCost ? <span className="text-muted"> · {t('you pay {x}', { x: fmtBr(p.riderCost) })}</span> : null}
                  </p>
                )}
              </div>
            )}
            {p.dueDate && <p className="text-sm"><span className="text-muted">{delivers ? t('Deliver by') : t('Ready by')}:</span> <b>{date(p.dueDate)}</b></p>}
            {p.note && <p className="text-sm text-muted">{p.note}</p>}
          </Card>
        </div>

        <div className="flex flex-col gap-3.5">
          <Card className="px-3.5 pt-3 pb-1">
            <h2 className="text-[15px] font-bold">{t('Items')}</h2>
            {p.lines.map((l, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-rule py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{l.name}</p>
                  <p className="text-[12.5px] text-muted">{[l.detail, `${fmtQty(l.qty)} × ${fmtNum(l.unitPrice)}`].filter(Boolean).join(' · ')}</p>
                </div>
                <span className="num font-bold">{fmtBr(l.qty * l.unitPrice)}</span>
              </div>
            ))}
            {p.deliveryFee ? (
              <div className="flex items-center justify-between border-b border-rule py-2.5 text-[15px]">
                <span className="font-semibold">{t('Delivery')}</span>
                <span className="num font-bold">{fmtBr(p.deliveryFee)}</span>
              </div>
            ) : null}
            <div className="flex justify-between py-2.5 text-[15px] font-bold">
              <span>{t('Total')}</span>
              <span className="num">{fmtBr(total)}</span>
            </div>
          </Card>

          <Card className="px-3.5 pt-3 pb-3">
            <h2 className="text-[15px] font-bold">{t('Payments')}</h2>
            {p.payments.length === 0 && <p className="py-2 text-sm text-muted">{t('No prepayment yet.')}</p>}
            {p.payments.map((x, i) => (
              <div key={i} className="flex justify-between border-b border-rule py-2 text-sm">
                <span>
                  {date(x.date)} · {label(methods?.find((m) => m.id === x.methodId))}
                </span>
                <b className={`num ${x.amount < 0 ? 'text-warn' : 'text-brand'}`}>{x.amount < 0 ? `− ${fmtBr(-x.amount)}` : fmtBr(x.amount)}</b>
              </div>
            ))}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {open && left > 0 && (
                <Button
                  tone="secondary"
                  size="md"
                  onClick={() => {
                    setAmount(left)
                    setPaying(true)
                  }}
                  className="text-[14px]"
                >
                  {t('Add payment')}
                </Button>
              )}
              <Button tone="secondary" size="md" onClick={() => setSharing('receipt')} className="text-[14px]">
                <Send size={16} aria-hidden />
                {t('Send receipt')}
              </Button>
            </div>
          </Card>

          {open && (
            <Button
              tone="danger"
              size="md"
              onClick={() => {
                setAmount(Math.max(0, paid))
                setCancelling(true)
              }}
            >
              <Ban size={18} aria-hidden />
              {t('Cancel this preorder')}
            </Button>
          )}
        </div>
      </div>

      <Sheet open={paying} onClose={() => setPaying(false)} title={t('Add payment')}>
        <div className="flex flex-col gap-3">
          <MoneyInput value={amount} onChange={setAmount} ariaLabel={t('Amount paid')} />
          <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
          <Button
            disabled={amount <= 0}
            onClick={async () => {
              await addPreorderPayment(p.id, { amount, methodId })
              setPaying(false)
              toast(t('Payment of {x} recorded', { x: fmtBr(amount) }))
            }}
          >
            {t('Record {x} paid', { x: fmtBr(amount) })}
          </Button>
        </div>
      </Sheet>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title={t('Finish preorder #{n}', { n: p.number })}>
        <div className="flex flex-col gap-3">
          <p className="text-[15px]">
            {left > 0 ? t('The customer pays the rest now: {x}', { x: fmtBr(left) }) : t('Everything is already paid.')}
          </p>
          {left > 0 && <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />}
          <p className="text-[13px] text-muted">{t('This records the sale. Items from your stock come off the shelf.')}</p>
          <Button
            onClick={async () => {
              await completePreorder(p.id, methodId)
              setFinishing(false)
              toast(t('Preorder finished · sale saved'), { label: t('Send receipt'), run: () => setSharing('receipt') })
            }}
          >
            <Check size={20} aria-hidden />
            {t('Finish and save sale')}
          </Button>
        </div>
      </Sheet>

      <Sheet open={cancelling} onClose={() => setCancelling(false)} title={t('Cancel preorder #{n}?', { n: p.number })}>
        <div className="flex flex-col gap-3">
          <Label htmlFor="refund">{t('Money given back')}</Label>
          <MoneyInput id="refund" value={amount} onChange={setAmount} />
          {paid > 0 && <p className="text-[13px] text-muted">{t('They paid {x}. Set 0 if you keep the prepayment.', { x: fmtBr(paid) })}</p>}
          {amount > 0 && <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />}
          <Button
            tone="dark"
            className="!bg-danger"
            onClick={async () => {
              await cancelPreorder(p.id, Math.min(amount, Math.max(0, paid)), methodId)
              setCancelling(false)
              toast(t('Preorder cancelled'))
            }}
          >
            {t('Cancel preorder')}
          </Button>
        </div>
      </Sheet>

      <ShareSheet
        open={sharing !== null}
        onClose={() => setSharing(null)}
        title={sharing === 'ready' ? t('Message {x}', { x: p.customerName }) : t('Send receipt')}
        text={sharing === 'ready' ? readyMessage : preorderText(p, total, paid, app)}
      />
    </Page>
  )
}
