import { ArrowRight, Clock, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Chip, Empty, Page, Sheet, Stepper, Thumb } from '../components/ui'
import { variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useCart } from '../lib/cart'
import { useCategories, useStockedItems, type StockedItem } from '../lib/data'
import { fmtBr } from '../lib/money'

export default function Sell() {
  const { t, label } = useApp()
  const navigate = useNavigate()
  const items = useStockedItems()
  const cats = useCategories('item')
  const cart = useCart()
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [picking, setPicking] = useState<StockedItem | null>(null)

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase()
    return (items ?? []).filter((it) => (cat === 'all' || it.categoryId === cat) && (!words || it.name.toLowerCase().includes(words)))
  }, [items, cat, q])

  const inCart = (it: StockedItem) => cart.lines.filter((l) => l.itemId === it.id).reduce((t, l) => t + l.qty, 0)
  const total = cart.lines.reduce((t, l) => t + l.qty * l.unitPrice, 0)

  const tap = (it: StockedItem) => {
    const hasChoice = it.sizes.length > 0 || it.colours.length > 0
    if (hasChoice) return setPicking(it)
    const v = it.variants[0]
    if (!v) return
    const already = cart.lines.find((l) => l.variantId === v.id)?.qty ?? 0
    if (already >= v.stockQty) return
    cart.add({ itemId: it.id, variantId: v.id, unitPrice: it.sellPrice })
  }

  return (
    <Page
      nav
      title={t('New sale')}
      actions={
        <Link to="/sales" className="flex h-11 items-center gap-1.5 text-sm font-semibold text-brand">
          <Clock size={18} aria-hidden />
          {t('History')}
        </Link>
      }
    >
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-white px-3.5 text-muted">
        <Search size={18} aria-hidden />
        <span className="sr-only">{t('Search items')}</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Search items')}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none"
        />
      </label>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip on={cat === 'all'} onClick={() => setCat('all')}>
          {t('All')}
        </Chip>
        {cats?.map((c) => (
          <Chip key={c.id} on={cat === c.id} onClick={() => setCat(c.id)}>
            {label(c)}
          </Chip>
        ))}
      </div>

      {items && items.length === 0 ? (
        <Empty title={t('No items yet')}>
          <Link to="/items/new" className="font-semibold text-brand">
            {t('Add your first item')}
          </Link>
        </Empty>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {shown.map((it) => {
            const n = inCart(it)
            const hasChoice = it.sizes.length > 0 || it.colours.length > 0
            const out = it.stock <= 0
            const left = hasChoice
              ? it.sizes.length
                ? t('Sizes {a}–{b}', { a: it.sizes[0], b: it.sizes[it.sizes.length - 1] })
                : t('{n} colours', { n: it.colours.length })
              : out
                ? t('Sold out')
                : t('{n} left', { n: it.stock - n })
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => tap(it)}
                disabled={out}
                aria-label={(hasChoice ? t('Choose size for {x}', { x: it.name }) : t('Add {x}', { x: it.name })) + `, ${fmtBr(it.sellPrice)}`}
                className={`flex flex-col gap-2 rounded-[14px] p-1.5 pb-2.5 text-left disabled:opacity-50 ${
                  n > 0 ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
                }`}
              >
                <span className="relative block h-16 w-full">
                  <Thumb item={it} size="100%" rounded={10} />
                  {n > 0 && (
                    <span className="num absolute top-1.5 right-1.5 flex h-[26px] min-w-[26px] items-center justify-center rounded-full bg-brand px-1.5 text-sm font-bold text-white">
                      {n}
                    </span>
                  )}
                </span>
                <span className="flex w-full flex-col gap-0.5 px-1.5">
                  <span className="truncate text-[13.5px] font-semibold">{it.name}</span>
                  <span className="flex items-baseline justify-between gap-1.5">
                    <span className="num text-base font-bold">{fmtBr(it.sellPrice)}</span>
                    <span
                      className={`truncate text-[11.5px] ${
                        hasChoice ? 'font-semibold text-brand' : it.stock - n <= it.lowStockAt ? 'font-semibold text-warn' : 'text-muted'
                      }`}
                    >
                      {left}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {cart.count > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 mx-auto flex w-full max-w-[480px] gap-2 bg-gradient-to-t from-ground from-70% to-transparent px-4 pt-4 pb-2">
          <button
            type="button"
            aria-label={t('Clear cart')}
            onClick={cart.clear}
            className="flex size-14 flex-none items-center justify-center rounded-2xl border border-line bg-white"
          >
            <Trash2 size={20} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => navigate('/sell/checkout')}
            className="flex h-14 flex-1 items-center gap-2.5 rounded-2xl bg-brand px-4 text-white"
          >
            <span className="flex h-[26px] items-center rounded-full bg-brand-dark px-2.5 text-[13px] font-bold">
              {t(cart.count === 1 ? '{n} item' : '{n} items', { n: cart.count })}
            </span>
            <span className="num flex-1 text-left text-xl font-bold">{fmtBr(total)}</span>
            <span className="flex items-center gap-1 text-[15px] font-semibold">
              {t('Checkout')}
              <ArrowRight size={18} strokeWidth={2.4} aria-hidden />
            </span>
          </button>
        </div>
      )}

      {picking && <VariantPicker item={picking} onClose={() => setPicking(null)} />}
    </Page>
  )
}

function VariantPicker({ item, onClose }: { item: StockedItem; onClose: () => void }) {
  const { t } = useApp()
  const cart = useCart()
  const inCart = (variantId: string) => cart.lines.find((l) => l.variantId === variantId)?.qty ?? 0
  const avail = (variantId: string) => {
    const v = item.variants.find((x) => x.id === variantId)
    return v ? v.stockQty - inCart(v.id) : 0
  }
  const firstFree = item.variants.find((v) => avail(v.id) > 0)
  const [colour, setColour] = useState(firstFree?.colour ?? item.colours[0] ?? '')
  const [size, setSize] = useState(firstFree?.size ?? item.sizes[0] ?? '')
  const [qty, setQty] = useState(1)

  const variant = item.variants.find((v) => v.size === size && v.colour === colour)
  const max = variant ? avail(variant.id) : 0
  const colourLeft = (c: string) => item.variants.filter((v) => v.colour === c).reduce((tot, v) => tot + avail(v.id), 0)

  const pickColour = (c: string) => {
    setColour(c)
    const still = item.variants.find((v) => v.colour === c && v.size === size && avail(v.id) > 0)
    if (!still) setSize(item.variants.find((v) => v.colour === c && avail(v.id) > 0)?.size ?? size)
    setQty(1)
  }

  const add = () => {
    if (!variant || qty < 1 || qty > max) return
    cart.add({ itemId: item.id, variantId: variant.id, unitPrice: item.sellPrice }, qty)
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <span className="flex items-center gap-3">
          <Thumb item={item} size={56} />
          <span>
            {item.name}
            <span className="mt-0.5 block text-[13.5px] font-normal text-muted">
              <b className="num text-base text-ink">{fmtBr(item.sellPrice)}</b>
              {item.lowestPrice ? ` · ${t('lowest {x}', { x: fmtBr(item.lowestPrice) })}` : ''}
            </span>
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        {item.colours.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">{t('Colour')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {item.colours.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={colour === c}
                  onClick={() => pickColour(c)}
                  className={`flex h-12 items-center justify-between gap-2 rounded-[14px] px-3.5 text-[15px] font-semibold ${
                    colour === c ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
                  }`}
                >
                  <span className="truncate">{c}</span>
                  <span className="text-[12.5px] font-medium text-muted">{t('{n} left', { n: colourLeft(c) })}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {item.sizes.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">{t('Size')}</h3>
            <div className="grid grid-cols-5 gap-2">
              {item.sizes.map((sz) => {
                const v = item.variants.find((x) => x.size === sz && x.colour === colour)
                const n = v ? avail(v.id) : 0
                const on = size === sz
                return (
                  <button
                    key={sz}
                    type="button"
                    disabled={n <= 0}
                    aria-pressed={on}
                    aria-label={`${t('Size')} ${sz}, ${n <= 0 ? t('Sold out') : t('{n} left', { n })}`}
                    onClick={() => {
                      setSize(sz)
                      setQty(1)
                    }}
                    className={`flex h-16 flex-col items-center justify-center gap-0.5 rounded-[14px] ${
                      on ? 'bg-brand text-white' : n <= 0 ? 'bg-ground text-faint' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
                    }`}
                  >
                    <span className={`num text-xl font-bold ${n <= 0 ? 'line-through' : ''}`}>{sz}</span>
                    <span className={`text-[11px] font-semibold ${on ? 'text-[#d4f3e3]' : n === 1 ? 'text-warn' : 'text-muted'}`}>
                      {n <= 0 ? t('Sold out') : t('{n} left', { n })}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-muted">{t('Quantity')}</h3>
          <Stepper value={qty} onChange={setQty} min={1} max={Math.max(1, max)} label={item.name} />
        </div>

        <Button onClick={add} disabled={!variant || max <= 0}>
          <Plus size={20} strokeWidth={2.6} aria-hidden />
          {variant && max > 0
            ? `${t('Add')}${variantLabel(variant) ? ' ' + variantLabel(variant) : ''} · ${fmtBr(item.sellPrice * qty)}`
            : t('Sold out')}
        </Button>
      </div>
    </Sheet>
  )
}
