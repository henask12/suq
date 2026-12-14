import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { toEthiopian } from '../lib/ethiopian'
import { expectedCash, summarize } from '../lib/reports'
import { db } from './db'
import {
  addCategory,
  addPreorderPayment,
  payRecurring,
  saveRecurring,
  skipRecurring,
  cancelPreorder,
  completePreorder,
  createSale,
  nextDue,
  receiveSupplierOrder,
  restock,
  saveExpense,
  saveItem,
  savePreorder,
  saveSupplierOrder,
  variantKey,
} from './logic'
import { addShopCategories, ensureDefaults } from './seed'

const Br = (n: number) => n * 100
const all = async () => ({
  sales: await db.sales.toArray(),
  returns: await db.returns.toArray(),
  expenses: await db.expenses.toArray(),
  moves: await db.stockMoves.toArray(),
  payments: await db.creditPayments.toArray(),
  methods: await db.paymentMethods.toArray(),
  items: await db.items.toArray(),
  preorders: await db.preorders.toArray(),
})
const day = 86_400_000

describe('new features', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
    await ensureDefaults()
  })

  it('preorder: prepayment counts when taken, the rest when handed over', async () => {
    const id = await saveItem({ name: 'Dress', categoryId: 'cat-x', unit: 'piece', sellPrice: Br(1500), buyPrice: Br(900), lowStockAt: 1, sizes: ['M'], colours: [], openingStock: { [variantKey('M', '')]: 2 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    const t0 = Date.now() - 3 * day
    const pid = await savePreorder(
      {
        customerName: 'Selam', phone: '0911000000',
        lines: [
          { itemId: id, variantId: v.id, name: 'Dress', detail: 'M', qty: 1, unitPrice: Br(1500) },
          { name: 'Gold-colour heels', detail: 'size 38', qty: 1, unitPrice: Br(2500), unitCost: Br(1800) },
        ],
        fulfilment: 'motor', deliveryFee: Br(150), riderCost: Br(100), riderName: 'Abel',
        firstPayment: { amount: Br(1000), methodId: 'pm-telebirr' },
      },
      t0,
    )
    let p = (await db.preorders.get(pid))!
    expect(p.number).toBe(1)
    expect(p.status).toBe('ordered')

    // Prepayment is money in on its own day; nothing is a sale yet.
    let s = summarize(await all(), t0 - 1000, t0 + day)
    expect(s.salesTotal).toBe(0)
    expect(s.moneyInByKind.mobile).toBe(Br(1000))
    expect(s.preorderIn).toBe(Br(1000))

    await addPreorderPayment(pid, { amount: Br(500), methodId: 'pm-cash' })
    const sale = (await completePreorder(pid, 'pm-cash'))!
    p = (await db.preorders.get(pid))!
    expect(p.status).toBe('done')
    expect(sale.total).toBe(Br(1500 + 2500 + 150))
    expect(sale.prepaid).toBe(Br(1500))
    expect((await db.variants.get(v.id))!.stockQty).toBe(1)

    s = summarize(await all(), Date.now() - day / 2, Date.now() + 1000)
    expect(s.salesTotal).toBe(Br(4150))
    // Today: Br 500 prepayment + the balance (4,150 − 1,500) in cash
    expect(s.moneyInByKind.cash).toBe(Br(500 + 2650))
    // Cost: dress 900 + heels 1,800 + rider 100
    expect(s.gross).toBe(Br(4150 - 2800))
  })

  it('preorder: cancelling with a refund', async () => {
    const pid = await savePreorder({ customerName: 'Hanna', lines: [{ name: 'Bag', qty: 1, unitPrice: Br(2000) }], fulfilment: 'pickup', firstPayment: { amount: Br(800), methodId: 'pm-cash' } })
    await cancelPreorder(pid, Br(800), 'pm-cash')
    const s = summarize(await all(), 0, Date.now() + 1000)
    expect(s.moneyInByKind.cash).toBe(0)
    expect((await db.preorders.get(pid))!.status).toBe('cancelled')
  })

  it('supplier order: restocks existing items and creates new ones on arrival', async () => {
    const id = await saveItem({ name: 'Lipstick', categoryId: 'cat-x', unit: 'piece', sellPrice: Br(350), buyPrice: Br(200), lowStockAt: 3, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 2 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    const oid = await saveSupplierOrder({
      supplier: 'Merkato wholesaler', methodId: 'pm-cash', paid: 0,
      lines: [
        { itemId: id, variantId: v.id, name: 'Lipstick', qty: 10, unitCost: Br(230) },
        { name: 'Hair oil', qty: 6, unitCost: Br(150), sellPrice: Br(250), categoryId: 'cat-x', unit: 'piece' },
      ],
    })
    await receiveSupplierOrder(oid)
    expect((await db.variants.get(v.id))!.stockQty).toBe(12)
    expect((await db.items.get(id))!.buyPrice).toBe(Math.round((2 * Br(200) + 10 * Br(230)) / 12))
    const oil = (await db.items.toArray()).find((i) => i.name === 'Hair oil')!
    expect(oil.sellPrice).toBe(Br(250))
    expect((await db.variants.where('itemId').equals(oil.id).first())!.stockQty).toBe(6)
    const s = summarize(await all(), 0, Date.now() + 1000)
    expect(s.restockSpend).toBe(Br(2300 + 900))
    expect((await db.supplierOrders.get(oid))!.status).toBe('received')
    await receiveSupplierOrder(oid) // twice does nothing
    expect((await db.variants.get(v.id))!.stockQty).toBe(12)
  })

  it('sells by the kg and one-off items', async () => {
    const id = await saveItem({ name: 'Coffee', categoryId: 'cat-x', unit: 'kg', sellPrice: Br(800), buyPrice: Br(600), lowStockAt: 2, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 10 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1.5, unitPrice: Br(800) }, { itemId: '', variantId: '', qty: 1, unitPrice: Br(100), name: 'Gift wrap', unitCost: Br(20) }], methodId: 'pm-cash' })
    expect((await db.variants.get(v.id))!.stockQty).toBeCloseTo(8.5)
    const s = summarize(await all(), 0, Date.now() + 1000)
    expect(s.salesTotal).toBe(Br(1300))
    expect(s.gross).toBe(Br(1300 - 900 - 20))
  })

  it('expected cash in the drawer', async () => {
    const id = await saveItem({ name: 'Bag', categoryId: 'cat-x', unit: 'piece', sellPrice: Br(1000), buyPrice: Br(600), lowStockAt: 1, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 5 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 2, unitPrice: Br(1000) }], methodId: 'pm-cash' })
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1, unitPrice: Br(1000) }], methodId: 'pm-telebirr' })
    await saveExpense({ date: Date.now(), amount: Br(200), categoryId: 'exp-transport', methodId: 'pm-cash' })
    await restock({ itemId: id, qtyByVariant: { [v.id]: 1 }, totalPaid: Br(600), methodId: 'pm-cash' })
    const s = summarize(await all(), 0, Date.now() + 1000)
    expect(expectedCash(s, Br(500))).toBe(Br(500 + 2000 - 200 - 600))
  })

  it('repeats on the same day next month in either calendar', () => {
    const rent = new Date(2026, 11, 10).getTime() // Tahsas 1, 2019
    expect(toEthiopian(new Date(nextDue(rent, 'month', 'eth')))).toEqual({ year: 2019, month: 5, day: 1 })
    expect(new Date(nextDue(rent, 'month', 'greg')).toDateString()).toBe(new Date(2027, 0, 10).toDateString())
    expect(new Date(nextDue(new Date(2027, 0, 31).getTime(), 'month', 'greg')).toDateString()).toBe(new Date(2027, 1, 28).toDateString())
    // Nehase 15 → Meskerem 15 of the next year (Pagume is skipped)
    const nehase = new Date(2026, 7, 21).getTime()
    expect(toEthiopian(new Date(nehase))).toEqual({ year: 2018, month: 12, day: 15 })
    expect(toEthiopian(new Date(nextDue(nehase, 'month', 'eth')))).toEqual({ year: 2019, month: 1, day: 15 })
    expect(nextDue(rent, 'week', 'eth') - rent).toBe(7 * day)
  })

  it('repeating bills: paid makes an expense and moves the date, skip only moves the date', async () => {
    const start = new Date(2026, 11, 14).getTime()
    await saveRecurring({ amount: Br(8000), categoryId: 'exp-rent', methodId: 'pm-bank', note: 'Rent', every: 'month', nextDate: start })
    const r = (await db.recurring.toArray())[0]
    await payRecurring(r.id, 'greg', undefined, start + 3600_000)
    const exp = await db.expenses.toArray()
    expect(exp).toHaveLength(1)
    expect(exp[0].amount).toBe(Br(8000))
    expect(new Date((await db.recurring.get(r.id))!.nextDate).getMonth()).toBe(0) // January
    await skipRecurring(r.id, 'greg')
    expect(new Date((await db.recurring.get(r.id))!.nextDate).getMonth()).toBe(1) // February
    expect(await db.expenses.count()).toBe(1)
  })

  it('categories: shop types add starters once, her own names are not doubled', async () => {
    await addShopCategories(['fashion', 'grocery'])
    await addShopCategories(['fashion'])
    const items = await db.categories.where('kind').equals('item').toArray()
    expect(items.filter((c) => c.name === 'Bags')).toHaveLength(1)
    expect(items.some((c) => c.name === 'Grain and flour')).toBe(true)
    const a = await addCategory('item', 'Spices')
    const b = await addCategory('item', ' spices ')
    expect(a).toBe(b)
  })

  it('part amounts round to whole santim', async () => {
    const id = await saveItem({ name: 'Rice', categoryId: '', unit: 'kg', sellPrice: Br(95), buyPrice: Br(80), lowStockAt: 2, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 10 } })
    const v = (await db.variants.where('itemId').equals(id).toArray())[0]
    const sale = await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1.25, unitPrice: Br(95) + 33 }], methodId: 'pm-cash' })
    expect(Number.isInteger(sale.total)).toBe(true)
    expect((await db.variants.get(v.id))!.stockQty).toBeCloseTo(8.75)
  })
})
