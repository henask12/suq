// Every change to money or stock goes through these functions, so the
// stock log, the item counts and the sales always agree.

import { uid } from '../lib/money'
import { addDays, monthRange, type Calendar } from '../lib/dates'
import { fromEthiopian, toEthiopian, ethiopianMonthLength } from '../lib/ethiopian'
import {
  db,
  type CashUp,
  type CreditPayment,
  type Customer,
  type Expense,
  type Item,
  type MoveType,
  type Preorder,
  type PreorderPayment,
  type Recurring,
  type Sale,
  type SaleLine,
  type StockMove,
  type SupplierOrder,
  type Unit,
  type Variant,
} from './db'

export const variantLabel = (v: Pick<Variant, 'size' | 'colour'>) =>
  [v.size, v.colour].filter(Boolean).join(', ')

export const variantKey = (size: string, colour: string) => `${size}|${colour}`

/** True cost of one item: supplier price plus transport and delivery. */
export const itemCost = (item: Pick<Item, 'buyPrice' | 'transportPrice' | 'deliveryPrice'>) =>
  item.buyPrice + (item.transportPrice ?? 0) + (item.deliveryPrice ?? 0)

/* ---------------------------------------------------------------- items */

export interface ItemInput {
  id?: string
  name: string
  categoryId: string
  unit: Unit
  sellPrice: number
  buyPrice: number
  transportPrice?: number
  deliveryPrice?: number
  lowestPrice?: number
  lowStockAt: number
  sizes: string[]
  colours: string[]
  photo?: Blob | null // null removes the photo
  expiryDate?: number | null // null clears it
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
      transportPrice: input.transportPrice || undefined,
      deliveryPrice: input.deliveryPrice || undefined,
      lowestPrice: input.lowestPrice || undefined,
      lowStockAt: input.lowStockAt,
      sizes,
      colours,
      photo: input.photo === null ? undefined : (input.photo ?? existing?.photo),
      expiryDate: input.expiryDate === null ? undefined : (input.expiryDate ?? existing?.expiryDate),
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
        await addMove({ itemId: id, variantId: v.id, type: 'opening', qtyChange: qty, unitCost: itemCost(item), createdAt: at })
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

/** Removes the item from the stall. Past sales keep their names and amounts. */
export async function deleteItem(itemId: string) {
  await db.transaction('rw', [db.items, db.variants, db.stockMoves, db.preorders], async () => {
    await db.items.delete(itemId)
    await db.variants.where('itemId').equals(itemId).delete()
    await db.stockMoves.where('itemId').equals(itemId).delete()
    const now = Date.now()
    for (const p of await db.preorders.toArray()) {
      if (!p.lines.some((l) => l.itemId === itemId)) continue
      await db.preorders.update(p.id, {
        lines: p.lines.map((l) => (l.itemId === itemId ? { ...l, itemId: undefined, variantId: undefined } : l)),
        updatedAt: now,
      })
    }
  })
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
  await db.stockMoves.add({ ...m, id: uid(), totalCost: m.totalCost ?? Math.round(Math.abs(m.qtyChange) * m.unitCost) })
}

/* ---------------------------------------------------------------- stock */

export interface RestockInput {
  itemId: string
  qtyByVariant: Record<string, number>
  totalPaid: number
  methodId: string
  supplier?: string
  expiryDate?: number // expiry of this batch
  orderId?: string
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
        methodId: input.methodId, supplier: input.supplier?.trim() || undefined, orderId: input.orderId, createdAt: at,
      })
    }
    // Keep the earliest expiry date of what is on the shelf.
    const expiry = input.expiryDate
      ? onShelf > 0 && item.expiryDate
        ? Math.min(item.expiryDate, input.expiryDate)
        : input.expiryDate
      : item.expiryDate
    await db.items.update(item.id, { buyPrice: newAvg, expiryDate: expiry, updatedAt: at })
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
      unitCost: itemCost(item), note: input.note?.trim() || undefined, createdAt: at,
    })
  })
}

/* ---------------------------------------------------------------- sales */

