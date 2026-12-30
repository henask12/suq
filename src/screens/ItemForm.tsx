import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Check, ImagePlus, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { NewCategorySheet } from '../components/pickers'
import { Button, Chip, ChipRow, DateField, Label, LoadingPage, MoneyInput, Page, TextInput, useObjectUrl, useUi } from '../components/ui'
import { db, type Unit } from '../db/db'
import { saveItem, variantKey } from '../db/logic'
import { tintFor, useApp } from '../lib/app'
import { useCategories } from '../lib/data'
import { fmtBr } from '../lib/money'
import { shrinkPhoto } from '../lib/photo'
import { UNITS, fmtQty, isMeasured, parseQty, perUnit, unitName } from '../lib/units'

const PRESETS: { label: string; sizes: string[] }[] = [
  { label: '36–41', sizes: ['36', '37', '38', '39', '40', '41'] },
  { label: '39–44', sizes: ['39', '40', '41', '42', '43', '44'] },
  { label: 'S–XL', sizes: ['S', 'M', 'L', 'XL'] },
  { label: 'XS–XXL', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] },
]

export default function ItemForm() {
  const { id } = useParams()
  const editing = !!id
  const { t, label, settings } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const cats = useCategories('item')
  const existing = useLiveQuery(async () => (id ? ((await db.items.get(id)) ?? null) : undefined), [id])

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [unit, setUnit] = useState<Unit>('piece')
  const [sell, setSell] = useState(0)
  const [buy, setBuy] = useState(0)
  const [transport, setTransport] = useState(0)
  const [delivery, setDelivery] = useState(0)
  const [lowest, setLowest] = useState(0)
  const [sizes, setSizes] = useState<string[]>([])
  const [colours, setColours] = useState<string[]>([])
  const [lowAt, setLowAt] = useState(settings.lowStockDefault)
  const [lowTouched, setLowTouched] = useState(false)
  const [stock, setStock] = useState<Record<string, number>>({})
  const [photo, setPhoto] = useState<Blob | null | undefined>(undefined) // undefined = unchanged
  const [expiry, setExpiry] = useState<number | undefined>()
  const [addingCat, setAddingCat] = useState(false)
  const [saving, setSaving] = useState(false)
  const loaded = useRef(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      setPhoto(await shrinkPhoto(f))
    } catch {
      toast(t('That photo could not be opened.'))
    }
  }

  useEffect(() => {
    if (existing && !loaded.current) {
      loaded.current = true
      setName(existing.name)
      setCategoryId(existing.categoryId)
      setUnit(existing.unit)
      setSell(existing.sellPrice)
      setBuy(existing.buyPrice)
      setTransport(existing.transportPrice ?? 0)
      setDelivery(existing.deliveryPrice ?? 0)
      setLowest(existing.lowestPrice ?? 0)
      setSizes(existing.sizes)
      setColours(existing.colours)
      setLowAt(existing.lowStockAt)
      setLowTouched(true)
      setExpiry(existing.expiryDate)
    }
  }, [existing])

  useEffect(() => {
    if (!categoryId && cats?.length && !editing) setCategoryId(cats[0].id)
  }, [cats, categoryId, editing])

  // Items with sizes warn per size, so the default threshold is lower.
  useEffect(() => {
    if (!lowTouched) setLowAt(sizes.length || colours.length ? 1 : settings.lowStockDefault)
  }, [sizes.length, colours.length, lowTouched, settings.lowStockDefault])

  const shownPhoto = useObjectUrl(photo === undefined ? existing?.photo : (photo ?? undefined))

  if (existing === null) return <Navigate to="/items" replace />
  if (editing && !existing) return <LoadingPage back="/items" title={t('Edit item')} />

  const measured = isMeasured(unit)
  const per = measured ? ` ${perUnit(unit, t)}` : ''
  const combos: [string, string][] = []
  for (const s of sizes.length ? sizes : ['']) for (const c of colours.length ? colours : ['']) combos.push([s, c])
  const valid = name.trim() && categoryId && sell > 0

  const save = async () => {
    if (!valid || saving) return
    setSaving(true)
    try {
      const savedId = await saveItem({
        id,
        name,
        categoryId,
        unit,
        sellPrice: sell,
        buyPrice: buy,
        transportPrice: transport || undefined,
        deliveryPrice: delivery || undefined,
        lowestPrice: lowest || undefined,
        lowStockAt: Math.max(0, lowAt),
        sizes: measured ? [] : sizes,
        colours,
        photo,
        expiryDate: expiry ?? null,
        openingStock: editing ? undefined : stock,
      })
      toast(editing ? t('Item saved') : t('Item added'))
      navigate(editing ? `/items/${savedId}` : `/items/${savedId}`, {
        replace: true,
      })
    } catch {
      toast(t('Something went wrong. Please try again.'))
      setSaving(false)
    }
  }

  const [tint, ink] = tintFor(categoryId)

  return (
    <Page
      back={true}
      title={editing ? t('Edit item') : t('Add item')}
      footer={
        <Button onClick={save} disabled={!valid || saving} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {editing ? t('Save changes') : t('Add item')}
        </Button>
      }
    >
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          className="relative flex size-24 flex-none items-center justify-center overflow-hidden rounded-2xl"
          style={{ background: tint, color: ink }}
          aria-label={shownPhoto ? t('Change photo') : t('Add photo')}
        >
          {shownPhoto ? (
            <img src={shownPhoto} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus size={30} strokeWidth={1.8} aria-hidden />
          )}
        </button>
        <div className="flex min-w-0 flex-col items-start gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[14px] font-semibold pointer-coarse:flex"
            >
              <Camera size={17} aria-hidden />
              {t('Take photo')}
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[14px] font-semibold"
            >
              <Upload size={17} aria-hidden />
              {t('Upload photo')}
            </button>
          </div>
          {shownPhoto && (
            <button type="button" onClick={() => setPhoto(null)} className="flex h-11 items-center text-sm font-semibold text-muted">
              {t('Remove photo')}
            </button>
          )}
        </div>
        {/* The camera opens straight away; the other one lets her pick from the gallery or files. */}
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pickPhoto} />
        <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
      </div>

      <div>
        <Label htmlFor="name">{t('Name')}</Label>
        <TextInput id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Leather sandals')} />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-muted">{t('Category')}</h2>
          <button type="button" onClick={() => setAddingCat(true)} className="h-8 text-[13.5px] font-semibold text-brand">
            + {t('New category')}
          </button>
        </div>
        <ChipRow>
          {cats?.map((c) => (
            <Chip key={c.id} on={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              {label(c)}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Sold by')}</h2>
        <ChipRow>
          {UNITS.map((u) => (
            <Chip key={u} on={unit === u} onClick={() => setUnit(u)}>
              {unitName(u, t)}
            </Chip>
          ))}
        </ChipRow>
        {measured && <p className="mt-2 text-[12.5px] text-muted">{t('You can sell part amounts, like 0.5 or 1.25.')}</p>}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label htmlFor="sell">{t('Selling price') + per}</Label>
          <MoneyInput id="sell" value={sell} onChange={setSell} />
        </div>
        <div>
          <Label htmlFor="buy">{t('Buying price') + per}</Label>
          <MoneyInput id="buy" value={buy} onChange={setBuy} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label htmlFor="transport">{t('Transport') + per}</Label>
          <MoneyInput id="transport" value={transport} onChange={setTransport} />
        </div>
        <div>
          <Label htmlFor="delivery">{t('Delivery') + per}</Label>
          <MoneyInput id="delivery" value={delivery} onChange={setDelivery} />
        </div>
      </div>
      <p className="-mt-2 text-[12.5px] leading-snug text-muted">
        {t('Transport and delivery are added to the buying price, so profit includes getting the goods here.')}
      </p>
      {(buy > 0 || transport > 0 || delivery > 0) && (
        <p className="text-[13px] leading-snug text-muted">
          {t('Cost of one item')}: <b className="num text-ink">{fmtBr(buy + transport + delivery)}</b>
          {sell > 0 && (
            <>
              {' · '}
              {t('Profit')}: <b className="num text-ink">{fmtBr(sell - buy - transport - delivery)}</b>
            </>
          )}
        </p>
      )}
      <div>
        <Label htmlFor="lowest">{t('Lowest price when bargaining (optional)')}</Label>
        <MoneyInput id="lowest" value={lowest} onChange={setLowest} />
      </div>

      {!measured && (
        <ListEditor title={t('Sizes (optional)')} hint={t('e.g. 38 or M')} values={sizes} onChange={setSizes} presets={PRESETS} />
      )}
      <ListEditor title={t('Colours (optional)')} hint={t('e.g. Black')} values={colours} onChange={setColours} />

      <div>
        <DateField label={t('Expiry date (optional)')} value={expiry} onChange={setExpiry} optional />
        <p className="mt-1.5 text-[12.5px] text-muted">{t('For cosmetics, food or medicine. You get a warning before it expires.')}</p>
      </div>

      {!editing && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-muted">{t('How many do you have now?')}</h2>
          {combos.length === 1 ? (
            <QtyBox
              decimal={measured}
              label={t('Stock')}
              value={stock[variantKey('', '')] ?? 0}
              onChange={(n) => setStock({ [variantKey('', '')]: n })}
              className="h-[52px] w-full rounded-[14px] border border-line bg-white px-3.5 text-[16px] outline-none focus:border-ink"
            />
          ) : (
            <div className="flex flex-col gap-3">
              {(colours.length ? colours : ['']).map((c) => (
                <div key={c}>
                  {c && <p className="mb-1.5 text-[13.5px] font-semibold">{c}</p>}
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {(sizes.length && !measured ? sizes : ['']).map((sz) => {
                      const key = variantKey(sz, c)
                      return (
                        <label key={key} className="flex h-[52px] flex-col justify-center rounded-xl border border-line bg-white px-2.5">
                          <span className="truncate text-[11.5px] font-semibold text-muted">{sz || c}</span>
                          <QtyBox
                            decimal={measured}
                            label={[sz, c].filter(Boolean).join(' ')}
                            value={stock[key] ?? 0}
                            onChange={(n) => setStock({ ...stock, [key]: n })}
                            className="num w-full bg-transparent text-lg leading-tight font-bold outline-none"
                          />
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {editing && <p className="text-[13px] text-muted">{t('To change how many you have, use Restock or Adjust stock on the item.')}</p>}

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="low" className="text-sm font-semibold text-muted">
          {sizes.length || colours.length ? t('Warn me when a size has this many or fewer') : t('Warn me when stock is this many or fewer')}
        </label>
        <QtyBox
          id="low"
          decimal={measured}
          label={t('Low stock warning')}
          value={lowAt}
          onChange={(n) => {
            setLowTouched(true)
            setLowAt(n)
          }}
          className="num h-12 w-16 rounded-xl border border-line bg-white text-center text-lg font-bold outline-none"
        />
      </div>
      <NewCategorySheet open={addingCat} onClose={() => setAddingCat(false)} kind="item" onAdded={setCategoryId} />
    </Page>
  )
}

function ListEditor({
  title,
  hint,
  values,
  onChange,
  presets,
}: {
  title: string
  hint: string
  values: string[]
  onChange: (v: string[]) => void
  presets?: { label: string; sizes: string[] }[]
}) {
  const { t } = useApp()
  const [text, setText] = useState('')
  const add = () => {
    const parts = text
      .split(presets ? /[,\s]+/ : /,+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return
    onChange([...values, ...parts.filter((p) => !values.some((v) => v.toLowerCase() === p.toLowerCase()))])
    setText('')
  }
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-muted">{title}</h2>
      {values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span key={v} className="flex h-9 items-center gap-1 rounded-full bg-night pr-1 pl-3.5 text-[13.5px] font-semibold text-white">
              {v}
              <button
                type="button"
                aria-label={t('Remove {x}', { x: v })}
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="flex size-7 items-center justify-center rounded-full"
              >
                <X size={14} strokeWidth={2.6} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <TextInput
          aria-label={title}
          value={text}
          placeholder={hint}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <Button tone="secondary" size="md" onClick={add} className="h-[52px] flex-none">
          {t('Add')}
        </Button>
      </div>
      {presets && values.length === 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onChange(p.sizes)}
              className="h-9 rounded-full border border-dashed border-[#c9cfc9] px-3 text-[13px] font-semibold text-muted"
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** A number box that also takes part amounts (2.5) for kg, litres and metres. */
function QtyBox({
  value,
  onChange,
  decimal,
  label,
  className,
  id,
}: {
  value: number
  onChange: (n: number) => void
  decimal: boolean
  label: string
  className: string
  id?: string
}) {
  const [text, setText] = useState(value ? fmtQty(value) : '')
  useEffect(() => {
    if (parseQty(text) !== value) setText(value ? fmtQty(value) : '')
    // Only follow changes made from outside this box.
  }, [value])
  return (
    <input
      id={id}
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      placeholder="0"
      value={text}
      onChange={(e) => {
        const raw = decimal ? e.target.value.replace(/[^0-9.,]/g, '') : e.target.value.replace(/\D/g, '')
        setText(raw)
        onChange(decimal ? parseQty(raw) : Number.parseInt(raw, 10) || 0)
      }}
      className={className}
    />
  )
}
