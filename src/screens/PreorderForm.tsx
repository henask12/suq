import { useLiveQuery } from 'dexie-react-hooks'
import { Check, PackagePlus, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ItemPicker, OneOffSheet } from '../components/pickers'
import { Button, Card, Chip, ChipRow, DateField, Label, LoadingPage, MoneyInput, Page, Segmented, TextInput, useUi } from '../components/ui'
import { db, type Fulfilment, type PreorderLine } from '../db/db'
import { savePreorder, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useMethods } from '../lib/data'
import { addDays, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { fmtQty } from '../lib/units'
import { FulfilmentIcon } from './Preorders'

export default function PreorderForm() {
  const { id } = useParams()
  const { t, label } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const methods = useMethods()
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray())
  const existing = useLiveQuery(async () => (id ? ((await db.preorders.get(id)) ?? null) : undefined), [id])

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [customerId, setCustomerId] = useState<string | undefined>()
  const [lines, setLines] = useState<PreorderLine[]>([])
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup')
  const [address, setAddress] = useState('')
  const [fee, setFee] = useState(0)
  const [riderName, setRiderName] = useState('')
  const [riderPhone, setRiderPhone] = useState('')
  const [riderCost, setRiderCost] = useState(0)
  const [due, setDue] = useState<number | undefined>(addDays(startOfDay(Date.now()), 3))
  const [deposit, setDeposit] = useState(0)
  const [depositMethod, setDepositMethod] = useState('pm-cash')
  const [note, setNote] = useState('')
  const [picking, setPicking] = useState(false)
  const [oneOff, setOneOff] = useState(false)
  const loaded = useRef(false)

  useEffect(() => {
    if (existing && !loaded.current) {
      loaded.current = true
      setName(existing.customerName)
      setPhone(existing.phone ?? '')
      setCustomerId(existing.customerId)
      setLines(existing.lines)
      setFulfilment(existing.fulfilment)
      setAddress(existing.address ?? '')
      setFee(existing.deliveryFee ?? 0)
      setRiderName(existing.riderName ?? '')
      setRiderPhone(existing.riderPhone ?? '')
      setRiderCost(existing.riderCost ?? 0)
      setDue(existing.dueDate)
      setNote(existing.note ?? '')
    }
  }, [existing])

  if (existing === null) return <Navigate to="/preorders" replace />
  if (id && !existing) return <LoadingPage back="/preorders" title={t('Preorders')} />

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const itemsTotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0)
  const total = itemsTotal + (fulfilment === 'pickup' ? 0 : fee)
  const valid = name.trim() && lines.length > 0

  const save = async () => {
    if (!valid) return
    const pid = await savePreorder({
      id,
      customerName: name,
      phone,
      customerId,
      lines,
      fulfilment,
      address: fulfilment === 'pickup' ? undefined : address.trim() || undefined,
      deliveryFee: fulfilment === 'pickup' ? undefined : fee || undefined,
      riderName: fulfilment === 'motor' ? riderName.trim() || undefined : undefined,
      riderPhone: fulfilment === 'motor' ? riderPhone.trim() || undefined : undefined,
      riderCost: fulfilment === 'motor' ? riderCost || undefined : undefined,
      dueDate: due,
      note: note.trim() || undefined,
      firstPayment: id ? undefined : { amount: deposit, methodId: depositMethod },
    })
    toast(id ? t('Preorder saved') : t('Preorder added'))
    navigate(`/preorders/${pid}`, { replace: true })
  }

  return (
    <Page
      wide
      back={true}
      title={id ? t('Edit preorder') : t('New preorder')}
      footer={
        <Button onClick={save} disabled={!valid} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save preorder')} · {fmtBr(total)}
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-[15px] font-bold">{t('Customer')}</h2>
            {!!customers?.length && (
              <ChipRow>
                {customers.slice(0, 8).map((c) => (
                  <Chip
                    key={c.id}
                    on={customerId === c.id}
                    onClick={() => {
                      setCustomerId(c.id)
                      setName(c.name)
                      setPhone(c.phone ?? '')
                    }}
                  >
                    {c.name}
                  </Chip>
                ))}
              </ChipRow>
            )}
            <div className="grid grid-cols-2 gap-2">
              <TextInput aria-label={t('Name')} placeholder={t('Name')} value={name} onChange={(e) => { setName(e.target.value); setCustomerId(undefined) }} />
              <TextInput aria-label={t('Phone')} placeholder={t('Phone')} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </Card>

          <Card className="flex flex-col gap-2 p-3.5">
            <h2 className="text-[15px] font-bold">{t('What they ordered')}</h2>
            {lines.map((l, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-rule py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{l.name}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {[l.detail, `${fmtQty(l.qty)} × ${fmtNum(l.unitPrice)}`, l.itemId ? t('from your items') : t('to order in')].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span className="num font-bold">{fmtBr(l.qty * l.unitPrice)}</span>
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
              <Button tone="secondary" size="md" onClick={() => setOneOff(true)} className="!px-2 text-[14px] whitespace-nowrap">
                <PackagePlus size={17} aria-hidden />
                {t('Not in stock')}
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-3.5">
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-[15px] font-bold">{t('How they get it')}</h2>
            <Segmented
              value={fulfilment}
              onChange={setFulfilment}
              options={[
                { value: 'pickup', label: <span className="flex items-center justify-center gap-1.5"><FulfilmentIcon f="pickup" />{t('Pickup')}</span> },
                { value: 'self', label: <span className="flex items-center justify-center gap-1.5"><FulfilmentIcon f="self" />{t('I deliver')}</span> },
                { value: 'motor', label: <span className="flex items-center justify-center gap-1.5"><FulfilmentIcon f="motor" />{t('Motor')}</span> },
              ]}
            />
            {fulfilment !== 'pickup' && (
              <>
                <TextInput aria-label={t('Address or place')} placeholder={t('Address or place, e.g. Bole, near Edna Mall')} value={address} onChange={(e) => setAddress(e.target.value)} />
                <div>
                  <Label htmlFor="fee">{t('Delivery fee the customer pays')}</Label>
                  <MoneyInput id="fee" value={fee} onChange={setFee} />
                </div>
              </>
            )}
            {fulfilment === 'motor' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <TextInput aria-label={t('Rider name')} placeholder={t('Rider name')} value={riderName} onChange={(e) => setRiderName(e.target.value)} />
                  <TextInput aria-label={t('Rider phone')} placeholder={t('Rider phone')} inputMode="tel" value={riderPhone} onChange={(e) => setRiderPhone(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="ridercost">{t('You pay the rider')}</Label>
                  <MoneyInput id="ridercost" value={riderCost} onChange={setRiderCost} />
                </div>
              </>
            )}
            <DateField label={fulfilment === 'pickup' ? t('Ready by') : t('Deliver by')} value={due} onChange={setDue} optional min={startOfDay(Date.now())} />
          </Card>

          {!id && (
            <Card className="flex flex-col gap-3 p-3.5">
              <div>
                <Label htmlFor="deposit">{t('Prepayment now (optional)')}</Label>
                <MoneyInput id="deposit" value={deposit} onChange={setDeposit} />
              </div>
              {deposit > 0 && (
                <Segmented small value={depositMethod} onChange={setDepositMethod} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
              )}
            </Card>
          )}

          <TextInput aria-label={t('Note (optional)')} placeholder={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} />

          <Card className="p-3.5 text-sm">
            <div className="flex justify-between py-0.5"><span>{t('Items')}</span><b className="num">{fmtBr(itemsTotal)}</b></div>
            {fulfilment !== 'pickup' && <div className="flex justify-between py-0.5"><span>{t('Delivery')}</span><b className="num">{fmtBr(fee)}</b></div>}
            <div className="mt-1 flex justify-between border-t border-rule pt-1.5 text-[15px] font-bold"><span>{t('Total')}</span><span className="num">{fmtBr(total)}</span></div>
            {!id && deposit > 0 && <div className="flex justify-between py-0.5 text-muted"><span>{t('Left to pay')}</span><b className="num">{fmtBr(Math.max(0, total - deposit))}</b></div>}
          </Card>
        </div>
      </div>

      <ItemPicker
        open={picking}
        onClose={() => setPicking(false)}
        priceOf={(it) => it.sellPrice}
        priceLabel={t('Price each')}
        allowBeyondStock
        onPick={({ item, variant, qty, price }) =>
          setLines([...lines, { itemId: item.id, variantId: variant.id, name: item.name, detail: variantLabel(variant) || undefined, qty, unitPrice: price }])
        }
      />
      <OneOffSheet
        open={oneOff}
        onClose={() => setOneOff(false)}
        onAdd={(l) => setLines([...lines, { name: l.name, detail: l.detail || undefined, qty: l.qty, unitPrice: l.price, unitCost: l.cost || undefined }])}
      />
    </Page>
  )
}