export interface CartLine {
  itemId: string // '' for a one-off item
  variantId: string
  qty: number
  unitPrice: number
  name?: string // one-off item
  unitCost?: number // one-off item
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
  prepaid?: number
  preorderId?: string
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
      if (!l.itemId) {
        saleLines.push({
          itemId: '', variantId: '', name: (l.name ?? '').trim() || 'Item', variantLabel: '',
          qty: l.qty, listPrice: l.unitPrice, unitPrice: l.unitPrice, unitCost: l.unitCost ?? 0,
        })
        continue
      }
      const item = await db.items.get(l.itemId)
      const v = await db.variants.get(l.variantId)
      if (!item || !v) throw new Error('Item not found')
      saleLines.push({
        itemId: item.id, variantId: v.id, name: item.name, variantLabel: variantLabel(v),
        qty: l.qty, listPrice: item.sellPrice, unitPrice: l.unitPrice, unitCost: itemCost(item),
      })
      await db.variants.update(v.id, { stockQty: v.stockQty - l.qty })
      await addMove({ itemId: item.id, variantId: v.id, type: 'sale', qtyChange: -l.qty, unitCost: itemCost(item), saleId, createdAt: at })
    }

    const sale: Sale = {
      id: saleId,
      createdAt: at,
      lines: saleLines,
      total: Math.round(saleLines.reduce((t, l) => t + l.qty * l.unitPrice, 0)),
      methodId: method.id,
      bankName: method.kind === 'bank' ? input.bankName || undefined : undefined,
      reference: method.kind === 'mobile' || method.kind === 'bank' ? input.reference?.trim() || undefined : undefined,
      cashReceived: method.kind === 'cash' ? input.cashReceived || undefined : undefined,
      customerId: method.kind === 'credit' ? input.customerId : undefined,
      prepaid: input.prepaid || undefined,
      preorderId: input.preorderId,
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
      if (back <= 0 || !line.variantId) continue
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
    if (!line.variantId) return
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
  const id = existing?.id ?? uid()
  await db.expenses.put({ ...e, id, createdAt: existing?.createdAt ?? Date.now() })
  return id
}

export const deleteExpense = (id: string) => db.expenses.delete(id)

/* ---------------------------------------------------------------- settings */

/** A new category she typed herself. Returns its id. */
export async function addCategory(kind: 'item' | 'expense', name: string) {
  const clean = name.trim()
  const same = (await db.categories.where('kind').equals(kind).toArray()).find((c) => c.name.toLowerCase() === clean.toLowerCase())
  if (same) return same.id
  const order = (await db.categories.where('kind').equals(kind).toArray()).reduce((m, c) => Math.max(m, c.sortOrder), 0)
  const id = uid()
  await db.categories.add({ id, kind, name: clean, sortOrder: order + 1 })
  return id
}

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}

/* ---------------------------------------------------------------- recurring expenses */

/** The same day next week, or the same day of next month in her calendar. */
export function nextDue(from: number, every: Recurring['every'], cal: Calendar): number {
  if (every === 'week') return addDays(from, 7)
  const d = new Date(from)
  if (cal === 'eth') {
    const e = toEthiopian(d)
    let y = e.year, m = e.month + 1
    if (m > 13) { m = 1; y += 1 }
    if (m === 13) { m = 1; y += 1 } // skip Pagume, the short 13th month
    return fromEthiopian(y, m, Math.min(e.day, ethiopianMonthLength(y, m))).getTime()
  }
  const [start] = monthRange(from, 'greg')
  const next = new Date(start)
  next.setMonth(next.getMonth() + 1)
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  return new Date(next.getFullYear(), next.getMonth(), Math.min(d.getDate(), last)).getTime()
}

export async function saveRecurring(r: Omit<Recurring, 'id' | 'createdAt' | 'active'> & { id?: string; active?: boolean }) {
  const existing = r.id ? await db.recurring.get(r.id) : undefined
  const id = existing?.id ?? uid()
  await db.recurring.put({ ...r, id, active: r.active ?? true, createdAt: existing?.createdAt ?? Date.now() })
  return id
}

/** Records this time's payment as an expense and moves the reminder on. */
export async function payRecurring(id: string, cal: Calendar, amount?: number, at = Date.now()) {
  const r = await db.recurring.get(id)
  if (!r) return
  await saveExpense({ date: at, amount: amount ?? r.amount, categoryId: r.categoryId, methodId: r.methodId, note: r.note, recurringId: r.id })
  await db.recurring.update(id, { nextDate: nextDue(r.nextDate, r.every, cal) })
}

export async function skipRecurring(id: string, cal: Calendar) {
  const r = await db.recurring.get(id)
  if (r) await db.recurring.update(id, { nextDate: nextDue(r.nextDate, r.every, cal) })
}

/* ---------------------------------------------------------------- cash-up */

export async function saveCashUp(c: Omit<CashUp, 'id' | 'createdAt'>) {
  const existing = await db.cashups.where('day').equals(c.day).first()
  await db.cashups.put({ ...c, id: existing?.id ?? uid(), createdAt: Date.now() })
}

/* ---------------------------------------------------------------- preorders */

async function nextNumber(table: 'preorders' | 'supplierOrders') {
  const last = await db.table(table).orderBy('number').last()
  return ((last?.number as number | undefined) ?? 0) + 1
}

export type PreorderInput = Omit<Preorder, 'id' | 'number' | 'status' | 'createdAt' | 'updatedAt' | 'saleId' | 'payments'> & {
  id?: string
  firstPayment?: Omit<PreorderPayment, 'date'>
}

export async function savePreorder(input: PreorderInput, at = Date.now()) {
  return db.transaction('rw', db.preorders, db.customers, async () => {
    const existing = input.id ? await db.preorders.get(input.id) : undefined
    const { firstPayment, ...rest } = input
    const payments = existing?.payments ?? []
    if (!existing && firstPayment && firstPayment.amount > 0) payments.push({ ...firstPayment, date: at })
    const p: Preorder = {
      ...rest,
      id: existing?.id ?? uid(),
      number: existing?.number ?? (await nextNumber('preorders')),
      customerName: input.customerName.trim(),
      phone: input.phone?.trim() || undefined,
      payments,
      status: existing?.status ?? 'ordered',
      saleId: existing?.saleId,
      createdAt: existing?.createdAt ?? at,
      updatedAt: at,
    }
    await db.preorders.put(p)
    return p.id
  })
}

