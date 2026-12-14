// Pure calculations for Home, Reports and the credit book.
// Rules (see the plan): profit uses the buying price saved on each sale line;
// restock spending is not an expense; credit counts as a sale on the day it is made
// and as money in only when it is paid.

import type {
  CreditPayment,
  Customer,
  Expense,
  Item,
  MethodKind,
  PaymentMethod,
  Preorder,
  Sale,
  SaleReturn,
  StockMove,
} from '../db/db'
import { addDays, dayKey, startOfDay } from './dates'

export interface ReportData {
  sales: Sale[]
  returns: SaleReturn[]
  expenses: Expense[]
  moves: StockMove[]
  payments: CreditPayment[]
  methods: PaymentMethod[]
  items: Item[]
  preorders?: Preorder[]
}

export type KindTotals = Record<MethodKind, number>

export interface Summary {
  salesTotal: number
  salesCount: number
  cogs: number
  gross: number
  discounts: number
  expenses: number
  losses: number
  net: number
  salesByKind: KindTotals
  moneyInByKind: KindTotals
  moneyIn: number
  restockSpend: number
  cashGained: number
  creditGiven: number
  creditPaid: number
  preorderIn: number // prepayments taken (minus refunds) in the period
  expensesByKind: KindTotals
  restockByKind: KindTotals
  stockChange: number // cost of goods sold + losses − restock: how much the shelf went down at cost
  daily: { day: string; ts: number; total: number }[]
  byCategory: { categoryId: string; total: number }[]
  best: { itemId: string; name: string; qty: number; profit: number }[]
  bestSizes: { group: string; size: string; qty: number }[]
}

const zero = (): KindTotals => ({ cash: 0, mobile: 0, bank: 0, credit: 0 })
const inRange = (ts: number, start: number, end: number) => ts >= start && ts < end

export function summarize(d: ReportData, start: number, end: number): Summary {
  const kindOf = new Map(d.methods.map((m) => [m.id, m.kind]))
  const itemById = new Map(d.items.map((i) => [i.id, i]))
  const saleById = new Map(d.sales.map((s) => [s.id, s]))
  const kind = (methodId: string): MethodKind => kindOf.get(methodId) ?? 'cash'

  const s: Summary = {
    salesTotal: 0, salesCount: 0, cogs: 0, gross: 0, discounts: 0, expenses: 0, losses: 0, net: 0,
    salesByKind: zero(), moneyInByKind: zero(), moneyIn: 0, restockSpend: 0, cashGained: 0,
    creditGiven: 0, creditPaid: 0, preorderIn: 0, expensesByKind: zero(), restockByKind: zero(), stockChange: 0, daily: [], byCategory: [], best: [], bestSizes: [],
  }

  const dailyMap = new Map<string, number>()
  const catMap = new Map<string, number>()
  const bestMap = new Map<string, { itemId: string; name: string; qty: number; profit: number }>()
  const sizeMap = new Map<string, number>()
  const addBest = (itemId: string, name: string, qty: number, profit: number) => {
    const b = bestMap.get(itemId) ?? { itemId, name, qty: 0, profit: 0 }
    b.qty += qty
    b.profit += profit
    bestMap.set(itemId, b)
  }

  for (const sale of d.sales) {
    if (sale.status !== 'completed' || !inRange(sale.createdAt, start, end)) continue
    const k = kind(sale.methodId)
    s.salesTotal += sale.total
    s.salesCount += 1
    s.salesByKind[k] += sale.total
    if (k === 'credit') s.creditGiven += sale.total
    else s.moneyInByKind[k] += sale.total - (sale.prepaid ?? 0) // prepayments were counted when taken
    const dk = dayKey(sale.createdAt)
    dailyMap.set(dk, (dailyMap.get(dk) ?? 0) + sale.total)
    for (const l of sale.lines) {
      s.cogs += l.qty * l.unitCost
      s.discounts += Math.max(0, (l.listPrice - l.unitPrice) * l.qty)
      const cat = itemById.get(l.itemId)?.categoryId ?? ''
      catMap.set(cat, (catMap.get(cat) ?? 0) + l.qty * l.unitPrice)
      if (l.itemId || l.name !== 'Delivery') addBest(l.itemId || `one:${l.name}`, l.name, l.qty, l.qty * (l.unitPrice - l.unitCost))
      const size = l.variantLabel.split(', ')[0]
      const item = itemById.get(l.itemId)
      if (item?.sizes.length && size) {
        const key = `${categoryShort(item)}\u0000${size}`
        sizeMap.set(key, (sizeMap.get(key) ?? 0) + l.qty)
      }
    }
  }

  // Returns count on the day the item comes back.
  for (const r of d.returns) {
    if (!inRange(r.createdAt, start, end)) continue
    const sale = saleById.get(r.saleId)
    if (!sale || sale.status !== 'completed') continue
    const line = sale.lines[r.lineIndex]
    if (!line) continue
    const k = kind(sale.methodId)
    s.salesTotal -= r.refund
    s.salesByKind[k] -= r.refund
    if (k === 'credit') s.creditGiven -= r.refund
    else s.moneyInByKind[k] -= r.refund
    s.cogs -= r.qty * line.unitCost
    const dk = dayKey(r.createdAt)
    dailyMap.set(dk, (dailyMap.get(dk) ?? 0) - r.refund)
    addBest(line.itemId || `one:${line.name}`, line.name, -r.qty, -(r.refund - r.qty * line.unitCost))
  }

  for (const p of d.payments) {
    if (!inRange(p.date, start, end)) continue
    s.creditPaid += p.amount
    const k = kind(p.methodId)
    s.moneyInByKind[k === 'credit' ? 'cash' : k] += p.amount
  }

  for (const p of d.preorders ?? []) {
    for (const pay of p.payments) {
      if (!inRange(pay.date, start, end)) continue
      const k = kind(pay.methodId)
      s.moneyInByKind[k === 'credit' ? 'cash' : k] += pay.amount
      s.preorderIn += pay.amount
    }
  }

  for (const e of d.expenses) {
    if (!inRange(e.date, start, end)) continue
    s.expenses += e.amount
    s.expensesByKind[kind(e.methodId)] += e.amount
  }

  for (const m of d.moves) {
    if (!inRange(m.createdAt, start, end)) continue
    if (m.type === 'damaged' || m.type === 'lost') s.losses += Math.abs(m.qtyChange) * m.unitCost
    if (m.type === 'restock') {
      s.restockSpend += m.totalCost
      s.restockByKind[kind(m.methodId ?? 'pm-cash')] += m.totalCost
    }
  }

  s.gross = s.salesTotal - s.cogs
  s.net = s.gross - s.expenses - s.losses
  s.moneyIn = s.moneyInByKind.cash + s.moneyInByKind.mobile + s.moneyInByKind.bank
  s.cashGained = s.moneyIn - s.restockSpend - s.expenses
  s.stockChange = s.cogs + s.losses - s.restockSpend

  // One bar per day for ranges up to 31 days.
  const days = Math.round((startOfDay(end) - startOfDay(start)) / 86_400_000)
  if (days <= 31) {
    const until = Math.min(end, addDays(startOfDay(Date.now()), 1))
    for (let ts = startOfDay(start); ts < until; ts = addDays(ts, 1)) {
      s.daily.push({ day: dayKey(ts), ts, total: dailyMap.get(dayKey(ts)) ?? 0 })
    }
  }
  s.byCategory = [...catMap.entries()].map(([categoryId, total]) => ({ categoryId, total })).sort((a, b) => b.total - a.total)
  s.best = [...bestMap.values()].filter((b) => b.qty > 0).sort((a, b) => b.profit - a.profit)
  s.bestSizes = [...sizeMap.entries()]
    .map(([key, qty]) => ({ group: key.split('\u0000')[0], size: key.split('\u0000')[1], qty }))
    .sort((a, b) => b.qty - a.qty)
  return s
}

