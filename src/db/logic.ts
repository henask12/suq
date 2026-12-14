// Every change to money or stock goes through these functions, so the
// stock log, the item counts and the sales always agree.

import { uid } from '../lib/money'
import {
  db,
  type CreditPayment,
  type Customer,
  type Expense,
  type Item,
  type MoveType,
  type Sale,
  type SaleLine,
  type StockMove,
  type Unit,
  type Variant,
} from './db'

export const variantLabel = (v: Pick<Variant, 'size' | 'colour'>) =>
  [v.size, v.colour].filter(Boolean).join(', ')

export const variantKey = (size: string, colour: string) => `${size}|${colour}`

/* ---------------------------------------------------------------- items */

export interface ItemInput {
  id?: string
  name: string
  categoryId: string
  unit: Unit
  sellPrice: number
  buyPrice: number
  lowestPrice?: number
  lowStockAt: number
  sizes: string[]
  colours: string[]
  photo?: Blob | null // null removes the photo
  /** Only for a new item: starting stock per variant key "size|colour". */
  openingStock?: Record<string, number>
}

export async function saveItem(input: ItemInput, at = Date.now()): Promise<string> {
  const sizes = cleanList(input.sizes)
  const colours = cleanList(input.colours)
  const combos: [string, string][] = []
  for (const s of sizes.length ? sizes : ['']) for (const c of colours.length ? colours : ['']) combos.push([s, c])

  return db.transaction('rw', db.items, db.variants, db.stockMoves, async () => {
    const existing = input.id ? await db.items.get(input.id) : undefined
    const id = existing?.id ?? uid()
    const item: Item = {
      id,
      name: input.name.trim(),
      categoryId: input.categoryId,
      unit: input.unit,
      sellPrice: input.sellPrice,
      buyPrice: input.buyPrice,
      lowestPrice: input.lowestPrice || undefined,
      lowStockAt: input.lowStockAt,
      sizes,
      colours,
      photo: input.photo === null ? undefined : (input.photo ?? existing?.photo),
      archived: existing?.archived ?? false,
      createdAt: existing?.createdAt ?? at,
      updatedAt: at,
    }
    await db.items.put(item)

    const current = await db.variants.where('itemId').equals(id).toArray()
    const byKey = new Map(current.map((v) => [variantKey(v.size, v.colour), v]))
    const wanted = new Set(combos.map(([s, c]) => variantKey(s, c)))

    for (const [size, colour] of combos) {
      const key = variantKey(size, colour)
      if (byKey.has(key)) continue
      const qty = existing ? 0 : Math.max(0, input.openingStock?.[key] ?? 0)
      const v: Variant = { id: uid(), itemId: id, size, colour, stockQty: qty }
      await db.variants.add(v)
      if (qty > 0) {
        await addMove({ itemId: id, variantId: v.id, type: 'opening', qtyChange: qty, unitCost: item.buyPrice, createdAt: at })
      }
    }
    // Remove sizes or colours she took off, but only when none are in stock.
    for (const v of current) {
      if (!wanted.has(variantKey(v.size, v.colour)) && v.stockQty === 0) await db.variants.delete(v.id)
    }
    return id
  })
}

export async function setArchived(itemId: string, archived: boolean) {
  await db.items.update(itemId, { archived, updatedAt: Date.now() })
}

function cleanList(list: string[]) {
  const out: string[] = []
  for (const raw of list) {
    const s = raw.trim()
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s)
  }
  return out
}

async function addMove(m: Omit<StockMove, 'id' | 'totalCost'> & { totalCost?: number }) {
  await db.stockMoves.add({ ...m, id: uid(), totalCost: m.totalCost ?? Math.abs(m.qtyChange) * m.unitCost })
}

/* ---------------------------------------------------------------- stock */

export interface RestockInput {
  itemId: string
  qtyByVariant: Record<string, number>
  totalPaid: number
  methodId: string
  supplier?: string
}

