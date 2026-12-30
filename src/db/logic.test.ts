import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { creditBalances, summarize } from '../lib/reports'
import { db } from './db'
import { adjustStock, createSale, deleteItem, itemCost, recordCreditPayment, restock, returnLine, saveCustomer, saveExpense, saveItem, variantKey, voidSale } from './logic'
import { ensureDefaults } from './seed'

const Br = (n: number) => n * 100

async function loadAll() {
  return {
    sales: await db.sales.toArray(),
    returns: await db.returns.toArray(),
    expenses: await db.expenses.toArray(),
    moves: await db.stockMoves.toArray(),
    payments: await db.creditPayments.toArray(),
    methods: await db.paymentMethods.toArray(),
    items: await db.items.toArray(),
  }
}

describe('money and stock rules', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
    await ensureDefaults()
  })

  it('matches the worked example in the plan', async () => {
    // Buys 10 handbags at Br 900 (Br 9,000), sells 6 at Br 1,400, pays Br 300 transport.
    const bagId = await saveItem({ name: 'Handbag', categoryId: 'cat-bags', unit: 'piece', sellPrice: Br(1400), buyPrice: Br(900), lowStockAt: 2, sizes: [], colours: [] })
    const [variant] = await db.variants.where('itemId').equals(bagId).toArray()
    await restock({ itemId: bagId, qtyByVariant: { [variant.id]: 10 }, totalPaid: Br(9000), methodId: 'pm-cash' })
    for (let i = 0; i < 6; i++) await createSale({ lines: [{ itemId: bagId, variantId: variant.id, qty: 1, unitPrice: Br(1400) }], methodId: 'pm-cash' })
    await saveExpense({ date: Date.now(), amount: Br(300), categoryId: 'exp-transport', methodId: 'pm-cash' })

    const s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.salesTotal).toBe(Br(8400))
    expect(s.gross).toBe(Br(3000))
    expect(s.net).toBe(Br(2700))
    expect(s.cashGained).toBe(Br(-900))
    expect((await db.variants.get(variant.id))!.stockQty).toBe(4)
  })

  it('averages the buying price on restock', async () => {
    const id = await saveItem({ name: 'Bag', categoryId: 'cat-bags', unit: 'piece', sellPrice: Br(1500), buyPrice: Br(900), lowStockAt: 2, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 10 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    await restock({ itemId: id, qtyByVariant: { [v.id]: 10 }, totalPaid: Br(10000), methodId: 'pm-cash' })
    expect((await db.items.get(id))!.buyPrice).toBe(Br(950))
    expect((await db.variants.get(v.id))!.stockQty).toBe(20)
  })

  it('tracks sizes and colours separately', async () => {
    const id = await saveItem({
      name: 'Sandals', categoryId: 'cat-shoes', unit: 'pair', sellPrice: Br(1600), buyPrice: Br(1050), lowStockAt: 1,
      sizes: ['37', '38'], colours: ['Black', 'Brown'],
      openingStock: { [variantKey('37', 'Black')]: 2, [variantKey('38', 'Brown')]: 1 },
    })
    const vs = await db.variants.where('itemId').equals(id).toArray()
    expect(vs).toHaveLength(4)
    expect(vs.reduce((t, v) => t + v.stockQty, 0)).toBe(3)
    // Removing a size with no stock deletes it; a size with stock stays.
    await saveItem({ id, name: 'Sandals', categoryId: 'cat-shoes', unit: 'pair', sellPrice: Br(1600), buyPrice: Br(1050), lowStockAt: 1, sizes: ['38'], colours: ['Black', 'Brown'] })
    const after = await db.variants.where('itemId').equals(id).toArray()
    expect(after.map((v) => `${v.size}/${v.colour}`).sort()).toEqual(['37/Black', '38/Black', '38/Brown'])
  })

  it('handles bargaining, returns, voids and losses', async () => {
    const id = await saveItem({ name: 'Dress', categoryId: 'cat-clothes', unit: 'piece', sellPrice: Br(1500), buyPrice: Br(950), lowStockAt: 1, sizes: ['M'], colours: [], openingStock: { [variantKey('M', '')]: 5 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    const sale = await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 2, unitPrice: Br(1400) }], methodId: 'pm-telebirr', reference: 'ABC' })
    let s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.discounts).toBe(Br(200))
    expect(s.gross).toBe(Br(2800 - 1900))
    expect(s.moneyInByKind.mobile).toBe(Br(2800))

    await returnLine(sale.id, 0, 1, Br(1400), 'Wrong size')
    expect((await db.variants.get(v.id))!.stockQty).toBe(4)
    s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.salesTotal).toBe(Br(1400))
    expect(s.gross).toBe(Br(450))
    await expect(returnLine(sale.id, 0, 2, Br(2800))).rejects.toThrow()

    await voidSale(sale.id)
    expect((await db.variants.get(v.id))!.stockQty).toBe(5)
    s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.salesTotal).toBe(0)

    await adjustStock({ itemId: id, variantId: v.id, type: 'damaged', qty: 1 })
    await adjustStock({ itemId: id, variantId: v.id, type: 'correction', newCount: 6 })
    expect((await db.variants.get(v.id))!.stockQty).toBe(6)
    s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.losses).toBe(Br(950))
    expect(s.net).toBe(Br(-950))
  })

  it('keeps a credit book', async () => {
    const id = await saveItem({ name: 'Lipstick', categoryId: 'cat-cosmetics', unit: 'piece', sellPrice: Br(350), buyPrice: Br(220), lowStockAt: 3, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 20 } })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    const hanna = await saveCustomer({ name: 'Hanna G.' })
    const t0 = Date.now() - 20 * 86_400_000
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 4, unitPrice: Br(350) }], methodId: 'pm-credit', customerId: hanna, paidNow: Br(400) }, t0)
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 2, unitPrice: Br(350) }], methodId: 'pm-credit', customerId: hanna }, t0 + 86_400_000)
    await expect(createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1, unitPrice: Br(350) }], methodId: 'pm-credit' })).rejects.toThrow()

    let [b] = creditBalances(await db.customers.toArray(), await db.sales.toArray(), await db.returns.toArray(), await db.creditPayments.toArray())
    expect(b.owed).toBe(Br(1700))
    expect(b.oldestOpenAt).toBe(t0)

    await recordCreditPayment({ customerId: hanna, amount: Br(1000), methodId: 'pm-telebirr' })
    ;[b] = creditBalances(await db.customers.toArray(), await db.sales.toArray(), await db.returns.toArray(), await db.creditPayments.toArray())
    expect(b.owed).toBe(Br(700))
    expect(b.oldestOpenAt).toBe(t0 + 86_400_000) // the first sale is now paid off

    const s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.salesTotal).toBe(Br(2100))
    expect(s.creditGiven).toBe(Br(2100))
    expect(s.moneyIn).toBe(Br(1400)) // 400 paid at the sale + 1,000 later
  })

  it('adds transport and delivery into the item cost used for profit', async () => {
    const id = await saveItem({
      name: 'Scarf', categoryId: 'cat-clothes', unit: 'piece', sellPrice: Br(700), buyPrice: Br(400),
      transportPrice: Br(30), deliveryPrice: Br(20), lowStockAt: 1, sizes: [], colours: [],
      openingStock: { [variantKey('', '')]: 4 },
    })
    const item = (await db.items.get(id))!
    expect(itemCost(item)).toBe(Br(450))
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    const sale = await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1, unitPrice: Br(700) }], methodId: 'pm-cash' })
    expect(sale.lines[0].unitCost).toBe(Br(450))
    const s = summarize(await loadAll(), 0, Date.now() + 1000)
    expect(s.gross).toBe(Br(250))
  })

  it('deletes an item without removing its past sales', async () => {
    const id = await saveItem({
      name: 'Hat', categoryId: 'cat-clothes', unit: 'piece', sellPrice: Br(200), buyPrice: Br(80),
      lowStockAt: 1, sizes: [], colours: [], openingStock: { [variantKey('', '')]: 3 },
    })
    const [v] = await db.variants.where('itemId').equals(id).toArray()
    await createSale({ lines: [{ itemId: id, variantId: v.id, qty: 1, unitPrice: Br(200) }], methodId: 'pm-cash' })
    await deleteItem(id)
    expect(await db.items.get(id)).toBeUndefined()
    expect(await db.variants.where('itemId').equals(id).count()).toBe(0)
    expect(await db.stockMoves.where('itemId').equals(id).count()).toBe(0)
    expect((await db.sales.toArray())[0].lines[0].name).toBe('Hat')
  })
})
