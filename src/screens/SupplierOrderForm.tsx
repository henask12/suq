import { useLiveQuery } from 'dexie-react-hooks'
import { Check, PackagePlus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ItemPicker } from '../components/pickers'
import { Button, Card, Chip, ChipRow, DateField, Label, MoneyInput, Page, Segmented, Sheet, Stepper, TextInput, useUi } from '../components/ui'
import { db, type SupplierOrderLine, type Unit } from '../db/db'
import { saveSupplierOrder, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useCategories, useMethods, useStockedItems } from '../lib/data'
import { addDays, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { UNITS, fmtQty, isMeasured, unitName } from '../lib/units'

export default function SupplierOrderForm() {
  const { t, label } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const methods = useMethods()
  const items = useStockedItems()
  const past = useLiveQuery(async () => {
    const all = await db.supplierOrders.toArray()
    return [...new Map(all.map((o) => [o.supplier.toLowerCase(), { supplier: o.supplier, phone: o.phone }])).values()].slice(0, 6)
  })

  const [supplier, setSupplier] = useState('')
  const [phone, setPhone] = useState('')
  const [lines, setLines] = useState<SupplierOrderLine[]>([])
  const [expected, setExpected] = useState<number | undefined>(addDays(startOfDay(Date.now()), 2))
  const [paid, setPaid] = useState(0)
  const [methodId, setMethodId] = useState('pm-cash')
  const [note, setNote] = useState('')
  const [picking, setPicking] = useState(false)
  const [adding, setAdding] = useState(false)
  const prefilled = useRef(false)

  // "Order these" from Items: start with everything that is running low.
  useEffect(() => {
    if (prefilled.current || !items || params.get('low') !== '1') return
    prefilled.current = true
    const low: SupplierOrderLine[] = []
    for (const it of items)
      for (const v of it.lowVariants)
        low.push({ itemId: it.id, variantId: v.id, name: it.name, detail: variantLabel(v) || undefined, qty: Math.max(1, it.lowStockAt * 2 - v.stockQty), unitCost: it.buyPrice })
    setLines(low)
  }, [items, params])

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const total = lines.reduce((s, l) => s + Math.round(l.qty * l.unitCost), 0)
  const valid = supplier.trim() && lines.length > 0

  const save = async () => {
    if (!valid) return
    const id = await saveSupplierOrder({ supplier, phone, lines, paid, methodId, expectedAt: expected, note: note.trim() || undefined })
    toast(t('Order saved'))
    navigate(`/orders/${id}`, { replace: true })
  }

  return (
    <Page
      wide
      back={true}
      title={t('New stock order')}
      footer={
        <Button onClick={save} disabled={!valid} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save order')} · {fmtBr(total)}
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-[15px] font-bold">{t('Supplier')}</h2>
            {!!past?.length && (
              <ChipRow>
                {past.map((x) => (
                  <Chip key={x.supplier} on={supplier === x.supplier} onClick={() => { setSupplier(x.supplier); setPhone(x.phone ?? '') }}>
                    {x.supplier}
                  </Chip>
                ))}
              </ChipRow>
            )}
            <div className="grid grid-cols-2 gap-2">
              <TextInput aria-label={t('Supplier')} placeholder={t('e.g. Merkato wholesaler')} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
              <TextInput aria-label={t('Phone')} placeholder={t('Phone')} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </Card>

          <Card className="flex flex-col gap-2 p-3.5">
            <h2 className="text-[15px] font-bold">{t('What you ordered')}</h2>
            {lines.map((l, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-rule py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{l.name}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {[l.detail, l.itemId ? '' : t('new product'), `${t('cost')} ${fmtNum(l.unitCost)}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Stepper
                  value={l.qty}
                  onChange={(q) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: q } : x)))}
                  min={0}
                  decimal={isMeasured(l.unit ?? items?.find((it) => it.id === l.itemId)?.unit)}
                  label={l.name}
                />
                <button type="button" aria-label={t('Remove {x}', { x: l.name })} onClick={() => setLines(lines.filter((_, j) => j !== i))} className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-ground">
                  <X size={16} aria-hidden />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button tone="secondary" size="md" onClick={() => setPicking(true)} className="!px-2 text-[14px] whitespace-nowrap">
                <Plus size={17} aria-hidden />
                {t('From my items')}
              </Button>
              <Button tone="secondary" size="md" onClick={() => setAdding(true)} className="!px-2 text-[14px] whitespace-nowrap">
                <PackagePlus size={17} aria-hidden />
                {t('New product')}
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-3.5">
          <DateField label={t('Expected to arrive')} value={expected} onChange={setExpected} optional />
          <Card className="flex flex-col gap-3 p-3.5">
            <div>
              <Label htmlFor="paid">{t('Paid so far (for your records)')}</Label>
              <MoneyInput id="paid" value={paid} onChange={setPaid} />
            </div>
            <Segmented small value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
            <p className="text-[12.5px] text-muted">{t('The cost counts as stock spending on the day the goods arrive.')}</p>
          </Card>
          <TextInput aria-label={t('Note (optional)')} placeholder={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} />
          <Card className="flex justify-between p-3.5 text-[15px] font-bold">
            <span>{t('Order total')}</span>
            <span className="num">{fmtBr(total)}</span>
          </Card>
        </div>
      </div>

      <ItemPicker
        open={picking}
        onClose={() => setPicking(false)}
        priceOf={(it) => it.buyPrice}
        priceLabel={t('Cost each')}
        allowBeyondStock
        onPick={({ item, variant, qty, price }) =>
          setLines([...lines, { itemId: item.id, variantId: variant.id, name: item.name, detail: variantLabel(variant) || undefined, qty, unitCost: price }])
        }
      />
      <NewProductSheet open={adding} onClose={() => setAdding(false)} onAdd={(l) => setLines([...lines, l])} />
    </Page>
  )
}

function NewProductSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (l: SupplierOrderLine) => void }) {
  const { t, label } = useApp()
  const cats = useCategories('item')
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [unit, setUnit] = useState<Unit>('piece')
  const [qty, setQty] = useState(1)
  const [cost, setCost] = useState(0)
  const [sell, setSell] = useState(0)
  useEffect(() => {
    if (!categoryId && cats?.length) setCategoryId(cats[0].id)
  }, [cats, categoryId])
  return (
    <Sheet open={open} onClose={onClose} title={t('New product')}>
      <div className="flex flex-col gap-3">
        <TextInput aria-label={t('Name')} placeholder={t('Name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <ChipRow>
          {cats?.map((c) => (
            <Chip key={c.id} on={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              {label(c)}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow>
          {UNITS.map((u) => (
            <Chip key={u} on={unit === u} onClick={() => setUnit(u)}>
              {unitName(u, t)}
            </Chip>
          ))}
        </ChipRow>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-muted">{t('Quantity')}</span>
          <Stepper value={qty} onChange={setQty} min={isMeasured(unit) ? 0.1 : 1} decimal={isMeasured(unit)} label={name || t('item')} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <Label htmlFor="np-cost">{t('Cost each')}</Label>
            <MoneyInput id="np-cost" value={cost} onChange={setCost} />
          </div>
          <div>
            <Label htmlFor="np-sell">{t('You will sell at')}</Label>
            <MoneyInput id="np-sell" value={sell} onChange={setSell} />
          </div>
        </div>
        <p className="text-[12.5px] text-muted">{t('When the order arrives, it is added to your items with this stock.')} {fmtQty(qty)} {unitName(unit, t)}.</p>
        <Button
          disabled={!name.trim() || qty <= 0}
          onClick={() => {
            onAdd({ name: name.trim(), qty, unitCost: cost, sellPrice: sell, categoryId, unit })
            setName('')
            setQty(1)
            setCost(0)
            setSell(0)
            onClose()
          }}
        >
          {t('Add')}
        </Button>
      </div>
    </Sheet>
  )
}
