import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Category, type Item, type PaymentMethod, type Variant } from '../db/db'
import { creditBalances, type ReportData } from './reports'

export function useMethods(includeInactive = false): PaymentMethod[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.paymentMethods.toArray()
    return all.filter((m) => includeInactive || m.active).sort((a, b) => a.sortOrder - b.sortOrder)
  }, [includeInactive])
}

export function useCategories(kind: Category['kind']): Category[] | undefined {
  return useLiveQuery(async () => (await db.categories.where('kind').equals(kind).toArray()).sort((a, b) => a.sortOrder - b.sortOrder), [kind])
}

export interface StockedItem extends Item {
  variants: Variant[]
  stock: number
  lowVariants: Variant[]
}

export function withStock(items: Item[], variants: Variant[]): StockedItem[] {
  const byItem = new Map<string, Variant[]>()
  for (const v of variants) byItem.set(v.itemId, [...(byItem.get(v.itemId) ?? []), v])
  return items.map((it) => {
    const vs = sortVariants(it, byItem.get(it.id) ?? [])
    return {
      ...it,
      variants: vs,
      stock: vs.reduce((t, v) => t + v.stockQty, 0),
      lowVariants: vs.filter((v) => v.stockQty <= it.lowStockAt),
    }
  })
}

export function sortVariants(item: Pick<Item, 'sizes' | 'colours'>, vs: Variant[]) {
  const si = (s: string) => item.sizes.indexOf(s)
  const ci = (c: string) => item.colours.indexOf(c)
  return [...vs].sort((a, b) => si(a.size) - si(b.size) || ci(a.colour) - ci(b.colour))
}

export function useStockedItems(includeArchived = false): StockedItem[] | undefined {
  return useLiveQuery(async () => {
    const [items, variants] = await Promise.all([db.items.toArray(), db.variants.toArray()])
    return withStock(items.filter((i) => includeArchived || !i.archived), variants).sort((a, b) => a.name.localeCompare(b.name))
  }, [includeArchived])
}

/** Everything the summary needs for [from, to). */
export function useReportData(from: number, to: number): ReportData | undefined {
  return useLiveQuery(async () => {
    const [sales, returns, expenses, moves, payments, methods, items] = await Promise.all([
      db.sales.where('createdAt').between(from, to, true, false).toArray(),
      db.returns.where('createdAt').between(from, to, true, false).toArray(),
      db.expenses.where('date').between(from, to, true, false).toArray(),
      db.stockMoves.where('createdAt').between(from, to, true, false).toArray(),
      db.creditPayments.where('date').between(from, to, true, false).toArray(),
      db.paymentMethods.toArray(),
      db.items.toArray(),
    ])
    // Returns may belong to sales made before the period.
    const known = new Set(sales.map((s) => s.id))
    const missing = [...new Set(returns.map((r) => r.saleId).filter((id) => !known.has(id)))]
    const older = missing.length ? (await db.sales.bulkGet(missing)).filter((s) => !!s) : []
    return { sales: [...sales, ...older.map((s) => ({ ...s!, createdAt: -1 }))], returns, expenses, moves, payments, methods, items }
  }, [from, to])
}

export function useBalances() {
  return useLiveQuery(async () => {
    const [customers, sales, returns, payments] = await Promise.all([
      db.customers.toArray(),
      db.sales.where('customerId').above('').toArray(),
      db.returns.toArray(),
      db.creditPayments.toArray(),
    ])
    return creditBalances(customers, sales, returns, payments).sort(
      (a, b) => b.owed - a.owed || a.customer.name.localeCompare(b.customer.name),
    )
  })
}
