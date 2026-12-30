import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, DateField, Label, LoadingPage, MoneyInput, Page, Segmented, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { restock, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useMethods, withStock } from '../lib/data'
import { fmtBr } from '../lib/money'
import { fmtQty, isMeasured, qtyText } from '../lib/units'

export default function Restock() {
  const { id = '' } = useParams()
  const { t, label } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const methods = useMethods()
  const item = useLiveQuery(async () => {
    const it = await db.items.get(id)
    return it ? withStock([it], await db.variants.where('itemId').equals(id).toArray())[0] : null
  }, [id])
  const [colour, setColour] = useState<string | null>(null)
  const [add, setAdd] = useState<Record<string, number>>({})
  const [paid, setPaid] = useState(0)
  const [methodId, setMethodId] = useState('pm-cash')
  const [supplier, setSupplier] = useState('')
  const [expiry, setExpiry] = useState<number | undefined>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (item && colour === null) setColour(item.colours[0] ?? '')
  }, [item, colour])

  if (item === undefined || colour === null) return <LoadingPage back title={t('Restock')} />
  if (item === null) return <Navigate to="/items" replace />

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const measured = isMeasured(item.unit)
  const q = Object.values(add).reduce((s, n) => s + n, 0)
  const onShelf = item.variants.reduce((s, v) => s + Math.max(0, v.stockQty), 0)
  const each = q > 0 ? Math.round(paid / q) : 0
  const avg = q > 0 ? (onShelf > 0 ? Math.round((onShelf * item.buyPrice + paid) / (onShelf + q)) : each) : item.buyPrice
  const rows = item.variants.filter((v) => !item.colours.length || v.colour === colour)
  const colourAdded = (c: string) => item.variants.filter((v) => v.colour === c).reduce((s, v) => s + (add[v.id] ?? 0), 0)

  const save = async () => {
    if (q <= 0 || saving) return
    setSaving(true)
    try {
      await restock({
        itemId: item.id,
        qtyByVariant: add,
        totalPaid: paid,
        methodId,
        supplier,
        expiryDate: expiry,
      })
      toast(t('Added {n} to stock', { n: fmtQty(q) }))
      navigate(`/items/${item.id}`, { replace: true })
    } catch {
      toast(t('Something went wrong. Please try again.'))
      setSaving(false)
    }
  }

  return (
    <Page
      back={`/items/${item.id}`}
      title={t('Restock')}
      footer={
        <Button onClick={save} disabled={q <= 0 || saving} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {q > 0 ? t('Add {n} to stock', { n: fmtQty(q) }) : t('Choose how many you bought')}
        </Button>
      }
    >
      <p className="-mt-2 text-sm text-muted">
        {item.name} · {t('{n} in stock now', { n: qtyText(item.stock, item.unit, t) })} ·{' '}
        {t('buying price {x}', { x: fmtBr(item.buyPrice) })}
      </p>

      {item.colours.length > 0 && (
        <Segmented
          value={colour}
          onChange={setColour}
          options={item.colours.map((c) => ({
            value: c,
            label: colourAdded(c) ? `${c} +${colourAdded(c)}` : c,
          }))}
        />
      )}

      <div className="rounded-[14px] border border-line bg-white px-3">
        {rows.map((v, i) => (
          <div key={v.id} className={`flex h-14 items-center gap-2 ${i < rows.length - 1 ? 'border-b border-rule' : ''}`}>
            <span className="min-w-0 flex-1 text-[15px] font-semibold">
              {item.sizes.length ? `${t('Size')} ${v.size}` : variantLabel(v) || t('Quantity bought')}{' '}
              <span className="text-[12.5px] font-medium text-muted">{t('has {n}', { n: fmtQty(v.stockQty) })}</span>
            </span>
            <Stepper
              value={add[v.id] ?? 0}
              onChange={(n) => setAdd({ ...add, [v.id]: n })}
              label={variantLabel(v) || item.name}
              decimal={measured}
            />
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2.5">
        <Label htmlFor="paid">{t('Total paid')}</Label>
        <div className="ml-auto w-[180px]">
          <MoneyInput id="paid" value={paid} onChange={setPaid} />
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Paid with')}</h2>
        <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
      </div>

      {q > 0 && (
        <div className="rounded-[14px] bg-brand-tint px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#0a3f27]">
          <b className="num text-[15px]">{t('{n} at {x} each', { n: fmtQty(q), x: fmtBr(each) })}</b>
          <br />
          {t('Stock becomes {n}. Buying price becomes {x} (average).', {
            n: fmtQty(item.stock + q),
            x: fmtBr(avg),
          })}
        </div>
      )}

      <TextInput
        aria-label={t('Supplier (optional)')}
        placeholder={t('Supplier, e.g. Merkato wholesaler')}
        value={supplier}
        onChange={(e) => setSupplier(e.target.value)}
      />
      <DateField label={t('Expiry date of this batch (optional)')} value={expiry} onChange={setExpiry} optional />
    </Page>
  )
}
