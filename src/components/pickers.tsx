import { Copy, Search, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Variant } from '../db/db'
import { addCategory, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useStockedItems, type StockedItem } from '../lib/data'
import { fmtBr } from '../lib/money'
import { sendOnTelegram, shareText } from '../lib/share'
import { isMeasured, qtyText } from '../lib/units'
import { Button, Chip, ChipRow, Label, MoneyInput, Sheet, Stepper, TextInput, Thumb, useUi } from './ui'

export interface PickedLine {
  item: StockedItem
  variant: Variant
  qty: number
  price: number
}

/** Choose one of her items, its size or colour, how many and at what price. */
export function ItemPicker({
  open,
  onClose,
  onPick,
  priceOf,
  priceLabel,
  allowBeyondStock = false,
}: {
  open: boolean
  onClose: () => void
  onPick: (l: PickedLine) => void
  priceOf: (it: StockedItem) => number
  priceLabel: string
  allowBeyondStock?: boolean
}) {
  const { t } = useApp()
  const items = useStockedItems()
  const [q, setQ] = useState('')
  const [item, setItem] = useState<StockedItem | null>(null)
  const [variantId, setVariantId] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState(0)

  const shown = useMemo(() => {
    const w = q.trim().toLowerCase()
    return (items ?? []).filter((i) => !w || i.name.toLowerCase().includes(w))
  }, [items, q])

  const close = () => {
    setItem(null)
    setQ('')
    onClose()
  }
  const choose = (it: StockedItem) => {
    setItem(it)
    setVariantId(it.variants[0]?.id ?? '')
    setQty(1)
    setPrice(priceOf(it))
  }
  const variant = item?.variants.find((v) => v.id === variantId)

  return (
    <Sheet open={open} onClose={close} title={item ? item.name : t('Choose an item')}>
      {!item ? (
        <div className="flex flex-col gap-3">
          <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-white px-3.5 text-muted">
            <Search size={18} aria-hidden />
            <span className="sr-only">{t('Search items')}</span>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search items')} className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none" />
          </label>
          <div className="max-h-[55dvh] overflow-y-auto rounded-2xl border border-line">
            {shown.map((it, i) => (
              <button
                key={it.id}
                type="button"
                onClick={() => choose(it)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-ground ${i < shown.length - 1 ? 'border-b border-rule' : ''}`}
              >
                <Thumb item={it} size={40} rounded={10} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{it.name}</span>
                  <span className="block text-[12.5px] text-muted">{fmtBr(priceOf(it))}</span>
                </span>
                <span className="text-[13px] font-semibold text-muted">{qtyText(it.stock, it.unit, t)}</span>
              </button>
            ))}
            {shown.length === 0 && <p className="p-4 text-center text-sm text-muted">{t('Nothing matches')}</p>}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {item.variants.length > 1 && (
            <ChipRow>
              {item.variants.map((v) => (
                <Chip key={v.id} on={v.id === variantId} onClick={() => setVariantId(v.id)}>
                  {variantLabel(v)} · {v.stockQty}
                </Chip>
              ))}
            </ChipRow>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-muted">{t('Quantity')}</span>
            <Stepper
              value={qty}
              onChange={setQty}
              min={isMeasured(item.unit) ? 0.1 : 1}
              max={allowBeyondStock ? Infinity : Math.max(1, variant?.stockQty ?? 1)}
              decimal={isMeasured(item.unit)}
              label={item.name}
            />
          </div>
          <div>
            <Label htmlFor="pick-price">{priceLabel}</Label>
            <MoneyInput id="pick-price" value={price} onChange={setPrice} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button tone="secondary" size="md" onClick={() => setItem(null)}>
              {t('Back')}
            </Button>
            <Button
              size="md"
              disabled={!variant || qty <= 0}
              onClick={() => {
                if (!variant) return
                onPick({ item, variant, qty, price })
                close()
              }}
            >
              {t('Add')}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** Send a receipt or message: Telegram first, or any other app on the phone. */
export function ShareSheet({ open, onClose, title, text }: { open: boolean; onClose: () => void; title: string; text: string }) {
  const { t } = useApp()
  const { toast } = useUi()
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-3">
        <pre className="max-h-[40dvh] overflow-auto rounded-xl bg-ground p-3 font-sans text-[13.5px] leading-relaxed whitespace-pre-wrap">{text}</pre>
        <Button
          onClick={() => {
            sendOnTelegram(text)
            onClose()
          }}
          className="!bg-[#229ED9]"
        >
          <Send size={18} aria-hidden />
          {t('Send on Telegram')}
        </Button>
        <Button
          tone="secondary"
          size="md"
          onClick={async () => {
            const r = await shareText(text)
            if (r === 'copied') toast(t('Copied. Paste it in any chat.'))
            if (r !== 'cancelled') onClose()
          }}
        >
          <Copy size={18} aria-hidden />
          {t('Other apps or copy')}
        </Button>
      </div>
    </Sheet>
  )
}

/** A short free-text field that lives in a sheet, e.g. a one-off item. */
export function OneOffSheet({
  open,
  onClose,
  onAdd,
  withCost = true,
}: {
  open: boolean
  onClose: () => void
  onAdd: (l: { name: string; detail: string; qty: number; price: number; cost: number }) => void
  withCost?: boolean
}) {
  const { t } = useApp()
  const [name, setName] = useState('')
  const [detail, setDetail] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState(0)
  const [cost, setCost] = useState(0)
  const reset = () => {
    setName('')
    setDetail('')
    setQty(1)
    setPrice(0)
    setCost(0)
  }
  return (
    <Sheet
      open={open}
      onClose={() => {
        reset()
        onClose()
      }}
      title={t('Something not in your items')}
    >
      <div className="flex flex-col gap-3">
        <TextInput aria-label={t('Name')} placeholder={t('What is it?')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <TextInput aria-label={t('Details (optional)')} placeholder={t('Size, colour or other details (optional)')} value={detail} onChange={(e) => setDetail(e.target.value)} />
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-muted">{t('Quantity')}</span>
          <Stepper value={qty} onChange={setQty} min={1} label={name || t('item')} />
        </div>
        <div className={`grid gap-2.5 ${withCost ? 'grid-cols-2' : ''}`}>
          <div>
            <Label htmlFor="oo-price">{t('Price each')}</Label>
            <MoneyInput id="oo-price" value={price} onChange={setPrice} />
          </div>
          {withCost && (
            <div>
              <Label htmlFor="oo-cost">{t('It costs you (optional)')}</Label>
              <MoneyInput id="oo-cost" value={cost} onChange={setCost} />
            </div>
          )}
        </div>
        <Button
          disabled={!name.trim() || price <= 0}
          onClick={() => {
            onAdd({ name: name.trim(), detail: detail.trim(), qty, price, cost })
            reset()
            onClose()
          }}
        >
          {t('Add')}
        </Button>
      </div>
    </Sheet>
  )
}

/** Add a category right where she needs it, without going to Settings. */
export function NewCategorySheet({
  open,
  onClose,
  kind,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  kind: 'item' | 'expense'
  onAdded?: (id: string) => void
}) {
  const { t } = useApp()
  const { toast } = useUi()
  const [name, setName] = useState('')
  const add = async () => {
    if (!name.trim()) return
    const id = await addCategory(kind, name)
    toast(t('Category {x} added', { x: name.trim() }))
    setName('')
    onAdded?.(id)
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('New category')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <TextInput
          aria-label={t('Category name')}
          placeholder={kind === 'item' ? t('e.g. Kids clothes, Spices, Phone covers') : t('e.g. Guard, Water, Loan repayment')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        <p className="text-[12.5px] text-muted">{t('You can rename, translate or remove categories in Settings.')}</p>
        <Button type="submit" disabled={!name.trim()}>
          {t('Add category')}
        </Button>
      </form>
    </Sheet>
  )
}
