import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Chip, Empty, Label, MoneyInput, Page, Segmented, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { createSale, saveCustomer, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useCart } from '../lib/cart'
import { useMethods } from '../lib/data'
import { fmtBr, fmtNum } from '../lib/money'

export default function Checkout() {
  const { t, label } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const cart = useCart()
  const methods = useMethods()
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray())
  const lookup = useLiveQuery(async () => {
    const [items, variants] = await Promise.all([
      db.items.bulkGet(cart.lines.map((l) => l.itemId)),
      db.variants.bulkGet(cart.lines.map((l) => l.variantId)),
    ])
    return { items, variants }
  }, [cart.lines])

  const [methodId, setMethodId] = useState('')
  const [received, setReceived] = useState(0)
  const [reference, setReference] = useState('')
  const [bank, setBank] = useState('')
  const [who, setWho] = useState('')
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [paidNow, setPaidNow] = useState(0)
  const [paidNowMethod, setPaidNowMethod] = useState('pm-cash')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!methodId && methods?.length) setMethodId(methods[0].id)
  }, [methods, methodId])

  const method = methods?.find((m) => m.id === methodId)
  const lines = useMemo(
    () =>
      cart.lines.map((l, i) => ({ ...l, item: lookup?.items[i], variant: lookup?.variants[i] })).filter((l) => l.item && l.variant),
    [cart.lines, lookup],
  )
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const listTotal = lines.reduce((s, l) => s + l.qty * (l.item?.sellPrice ?? 0), 0)
  const off = listTotal - total
  const change = received - total
  const paymentMethods = (methods ?? []).filter((m) => m.kind !== 'credit')

  if (!lookup) return null
  if (!lines.length) {
    return (
      <Page back="/sell" title={t('Checkout')}>
        <Empty title={t('The cart is empty')}>{t('Go back and tap the items you are selling.')}</Empty>
      </Page>
    )
  }

  const creditReady = method?.kind !== 'credit' || (who && (who !== 'new' || newName.trim()))

  const save = async () => {
    if (!method || !creditReady || saving) return
    setSaving(true)
    try {
      let customerId: string | undefined
      if (method.kind === 'credit') customerId = who === 'new' ? await saveCustomer({ name: newName, phone: newPhone }) : who
      await createSale({
        lines: lines.map((l) => ({ itemId: l.itemId, variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice })),
        methodId: method.id,
        cashReceived: received || undefined,
        reference,
        bankName: bank,
        customerId,
        paidNow,
        paidNowMethodId: paidNowMethod,
      })
      cart.clear()
      toast(t('Sale saved · {x}', { x: fmtBr(total) }))
      navigate('/sell', { replace: true })
    } catch (e) {
      toast(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'))
      setSaving(false)
    }
  }

  const quick = [total, ...[100, 500, 1000].map((r) => Math.ceil(total / (r * 100)) * r * 100)]
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 4)

  return (
    <Page
      back="/sell"
      title={t('Checkout')}
      footer={
        <Button onClick={save} disabled={saving || !creditReady} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save sale')} · {fmtBr(total)}
        </Button>
      }
    >
      <section className="rounded-2xl border border-line bg-white px-3.5 pt-0.5 pb-3">
        {lines.map((l) => {
          const below = !!l.item!.lowestPrice && l.unitPrice < l.item!.lowestPrice
          return (
            <div key={l.variantId} className="border-b border-rule py-3">
              <div className="flex items-baseline gap-2">
                <p className="min-w-0 flex-1 text-[15px] font-semibold">
                  {l.item!.name} <span className="text-[13px] font-medium text-muted">{variantLabel(l.variant!)}</span>
                </p>
                <p className="num text-base font-bold">{fmtBr(l.qty * l.unitPrice)}</p>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="w-[128px]">
                  <MoneyInput
                    value={l.unitPrice}
                    onChange={(v) => cart.setPrice(l.variantId, v)}
                    invalid={below}
                    ariaLabel={t('Agreed price for {x}', { x: l.item!.name })}
                  />
                </div>
                {l.unitPrice !== l.item!.sellPrice && (
                  <span className="text-[12.5px] text-muted">
                    {t('was')} <s>{fmtNum(l.item!.sellPrice)}</s>
                  </span>
                )}
                <span className="flex-1" />
                <Stepper
                  value={l.qty}
                  onChange={(q) => cart.setQty(l.variantId, q)}
                  max={l.variant!.stockQty}
                  label={l.item!.name}
                />
              </div>
              {below && (
                <p className="mt-1.5 text-[12.5px] font-semibold text-warn">
                  {t('Below your lowest price of {x}', { x: fmtBr(l.item!.lowestPrice!) })}
                </p>
              )}
            </div>
          )
        })}
        <div className="flex items-baseline justify-between pt-3">
          <span className="text-[15px] font-semibold">
            {t('Total')}{' '}
            {off > 0 && <span className="text-[12.5px] font-medium text-muted">{t('{x} off listed prices', { x: fmtBr(off) })}</span>}
          </span>
          <span className="num text-[30px] font-bold">{fmtBr(total)}</span>
        </div>
      </section>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('How did they pay?')}</h2>
        <Segmented value={methodId} onChange={setMethodId} options={(methods ?? []).map((m) => ({ value: m.id, label: label(m) }))} />
      </div>

      {method?.kind === 'cash' && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="received">{t('Amount received (optional)')}</Label>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <MoneyInput id="received" value={received} onChange={setReceived} />
            </div>
            <div className={`flex min-w-0 flex-1 flex-col justify-center rounded-[14px] px-3 ${change >= 0 ? 'bg-brand-tint text-brand-dark' : 'bg-warn-tint text-warn'}`}>
              <span className="text-xs font-semibold">{received === 0 ? t('Change due') : change >= 0 ? t('Change due') : t('Still to pay')}</span>
              <span className="num text-xl font-bold">{fmtBr(received === 0 ? 0 : Math.abs(change))}</span>
            </div>
          </div>
          <div className="flex gap-1.5">
            {quick.map((v, i) => (
              <button key={v} type="button" onClick={() => setReceived(v)} className="h-10 flex-1 rounded-xl border border-line bg-white text-[13.5px] font-semibold">
                {i === 0 ? t('Exact') : fmtNum(v)}
              </button>
            ))}
          </div>
        </div>
      )}

      {method?.kind === 'bank' && (method.banks?.length ?? 0) > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-muted">{t('Which bank? (optional)')}</h2>
          <div className="flex flex-wrap gap-1.5">
            {method.banks!.map((b) => (
              <Chip key={b} on={bank === b} onClick={() => setBank(bank === b ? '' : b)}>
                {b === 'Other' ? t('Other') : b}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {(method?.kind === 'mobile' || method?.kind === 'bank') && (
        <div>
          <Label htmlFor="ref">{method.kind === 'mobile' ? t('Transaction number (optional)') : t('Bank transfer reference (optional)')}</Label>
          <TextInput id="ref" value={reference} onChange={(e) => setReference(e.target.value)} autoCapitalize="characters" className="tracking-wide" />
          <p className="mt-2 text-[13px] text-muted">{t('Check the payment message shows {x} before saving.', { x: fmtBr(total) })}</p>
        </div>
      )}

      {method?.kind === 'credit' && (
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="mb-2 text-sm font-semibold text-muted">{t('Who is buying on credit?')}</h2>
            <div className="flex flex-wrap gap-1.5">
              {customers?.map((c) => (
                <Chip key={c.id} on={who === c.id} onClick={() => setWho(c.id)}>
                  {c.name}
                </Chip>
              ))}
              <Chip on={who === 'new'} onClick={() => setWho('new')}>
                + {t('New person')}
              </Chip>
            </div>
          </div>
          {who === 'new' && (
            <div className="grid grid-cols-2 gap-2">
              <TextInput aria-label={t('Name')} placeholder={t('Name')} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
              <TextInput aria-label={t('Phone (optional)')} placeholder={t('Phone (optional)')} inputMode="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
            </div>
          )}
          <div>
            <Label htmlFor="paidnow">{t('Paying now (optional)')}</Label>
            <MoneyInput id="paidnow" value={paidNow} onChange={setPaidNow} />
          </div>
          {paidNow > 0 && (
            <Segmented
              small
              value={paidNowMethod}
              onChange={setPaidNowMethod}
              options={paymentMethods.map((m) => ({ value: m.id, label: label(m) }))}
            />
          )}
          <p className="rounded-xl bg-warn-tint px-3 py-2.5 text-[13.5px] leading-snug text-warn-ink">
            {who
              ? t('{x} will be added to what {name} owes.', {
                  x: fmtBr(Math.max(0, total - paidNow)),
                  name: who === 'new' ? newName.trim() || t('the new person') : (customers?.find((c) => c.id === who)?.name ?? ''),
                })
              : t('Choose who is buying on credit')}
          </p>
        </div>
      )}
    </Page>
  )
}
