import { Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button, Card, Label, LoadingPage, MoneyInput, Page, Segmented, Sheet, TextInput, useUi } from '../components/ui'
import { recordCreditPayment, saveCustomer } from '../db/logic'
import { useApp } from '../lib/app'
import { useBalances, useMethods } from '../lib/data'
import { fmtQty } from '../lib/units'
import { fmtBr } from '../lib/money'

export default function CustomerDetail() {
  const { id = '' } = useParams()
  const { t, label, date } = useApp()
  const { toast } = useUi()
  const balances = useBalances()
  const methods = useMethods()
  const b = balances?.find((x) => x.customer.id === id)
  const [amount, setAmount] = useState(0)
  const [methodId, setMethodId] = useState('pm-cash')
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  useEffect(() => {
    if (b && amount === 0 && b.owed > 0) setAmount(b.owed)
    // only when the person first loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.customer.id])

  if (!balances) return <LoadingPage back="/credit" title={t('Owed to you')} />
  if (!b) return <Navigate to="/credit" replace />

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const pay = Math.min(amount, Math.max(0, b.owed))
  const history = [
    ...b.sales.map((s) => ({ ts: s.createdAt, kind: 'sale' as const, s })),
    ...b.payments.map((p) => ({ ts: p.date, kind: 'pay' as const, p })),
  ].sort((x, y) => y.ts - x.ts)

  const record = async () => {
    if (pay <= 0) return
    await recordCreditPayment({ customerId: id, amount: pay, methodId })
    toast(t('Payment of {x} recorded', { x: fmtBr(pay) }))
    setAmount(Math.max(0, b.owed - pay))
  }

  return (
    <Page
      back="/credit"
      title={b.customer.name}
      actions={
        <button
          type="button"
          onClick={() => {
            setName(b.customer.name)
            setPhone(b.customer.phone ?? '')
            setEditing(true)
          }}
          className="flex h-11 items-center px-1 text-[14.5px] font-semibold text-brand"
        >
          {t('Edit')}
        </button>
      }
    >
      <section className="rounded-2xl bg-night px-4 py-3.5 text-white">
        <p className="text-[13px] text-night-muted">{b.owed > 0 ? t('Owes you') : t('Nothing owed')}</p>
        <p className="num mt-1 text-[34px] leading-none font-bold">{fmtBr(Math.max(0, b.owed))}</p>
        <p className="mt-2 text-[12.5px] text-night-muted">
          {t('Bought {x} on credit, paid {y}', { x: fmtBr(b.sold), y: fmtBr(b.paid) })}
        </p>
      </section>

      {b.customer.phone && (
        <a href={`tel:${b.customer.phone}`} className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-line bg-white text-[15px] font-semibold">
          <Phone size={18} aria-hidden />
          {t('Call {x}', { x: b.customer.phone })}
        </a>
      )}

      {b.owed > 0 && (
        <Card className="flex flex-col gap-3 p-3.5">
          <h2 className="text-[15px] font-bold">{t('Record a payment')}</h2>
          <div>
            <Label htmlFor="pay">{t('Amount paid')}</Label>
            <MoneyInput id="pay" value={amount} onChange={setAmount} />
          </div>
          <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
          <Button size="md" onClick={record} disabled={pay <= 0}>
            {pay > 0 ? t('Record {x} paid', { x: fmtBr(pay) }) : t('Record a payment')}
          </Button>
          <p className="-mt-1 text-center text-[12.5px] text-muted">
            {b.owed - pay > 0 ? t('{x} still owed after this', { x: fmtBr(b.owed - pay) }) : t('Fully paid after this')}
          </p>
        </Card>
      )}

      {history.length > 0 && (
        <Card className="px-3.5 pt-3 pb-0.5">
          <h2 className="text-[15px] font-bold">{t('History')}</h2>
          {history.map((h, i) => {
            const cls = `flex items-center gap-3 py-2.5 ${i < history.length - 1 ? 'border-b border-rule' : ''}`
            return h.kind === 'sale' ? (
              <Link key={h.s.id} to={`/sales/${h.s.id}`} className={cls}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{h.s.lines.map((l) => (l.qty !== 1 ? `${l.name} ×${fmtQty(l.qty)}` : l.name)).join(', ')}</span>
                  <span className="block text-xs text-muted">{t('Sale on {d}', { d: date(h.ts) })}</span>
                </span>
                <span className="num font-bold">{fmtBr(h.s.total)}</span>
              </Link>
            ) : (
              <div key={h.p.id} className={cls}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{t('Paid by {m}', { m: label(methods?.find((m) => m.id === h.p.methodId)) || t('Cash') })}</span>
                  <span className="block text-xs text-muted">{date(h.ts)}</span>
                </span>
                <span className="num font-bold text-brand">− {fmtBr(h.p.amount)}</span>
              </div>
            )
          })}
        </Card>
      )}

      <Sheet open={editing} onClose={() => setEditing(false)} title={t('Edit person')}>
        <div className="flex flex-col gap-3">
          <TextInput aria-label={t('Name')} placeholder={t('Name')} value={name} onChange={(e) => setName(e.target.value)} />
          <TextInput aria-label={t('Phone (optional)')} placeholder={t('Phone (optional)')} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Button
            disabled={!name.trim()}
            onClick={async () => {
              await saveCustomer({ id, name, phone, note: b.customer.note })
              setEditing(false)
            }}
          >
            {t('Save')}
          </Button>
        </div>
      </Sheet>
    </Page>
  )
}
