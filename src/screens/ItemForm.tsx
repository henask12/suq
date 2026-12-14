import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, Check, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Chip, Label, MoneyInput, Page, Segmented, TextInput, useObjectUrl, useUi } from '../components/ui'
import { db, type Unit } from '../db/db'
import { saveItem, variantKey } from '../db/logic'
import { tintFor, useApp } from '../lib/app'
import { useCategories } from '../lib/data'
import { shrinkPhoto } from '../lib/photo'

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
  const [lowest, setLowest] = useState(0)
  const [sizes, setSizes] = useState<string[]>([])
  const [colours, setColours] = useState<string[]>([])
  const [lowAt, setLowAt] = useState(settings.lowStockDefault)
  const [lowTouched, setLowTouched] = useState(false)
  const [stock, setStock] = useState<Record<string, number>>({})
  const [photo, setPhoto] = useState<Blob | null | undefined>(undefined) // undefined = unchanged
  const [saving, setSaving] = useState(false)
  const loaded = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (existing && !loaded.current) {
      loaded.current = true
      setName(existing.name)
      setCategoryId(existing.categoryId)
      setUnit(existing.unit)
      setSell(existing.sellPrice)
      setBuy(existing.buyPrice)
      setLowest(existing.lowestPrice ?? 0)
      setSizes(existing.sizes)
      setColours(existing.colours)
      setLowAt(existing.lowStockAt)
      setLowTouched(true)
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
  if (editing && !existing) return null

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
        lowestPrice: lowest || undefined,
        lowStockAt: Math.max(0, lowAt),
        sizes,
        colours,
        photo,
        openingStock: editing ? undefined : stock,
      })
      toast(editing ? t('Item saved') : t('Item added'))
      navigate(editing ? `/items/${savedId}` : `/items/${savedId}`, { replace: true })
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
          onClick={() => fileRef.current?.click()}
          className="relative flex size-24 flex-none items-center justify-center overflow-hidden rounded-2xl"
          style={{ background: tint, color: ink }}
          aria-label={shownPhoto ? t('Change photo') : t('Add photo')}
        >
          {shownPhoto ? <img src={shownPhoto} alt="" className="size-full object-cover" /> : <Camera size={30} strokeWidth={1.8} aria-hidden />}
        </button>
        <div className="flex flex-col items-start gap-1">
          <button type="button" onClick={() => fileRef.current?.click()} className="h-10 text-[15px] font-semibold text-brand">
            {shownPhoto ? t('Change photo') : t('Take or choose a photo')}
          </button>
          {shownPhoto && (
            <button type="button" onClick={() => setPhoto(null)} className="h-9 text-sm font-semibold text-muted">
              {t('Remove photo')}
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              setPhoto(await shrinkPhoto(f))
            } catch {
              toast(t('That photo could not be opened.'))
            }
          }}
        />
      </div>

      <div>
        <Label htmlFor="name">{t('Name')}</Label>
        <TextInput id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Leather sandals')} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Category')}</h2>
        <div className="flex flex-wrap gap-1.5">
          {cats?.map((c) => (
            <Chip key={c.id} on={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              {label(c)}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Counted in')}</h2>
        <Segmented
          small
          value={unit}
          onChange={setUnit}
          options={[
            { value: 'piece', label: t('Pieces') },
            { value: 'pair', label: t('Pairs') },
            { value: 'set', label: t('Sets') },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <Label htmlFor="sell">{t('Selling price')}</Label>
          <MoneyInput id="sell" value={sell} onChange={setSell} />
        </div>
        <div>
          <Label htmlFor="buy">{t('Buying price')}</Label>
          <MoneyInput id="buy" value={buy} onChange={setBuy} />
        </div>
      </div>
      <div>
        <Label htmlFor="lowest">{t('Lowest price when bargaining (optional)')}</Label>
        <MoneyInput id="lowest" value={lowest} onChange={setLowest} />
      </div>

      <ListEditor
        title={t('Sizes (optional)')}
        hint={t('e.g. 38 or M')}
        values={sizes}
        onChange={setSizes}
        presets={PRESETS}
      />
      <ListEditor title={t('Colours (optional)')} hint={t('e.g. Black')} values={colours} onChange={setColours} />

      {!editing && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-muted">{t('How many do you have now?')}</h2>
          {combos.length === 1 ? (
            <TextInput
              inputMode="numeric"
              aria-label={t('Stock')}
              value={stock[variantKey('', '')] || ''}
              placeholder="0"
              onChange={(e) => setStock({ [variantKey('', '')]: Number.parseInt(e.target.value.replace(/\D/g, ''), 10) || 0 })}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {(colours.length ? colours : ['']).map((c) => (
                <div key={c}>
                  {c && <p className="mb-1.5 text-[13.5px] font-semibold">{c}</p>}
                  <div className="grid grid-cols-4 gap-2">
                    {(sizes.length ? sizes : ['']).map((sz) => {
                      const key = variantKey(sz, c)
                      return (
                        <label key={key} className="flex h-[52px] flex-col justify-center rounded-xl border border-line bg-white px-2.5">
                          <span className="truncate text-[11.5px] font-semibold text-muted">{sz || c}</span>
                          <input
                            inputMode="numeric"
                            aria-label={[sz, c].filter(Boolean).join(' ')}
                            value={stock[key] || ''}
                            placeholder="0"
                            onChange={(e) => setStock({ ...stock, [key]: Number.parseInt(e.target.value.replace(/\D/g, ''), 10) || 0 })}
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
        <input
          id="low"
          inputMode="numeric"
          value={String(lowAt)}
          onChange={(e) => {
            setLowTouched(true)
            setLowAt(Number.parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)
          }}
          className="num h-12 w-16 rounded-xl border border-line bg-white text-center text-lg font-bold outline-none"
        />
      </div>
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
    const parts = text.split(presets ? /[,\s]+/ : /,+/).map((s) => s.trim()).filter(Boolean)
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
            <button key={p.label} type="button" onClick={() => onChange(p.sizes)} className="h-9 rounded-full border border-dashed border-[#c9cfc9] px-3 text-[13px] font-semibold text-muted">
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