/** Adds stock and moves the item's buying price to the average of what is on the shelf. */
export async function restock(input: RestockInput, at = Date.now()) {
  const entries = Object.entries(input.qtyByVariant).filter(([, q]) => q > 0)
  const added = entries.reduce((t, [, q]) => t + q, 0)
  if (added <= 0) throw new Error('Nothing to add')

  await db.transaction('rw', db.items, db.variants, db.stockMoves, async () => {
    const item = await db.items.get(input.itemId)
    if (!item) throw new Error('Item not found')
    const variants = await db.variants.where('itemId').equals(item.id).toArray()
    const onShelf = variants.reduce((t, v) => t + Math.max(0, v.stockQty), 0)
    const unitCost = Math.round(input.totalPaid / added)
    const newAvg = onShelf > 0 ? Math.round((onShelf * item.buyPrice + input.totalPaid) / (onShelf + added)) : unitCost

    let spent = 0
    for (let i = 0; i < entries.length; i++) {
      const [variantId, qty] = entries[i]
      const v = variants.find((x) => x.id === variantId)
      if (!v) continue
      await db.variants.update(v.id, { stockQty: v.stockQty + qty })
      // The last line takes any rounding so the moves add up to what she paid.
      const totalCost = i === entries.length - 1 ? input.totalPaid - spent : unitCost * qty
      spent += totalCost
      await addMove({
        itemId: item.id, variantId: v.id, type: 'restock', qtyChange: qty, unitCost, totalCost,
        methodId: input.methodId, supplier: input.supplier?.trim() || undefined, createdAt: at,
      })
    }
    await db.items.update(item.id, { buyPrice: newAvg, updatedAt: at })
  })
}

export interface AdjustInput {
  itemId: string
  variantId: string
  type: Extract<MoveType, 'damaged' | 'lost' | 'correction'>
  qty?: number // for damaged or lost
  newCount?: number // for a correction after counting
  note?: string
}

export async function adjustStock(input: AdjustInput, at = Date.now()) {
  await db.transaction('rw', db.items, db.variants, db.stockMoves, async () => {
    const item = await db.items.get(input.itemId)
    const v = await db.variants.get(input.variantId)
    if (!item || !v) throw new Error('Item not found')
    const change = input.type === 'correction' ? (input.newCount ?? v.stockQty) - v.stockQty : -Math.abs(input.qty ?? 0)
    if (change === 0) return
    await db.variants.update(v.id, { stockQty: v.stockQty + change })
    await addMove({
      itemId: item.id, variantId: v.id, type: input.type, qtyChange: change,
      unitCost: item.buyPrice, note: input.note?.trim() || undefined, createdAt: at,
    })
  })
}

/* ---------------------------------------------------------------- sales */

export interface CartLine {
  itemId: string
  variantId: string
  qty: number
  unitPrice: number
}

export interface SaleInput {
  lines: CartLine[]
  methodId: string
  bankName?: string
  reference?: string
  cashReceived?: number
  customerId?: string
  paidNow?: number
  paidNowMethodId?: string
  note?: string
}

export async function createSale(input: SaleInput, at = Date.now()): Promise<Sale> {
  const lines = input.lines.filter((l) => l.qty > 0)
  if (!lines.length) throw new Error('The cart is empty')

  return db.transaction('rw', [db.items, db.variants, db.stockMoves, db.sales, db.creditPayments, db.paymentMethods], async () => {
    const method = await db.paymentMethods.get(input.methodId)
    if (!method) throw new Error('Payment method not found')
    if (method.kind === 'credit' && !input.customerId) throw new Error('Choose who is buying on credit')

    const saleId = uid()
    const saleLines: SaleLine[] = []
    for (const l of lines) {
      const item = await db.items.get(l.itemId)
      const v = await db.variants.get(l.variantId)
      if (!item || !v) throw new Error('Item not found')
      saleLines.push({
        itemId: item.id, variantId: v.id, name: item.name, variantLabel: variantLabel(v),
        qty: l.qty, listPrice: item.sellPrice, unitPrice: l.unitPrice, unitCost: item.buyPrice,
      })
      await db.variants.update(v.id, { stockQty: v.stockQty - l.qty })
      await addMove({ itemId: item.id, variantId: v.id, type: 'sale', qtyChange: -l.qty, unitCost: item.buyPrice, saleId, createdAt: at })
    }

    const sale: Sale = {
      id: saleId,
      createdAt: at,
      lines: saleLines,
      total: saleLines.reduce((t, l) => t + l.qty * l.unitPrice, 0),
      methodId: method.id,
      bankName: method.kind === 'bank' ? input.bankName || undefined : undefined,
      reference: method.kind === 'mobile' || method.kind === 'bank' ? input.reference?.trim() || undefined : undefined,
      cashReceived: method.kind === 'cash' ? input.cashReceived || undefined : undefined,
      customerId: method.kind === 'credit' ? input.customerId : undefined,
      status: 'completed',
      note: input.note?.trim() || undefined,
    }
    await db.sales.add(sale)

    if (method.kind === 'credit' && input.paidNow && input.paidNow > 0) {
      await db.creditPayments.add({
        id: uid(), customerId: input.customerId!, amount: Math.min(input.paidNow, sale.total),
        methodId: input.paidNowMethodId || 'pm-cash', date: at, saleId,
      })
    }
    return sale
  })
}

