import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Chip, Empty, Page, Thumb } from '../components/ui'
import { variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { useCategories, useStockedItems, type StockedItem } from '../lib/data'
import { fmtBr, fmtNum } from '../lib/money'

type Sort = 'low' | 'name' | 'most'

export function stockText(it: StockedItem, t: ReturnType<typeof useApp>['t']) {
  if (it.unit === 'pair') return t(it.stock === 1 ? '{n} pair' : '{n} pairs', { n: it.stock })
  if (it.unit === 'set') return t(it.stock === 1 ? '{n} set' : '{n} sets', { n: it.stock })
  return t('{n} left', { n: it.stock })
}

export default function Items() {
  const { t, label } = useApp()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'all'
  const [showArchived, setShowArchived] = useState(false)
  const items = useStockedItems(showArchived)
  const cats = useCategories('item')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('low')

  const active = (items ?? []).filter((i) => !i.archived)
  const lowCount = active.filter((i) => i.lowVariants.length > 0).length
  const worth = active.reduce((s, i) => s + Math.max(0, i.stock) * i.buyPrice, 0)

  const shown = useMemo(() => {
    const words = q.trim().toLowerCase()
    const catName = (id: string) => (cats?.find((c) => c.id === id)?.name ?? '').toLowerCase()
    const list = (items ?? []).filter(
      (i) =>
        (showArchived ? i.archived : !i.archived) &&
        (filter === 'all' || (filter === 'low' ? i.lowVariants.length > 0 : i.categoryId === filter)) &&
        (!words || i.name.toLowerCase().includes(words) || catName(i.categoryId).includes(words)),
    )
    const lowness = (i: StockedItem) => (i.lowVariants.length ? Math.min(...i.lowVariants.map((v) => v.stockQty)) - 1000 : i.stock)
    return list.sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : sort === 'most' ? b.stock - a.stock : lowness(a) - lowness(b) || a.name.localeCompare(b.name),
    )
  }, [items, filter, q, sort, cats, showArchived])

  const setFilter = (f: string) => setParams(f === 'all' ? {} : { filter: f }, { replace: true })

  return (
    <Page
      nav
      title={t('Items')}
      actions={
        <button
          type="button"
          onClick={() => navigate('/items/new')}
          className="flex h-11 items-center gap-1.5 rounded-[14px] bg-brand px-4 text-[14.5px] font-semibold text-white"
        >
          <Plus size={18} strokeWidth={2.4} aria-hidden />
          {t('Add item')}
        </button>
      }
    >
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-white px-3.5 text-muted">
        <Search size={18} aria-hidden />
        <span className="sr-only">{t('Search items')}</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Search by name or category')}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none"
        />
      </label>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <Chip on={filter === 'all'} onClick={() => setFilter('all')}>
          {t('All')} {active.length}
        </Chip>
        {lowCount > 0 && (
          <Chip tone="warn" on={filter === 'low'} onClick={() => setFilter('low')}>
            {t('Running low')} {lowCount}
          </Chip>
        )}
        {cats?.map((c) => (
          <Chip key={c.id} on={filter === c.id} onClick={() => setFilter(c.id)}>
            {label(c)}
          </Chip>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 text-[12.5px] text-muted">
        <span>
          {t('Stock worth')} <b className="num text-sm text-ink">{fmtBr(worth)}</b> {t('at buying price')}
        </span>
        <label className="flex items-center">
          <span className="sr-only">{t('Sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 bg-transparent text-[13px] font-semibold text-brand outline-none">
            <option value="low">{t('Low stock first')}</option>
            <option value="name">{t('Name')}</option>
            <option value="most">{t('Most in stock')}</option>
          </select>
        </label>
      </div>

      {items && shown.length === 0 ? (
        <Empty title={active.length ? t('Nothing matches') : t('No items yet')}>
          {!active.length && (
            <Link to="/items/new" className="font-semibold text-brand">
              {t('Add your first item')}
            </Link>
          )}
        </Empty>
      ) : (
        <section className="rounded-2xl border border-line bg-white px-3.5">
          {shown.map((it, i) => {
            const lowNote =
              it.lowVariants.length === 0
                ? ''
                : it.variants.length === 1
                  ? it.stock <= 0
                    ? t('Sold out')
                    : t('Low')
                  : it.lowVariants.length === 1
                    ? t('{x} low', { x: variantLabel(it.lowVariants[0]) })
                    : t(it.sizes.length ? '{n} sizes low' : '{n} colours low', { n: it.lowVariants.length })
            const note = lowNote || (it.sizes.length ? `${it.sizes[0]}–${it.sizes[it.sizes.length - 1]}` : it.colours.length ? t('{n} colours', { n: it.colours.length }) : '')
            return (
              <Link key={it.id} to={`/items/${it.id}`} className={`flex items-center gap-3 py-2.5 ${i < shown.length - 1 ? 'border-b border-rule' : ''}`}>
                <Thumb item={it} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{it.name}</span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                    {fmtBr(it.sellPrice)} · {t('profit {x}', { x: fmtNum(it.sellPrice - it.buyPrice) })}
                  </span>
                </span>
                <span className="flex-none text-right">
                  <span className={`num block text-[15px] font-bold ${lowNote ? 'text-warn' : ''}`}>{stockText(it, t)}</span>
                  {note && <span className={`mt-0.5 block text-xs font-medium ${lowNote ? 'text-warn' : 'text-muted'}`}>{note}</span>}
                </span>
              </Link>
            )
          })}
        </section>
      )}
      <button type="button" onClick={() => setShowArchived(!showArchived)} className="h-11 text-sm font-semibold text-muted">
        {showArchived ? t('Show items for sale') : t('Show archived items')}
      </button>
    </Page>
  )
}
