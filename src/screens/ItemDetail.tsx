import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, CalendarClock, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, LoadingPage, Page, Thumb, useUi } from '../components/ui'
import { db, type StockMove } from '../db/db'
import { deleteItem, itemCost, setArchived, variantLabel } from '../db/logic'
import { useCart } from '../lib/cart'
import { useApp } from '../lib/app'
import { sortVariants, withStock } from '../lib/data'
import { addDays, daysBetween, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { fmtQty, unitName } from '../lib/units'
import { stockText, unitShort } from './Items'

export default function ItemDetail() {
  const { id = '' } = useParams()
  const { t, label, shortDate, time, date, settings } = useApp()
  const { confirm, toast } = useUi()
  const navigate = useNavigate()
  const cart = useCart()
  const item = useLiveQuery(async () => {
    const it = await db.items.get(id)
    if (!it) return null
    return withStock([it], await db.variants.where('itemId').equals(id).toArray())[0]
  }, [id])
  const category = useLiveQuery(async () => (item ? db.categories.get(item.categoryId) : undefined), [item?.categoryId])
  const moves = useLiveQuery(async () => (await db.stockMoves.where('itemId').equals(id).sortBy('createdAt')).reverse().slice(0, 25), [id])
  const month = useLiveQuery(async () => {
    const from = addDays(startOfDay(Date.now()), -29)
    const sales = await db.sales
      .where('createdAt')
      .aboveOrEqual(from)
      .filter((s) => s.status === 'completed')
      .toArray()
    let qty = 0,
      profit = 0,
      off = 0
    for (const s of sales)
      for (const l of s.lines)
        if (l.itemId === id) {
          qty += l.qty
          profit += l.qty * (l.unitPrice - l.unitCost)
          off += Math.max(0, l.qty * (l.listPrice - l.unitPrice))
        }
    return { qty, profit, off }
  }, [id])

  if (item === undefined) return <LoadingPage back="/items" title={t('Items')} />
  if (item === null) return <Navigate to="/items" replace />

  const variants = sortVariants(item, item.variants)
  const hasGrid = item.sizes.length > 0 || item.colours.length > 0
  const rows = item.colours.length ? item.colours : ['']
  const cols = item.sizes.length ? item.sizes : ['']
  const cell = (size: string, colour: string) => variants.find((v) => v.size === size && v.colour === colour)
  const unitWord = t('sold by {x}', {
    x: unitName(item.unit, t).toLowerCase(),
  })
  const expDays = item.expiryDate ? daysBetween(Date.now(), item.expiryDate) : null
  const per = unitShort(item.unit) ? `/${unitShort(item.unit)}` : ''

  const moveText = (m: StockMove) =>
    ({
      opening: t('Starting stock'),
      restock: t('Restock'),
      sale: t('Sold'),
      void: t('Sale voided'),
      return: t('Returned'),
      damaged: t('Damaged'),
      lost: t('Lost'),
      correction: t('Count corrected'),
    })[m.type]

  const toggleArchive = async () => {
    if (!item.archived) {
      const ok = await confirm({
        title: t('Archive {x}?', { x: item.name }),
        body: t('It disappears from Sell and Items. Its sales stay in your reports, and you can bring it back any time.'),
        yes: t('Archive'),
      })
      if (!ok) return
    }
    await setArchived(item.id, !item.archived)
    toast(item.archived ? t('Back on sale') : t('Archived'))
  }

  const remove = async () => {
    const ok = await confirm({
      title: t('Delete {x}?', { x: item.name }),
      body: t('The item and its stock history will be removed. Past sales stay in your reports. This cannot be undone.'),
      yes: t('Delete'),
      danger: true,
    })
    if (!ok) return
    for (const line of cart.lines.filter((l) => l.itemId === item.id)) cart.setQty(line.variantId, 0)
    await deleteItem(item.id)
    toast(t('Item deleted'))
    navigate('/items', { replace: true })
  }

  return (
    <Page
      back="/items"
      title={item.name}
      nav
      wide
      actions={
        <Link to={`/items/${item.id}/edit`} className="flex h-11 items-center px-1.5 text-[14.5px] font-semibold text-brand">
          {t('Edit')}
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <Card className="flex items-center gap-3.5 p-3">
            <Link to={`/items/${item.id}/edit`} aria-label={t('Change photo')}>
              <Thumb item={item} size={96} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-muted">
                {label(category)} · {unitWord}
              </p>
              <p className="num my-0.5 text-[32px] leading-tight font-bold">{stockText(item, t)}</p>
              {item.lowVariants.length > 0 && (
                <span className="inline-block rounded-full bg-warn-tint px-2.5 py-1 text-[12.5px] font-semibold text-warn">
                  {item.variants.length === 1
                    ? t('Running low')
                    : item.lowVariants.length === 1
                      ? t('{x} running low', {
                          x: variantLabel(item.lowVariants[0]),
                        })
                      : t(item.sizes.length ? '{n} sizes running low' : '{n} colours running low', { n: item.lowVariants.length })}
                </span>
              )}
              {item.archived && (
                <span className="ml-1 inline-block rounded-full bg-rule px-2.5 py-1 text-[12.5px] font-semibold">{t('Archived')}</span>
              )}
            </div>
          </Card>

          {item.expiryDate && (
            <div
              className={`flex items-center gap-2.5 rounded-[14px] px-3.5 py-3 text-[14px] ${
                expDays !== null && expDays <= settings.expiryWarnDays ? 'bg-warn-tint text-warn-ink' : 'border border-line bg-white'
              }`}
            >
              <CalendarClock size={20} className="flex-none" aria-hidden />
              <span className="flex-1">
                {expDays! < 0 ? (
                  <b>{t('Expired on {d}', { d: date(item.expiryDate) })}</b>
                ) : (
                  <>{t('Expires {d}', { d: date(item.expiryDate) })}</>
                )}
                {expDays! >= 0 && <span className="text-muted"> · {t('in {n} days', { n: expDays! })}</span>}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/items/${item.id}/restock`}
              className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-brand text-[15px] font-semibold text-white"
            >
              <Plus size={18} strokeWidth={2.4} aria-hidden />
              {t('Restock')}
            </Link>
            <Link
              to={`/items/${item.id}/adjust`}
              className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-line bg-white text-[15px] font-semibold"
            >
              <SlidersHorizontal size={18} aria-hidden />
              {t('Adjust stock')}
            </Link>
          </div>

          {hasGrid && (
            <Card className="overflow-x-auto px-3.5 py-3">
              <h2 className="mb-2 text-[15px] font-bold">{item.sizes.length ? t('Stock by size') : t('Stock by colour')}</h2>
              <table className="num w-full border-separate border-spacing-y-1 text-center text-[15px] font-semibold">
                <thead>
                  <tr>
                    {item.colours.length > 0 && <th className="w-16" />}
                    {cols.map((c) => (
                      <th key={c} className="text-[12.5px] font-medium text-muted">
                        {c || t('Stock')}
                      </th>
                    ))}
                    {item.sizes.length > 0 && <th className="w-11 text-[12.5px] font-medium text-muted">{t('Total')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((colour) => (
                    <tr key={colour}>
                      {item.colours.length > 0 && <th className="text-left font-sans text-[13.5px] font-medium">{colour}</th>}
                      {cols.map((size) => {
                        const v = cell(size, colour)
                        const low = v && v.stockQty <= item.lowStockAt
                        return (
                          <td key={size} className="px-0.5">
                            <span className={`block h-9 min-w-9 rounded-lg leading-9 ${low ? 'bg-warn-tint text-warn' : 'bg-ground'}`}>
                              {v ? fmtQty(v.stockQty) : '–'}
                            </span>
                          </td>
                        )
                      })}
                      {item.sizes.length > 0 && (
                        <td className="font-bold">{fmtQty(cols.reduce((s, size) => s + (cell(size, colour)?.stockQty ?? 0), 0))}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
        <div className="flex flex-col gap-3.5">
          <Card className="p-3.5">
            <div className="grid grid-cols-4 gap-1.5">
              <Stat k={t('Sell') + per} v={fmtNum(item.sellPrice)} />
              <Stat k={t('Lowest')} v={item.lowestPrice ? fmtNum(item.lowestPrice) : '–'} />
              <Stat k={t('Cost')} v={fmtNum(itemCost(item))} />
              <Stat k={t('Profit')} v={fmtNum(item.sellPrice - itemCost(item))} green />
            </div>
            {(item.transportPrice || item.deliveryPrice) && (
              <p className="mt-2.5 text-[13px] leading-snug text-muted">
                {t('Buying price')} {fmtNum(item.buyPrice)}
                {item.transportPrice ? ` · ${t('Transport')} ${fmtNum(item.transportPrice)}` : ''}
                {item.deliveryPrice ? ` · ${t('Delivery')} ${fmtNum(item.deliveryPrice)}` : ''}
              </p>
            )}
            {month && (
              <p className="mt-2.5 border-t border-rule pt-2.5 text-[13px] leading-snug text-muted">
                {t('Last 30 days:')} <b className="text-ink">{t('{n} sold', { n: fmtQty(month.qty) })}</b>,{' '}
                {t('{x} profit', { x: fmtBr(month.profit) })}
                {month.off > 0 && `, ${t('{x} off in bargaining', { x: fmtBr(month.off) })}`}.
              </p>
            )}
          </Card>

          {moves && moves.length > 0 && (
            <Card className="px-3.5 pt-3 pb-0.5">
              <h2 className="text-[15px] font-bold">{t('Stock history')}</h2>
              {moves.map((m, i) => {
                const v = variants.find((x) => x.id === m.variantId)
                const detail = [
                  shortDate(m.createdAt) + ' ' + time(m.createdAt),
                  m.type === 'restock' ? fmtBr(m.totalCost) : '',
                  m.supplier ?? '',
                  m.note ?? '',
                ].filter(Boolean)
                const body = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {moveText(m)}
                        {v && variantLabel(v) ? ` · ${variantLabel(v)}` : ''}
                      </p>
                      <p className="mt-px truncate text-xs text-muted">{detail.join(' · ')}</p>
                    </div>
                    <span className={`num text-base font-bold ${m.qtyChange > 0 ? 'text-brand' : 'text-muted'}`}>
                      {m.qtyChange > 0 ? '+' : '−'}
                      {fmtQty(Math.abs(m.qtyChange))}
                    </span>
                  </>
                )
                const cls = `flex items-center gap-2.5 py-2 ${i < moves.length - 1 ? 'border-b border-rule' : ''}`
                return m.saleId ? (
                  <Link key={m.id} to={`/sales/${m.saleId}`} className={cls}>
                    {body}
                  </Link>
                ) : (
                  <div key={m.id} className={cls}>
                    {body}
                  </div>
                )
              })}
            </Card>
          )}

          <Button tone="secondary" size="md" onClick={toggleArchive}>
            {item.archived ? <ArchiveRestore size={18} aria-hidden /> : <Archive size={18} aria-hidden />}
            {item.archived ? t('Put back on sale') : t('Archive this item')}
          </Button>
          <Button tone="danger" size="md" onClick={remove}>
            <Trash2 size={18} aria-hidden />
            {t('Delete this item')}
          </Button>
        </div>
      </div>
    </Page>
  )
}

function Stat({ k, v, green = false }: { k: string; v: string; green?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted">{k}</p>
      <p className={`num mt-0.5 text-base font-bold ${green ? 'text-brand' : ''}`}>{v}</p>
    </div>
  )
}