export async function voidSale(saleId: string, reason?: string, at = Date.now()) {
  await db.transaction('rw', [db.sales, db.variants, db.stockMoves, db.returns, db.creditPayments], async () => {
    const sale = await db.sales.get(saleId)
    if (!sale || sale.status === 'voided') return
    const returns = await db.returns.where('saleId').equals(saleId).toArray()
    for (let i = 0; i < sale.lines.length; i++) {
      const line = sale.lines[i]
      const back = line.qty - returns.filter((r) => r.lineIndex === i).reduce((t, r) => t + r.qty, 0)
      if (back <= 0) continue
      const v = await db.variants.get(line.variantId)
      if (v) await db.variants.update(v.id, { stockQty: v.stockQty + back })
      await addMove({ itemId: line.itemId, variantId: line.variantId, type: 'void', qtyChange: back, unitCost: line.unitCost, saleId, createdAt: at })
    }
    await db.creditPayments.where('saleId').equals(saleId).delete()
    await db.sales.update(saleId, { status: 'voided', voidReason: reason?.trim() || undefined })
  })
}

export async function returnLine(saleId: string, lineIndex: number, qty: number, refund: number, reason?: string, at = Date.now()) {
  await db.transaction('rw', [db.sales, db.variants, db.stockMoves, db.returns], async () => {
    const sale = await db.sales.get(saleId)
    const line = sale?.lines[lineIndex]
    if (!sale || !line || sale.status === 'voided') throw new Error('Sale not found')
    const already = (await db.returns.where('saleId').equals(saleId).toArray())
      .filter((r) => r.lineIndex === lineIndex)
      .reduce((t, r) => t + r.qty, 0)
    if (qty <= 0 || qty > line.qty - already) throw new Error('Too many returned')
    await db.returns.add({ id: uid(), saleId, lineIndex, qty, refund, reason: reason?.trim() || undefined, createdAt: at })
    const v = await db.variants.get(line.variantId)
    if (v) await db.variants.update(v.id, { stockQty: v.stockQty + qty })
    await addMove({ itemId: line.itemId, variantId: line.variantId, type: 'return', qtyChange: qty, unitCost: line.unitCost, saleId, createdAt: at })
  })
}

/* ---------------------------------------------------------------- credit */

export async function saveCustomer(c: { id?: string; name: string; phone?: string; note?: string }, at = Date.now()) {
  const existing = c.id ? await db.customers.get(c.id) : undefined
  const customer: Customer = {
    id: existing?.id ?? uid(),
    name: c.name.trim(),
    phone: c.phone?.trim() || undefined,
    note: c.note?.trim() || undefined,
    createdAt: existing?.createdAt ?? at,
  }
  await db.customers.put(customer)
  return customer.id
}

export async function recordCreditPayment(p: Omit<CreditPayment, 'id' | 'date'> & { date?: number }) {
  if (p.amount <= 0) throw new Error('Enter an amount')
  await db.creditPayments.add({ ...p, id: uid(), date: p.date ?? Date.now() })
}

/* ---------------------------------------------------------------- expenses */

export async function saveExpense(e: Omit<Expense, 'id' | 'createdAt'> & { id?: string }) {
  const existing = e.id ? await db.expenses.get(e.id) : undefined
  await db.expenses.put({ ...e, id: existing?.id ?? uid(), createdAt: existing?.createdAt ?? Date.now() })
}

export const deleteExpense = (id: string) => db.expenses.delete(id)

/* ---------------------------------------------------------------- settings */

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}