function categoryShort(item: Item) {
  // Group sizes by the kind of thing: "Shoes 38", "Clothes M".
  return item.categoryId === 'cat-shoes' ? 'shoes' : item.categoryId === 'cat-clothes' ? 'clothes' : item.name
}

/* ---------------------------------------------------------------- credit */

export interface Balance {
  customer: Customer
  sold: number
  paid: number
  owed: number
  oldestOpenAt?: number // date of the oldest sale not yet fully paid
  sales: Sale[]
  payments: CreditPayment[]
}

/** What each person owes. Payments pay off their oldest credit sale first. */
export function creditBalances(
  customers: Customer[],
  creditSales: Sale[],
  returns: SaleReturn[],
  payments: CreditPayment[],
): Balance[] {
  return customers.map((customer) => {
    const sales = creditSales
      .filter((x) => x.customerId === customer.id && x.status === 'completed')
      .sort((a, b) => a.createdAt - b.createdAt)
    const pays = payments.filter((p) => p.customerId === customer.id).sort((a, b) => a.date - b.date)
    const due = sales.map((x) => x.total - returns.filter((r) => r.saleId === x.id).reduce((t, r) => t + r.refund, 0))
    const sold = due.reduce((t, v) => t + v, 0)
    const paid = pays.reduce((t, p) => t + p.amount, 0)
    let left = paid
    let oldestOpenAt: number | undefined
    for (let i = 0; i < sales.length; i++) {
      const use = Math.min(left, due[i])
      left -= use
      if (due[i] - use > 0 && oldestOpenAt === undefined) oldestOpenAt = sales[i].createdAt
    }
    return { customer, sold, paid, owed: sold - paid, oldestOpenAt, sales, payments: pays }
  })
}

/* ---------------------------------------------------------------- stock */

export function isLow(stockQty: number, item: Pick<Item, 'lowStockAt'>) {
  return stockQty <= item.lowStockAt
}

/** Cash that should be in the drawer: the float, plus cash taken, minus cash paid out. */
export function expectedCash(s: Summary, openingFloat: number) {
  return openingFloat + s.moneyInByKind.cash - s.expensesByKind.cash - s.restockByKind.cash
}