export async function addPreorderPayment(id: string, payment: Omit<PreorderPayment, 'date'>, at = Date.now()) {
  const p = await db.preorders.get(id)
  if (!p || payment.amount === 0) return
  await db.preorders.update(id, { payments: [...p.payments, { ...payment, date: at }], updatedAt: at })
}

export async function setPreorderStatus(id: string, status: Exclude<Preorder['status'], 'done' | 'cancelled'>) {
  await db.preorders.update(id, { status, updatedAt: Date.now() })
}

export const preorderTotal = (p: Pick<Preorder, 'lines' | 'deliveryFee'>) =>
  Math.round(p.lines.reduce((t, l) => t + l.qty * l.unitPrice, 0)) + (p.deliveryFee ?? 0)

export const preorderPaid = (p: Pick<Preorder, 'payments'>) => p.payments.reduce((t, x) => t + x.amount, 0)

/** Hands the order over: turns it into a sale, takes stocked items off the shelf. */
export async function completePreorder(id: string, balanceMethodId: string, at = Date.now()) {
  const p = await db.preorders.get(id)
  if (!p || p.status === 'done' || p.status === 'cancelled') return
  const lines: CartLine[] = p.lines.map((l) =>
    l.itemId && l.variantId
      ? { itemId: l.itemId, variantId: l.variantId, qty: l.qty, unitPrice: l.unitPrice }
      : { itemId: '', variantId: '', qty: l.qty, unitPrice: l.unitPrice, name: [l.name, l.detail].filter(Boolean).join(' · '), unitCost: l.unitCost ?? 0 },
  )
  if ((p.deliveryFee ?? 0) > 0 || (p.riderCost ?? 0) > 0) {
    lines.push({ itemId: '', variantId: '', qty: 1, unitPrice: p.deliveryFee ?? 0, name: 'Delivery', unitCost: p.riderCost ?? 0 })
  }
  const paid = preorderPaid(p)
  const sale = await createSale({ lines, methodId: balanceMethodId, prepaid: paid, preorderId: p.id, note: `#${p.number} ${p.customerName}` }, at)
  await db.preorders.update(id, { status: 'done', saleId: sale.id, updatedAt: at })
  return sale
}

/** Cancels, giving back the refund (if any) she returns to the customer. */
export async function cancelPreorder(id: string, refund: number, methodId: string, at = Date.now()) {
  const p = await db.preorders.get(id)
  if (!p || p.status === 'done') return
  const payments = refund > 0 ? [...p.payments, { amount: -refund, methodId, date: at }] : p.payments
  await db.preorders.update(id, { status: 'cancelled', payments, updatedAt: at })
}

/* ---------------------------------------------------------------- supplier orders */

export type SupplierOrderInput = Omit<SupplierOrder, 'id' | 'number' | 'status' | 'createdAt' | 'receivedAt'> & { id?: string }

export async function saveSupplierOrder(input: SupplierOrderInput, at = Date.now()) {
  const existing = input.id ? await db.supplierOrders.get(input.id) : undefined
  const o: SupplierOrder = {
    ...input,
    id: existing?.id ?? uid(),
    number: existing?.number ?? (await nextNumber('supplierOrders')),
    supplier: input.supplier.trim(),
    phone: input.phone?.trim() || undefined,
    status: existing?.status ?? 'ordered',
    receivedAt: existing?.receivedAt,
    createdAt: existing?.createdAt ?? at,
  }
  await db.supplierOrders.put(o)
  return o.id
}

/** The goods arrived: existing items are restocked, new products become items. */
export async function receiveSupplierOrder(id: string, at = Date.now()) {
  const o = await db.supplierOrders.get(id)
  if (!o || o.status !== 'ordered') return
  for (const l of o.lines) {
    if (l.qty <= 0) continue
    let itemId = l.itemId
    let variantId = l.variantId
    if (itemId && !(await db.items.get(itemId))) continue
    if (!itemId) {
      itemId = await saveItem(
        {
          name: l.name, categoryId: l.categoryId ?? '', unit: l.unit ?? 'piece', sellPrice: l.sellPrice ?? 0,
          buyPrice: l.unitCost, lowStockAt: 1, sizes: [], colours: [],
        },
        at,
      )
    }
    if (!variantId) variantId = (await db.variants.where('itemId').equals(itemId).first())?.id
    if (!variantId) continue
    await restock({ itemId, qtyByVariant: { [variantId]: l.qty }, totalPaid: Math.round(l.qty * l.unitCost), methodId: o.methodId, supplier: o.supplier, orderId: o.id }, at)
  }
  await db.supplierOrders.update(id, { status: 'received', receivedAt: at })
}

export async function cancelSupplierOrder(id: string) {
  await db.supplierOrders.update(id, { status: 'cancelled' })
}
