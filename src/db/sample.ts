// Sample items and two weeks of made-up sales, so she can try the app before
// entering her own stock. Settings can clear it all again.

import { addDays, startOfDay } from '../lib/dates'
import { toEthiopian } from '../lib/ethiopian'
import { db, ALL_TABLES } from './db'
import {
  createSale, recordCreditPayment, restock, saveCustomer, saveExpense, saveItem, savePreorder, saveRecurring, saveSupplierOrder, variantKey,
  type CartLine,
} from './logic'
import { addShopCategories, ensureDefaults } from './seed'

const Br = (n: number) => n * 100

interface SampleItem {
  name: string
  cat: string
  unit: 'piece' | 'pair' | 'set'
  sell: number
  buy: number
  lowest?: number
  low: number
  expiresIn?: number // days, for cosmetics
  sizes?: string[]
  colours?: string[]
  each: number // opening stock per size/colour
}

const ITEMS: SampleItem[] = [
  { name: 'Leather handbag', cat: 'cat-bags', unit: 'piece', sell: 1800, buy: 1200, lowest: 1600, low: 1, colours: ['Black', 'Brown'], each: 6 },
  { name: 'Shoulder bag', cat: 'cat-bags', unit: 'piece', sell: 1200, buy: 800, lowest: 1050, low: 2, each: 14 },
  { name: 'Leather sandals', cat: 'cat-shoes', unit: 'pair', sell: 1600, buy: 1050, lowest: 1400, low: 1, sizes: ['37', '38', '39', '40', '41'], colours: ['Black', 'Brown'], each: 3 },
  { name: 'Sneakers', cat: 'cat-shoes', unit: 'pair', sell: 3200, buy: 2300, lowest: 2900, low: 1, sizes: ['38', '39', '40', '41', '42', '43'], each: 3 },
  { name: 'Summer dress', cat: 'cat-clothes', unit: 'piece', sell: 1500, buy: 950, lowest: 1300, low: 1, sizes: ['S', 'M', 'L', 'XL'], each: 4 },
  { name: 'T-shirt', cat: 'cat-clothes', unit: 'piece', sell: 650, buy: 380, lowest: 550, low: 1, sizes: ['S', 'M', 'L', 'XL'], each: 5 },
  { name: 'Cotton scarf', cat: 'cat-clothes', unit: 'piece', sell: 700, buy: 450, low: 1, colours: ['Red', 'Blue', 'Green'], each: 6 },
  { name: 'Earrings', cat: 'cat-jewelry', unit: 'pair', sell: 250, buy: 120, lowest: 200, low: 5, each: 30 },
  { name: 'Necklace', cat: 'cat-jewelry', unit: 'piece', sell: 450, buy: 230, lowest: 400, low: 3, each: 9 },
  { name: 'Lipstick', cat: 'cat-cosmetics', unit: 'piece', sell: 350, buy: 220, lowest: 300, low: 5, each: 26, expiresIn: 21 },
  { name: 'Body lotion', cat: 'cat-cosmetics', unit: 'piece', sell: 480, buy: 340, low: 3, each: 16, expiresIn: 120 },
  { name: 'Perfume 50ml', cat: 'cat-cosmetics', unit: 'piece', sell: 900, buy: 600, lowest: 800, low: 2, each: 12 },
]

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

export async function clearAllData() {
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) if (t !== 'settings') await db.table(t).clear()
  })
  await ensureDefaults()
  const types = (await db.settings.get('shopTypes'))?.value as string[] | undefined
  await addShopCategories(types?.length ? types : ['fashion'])
}

export async function loadSampleData(now = Date.now()) {
  await clearAllData()
  await addShopCategories(['fashion'])
  const rand = rng(20261214)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const today = startOfDay(now)
  const first = addDays(today, -15)
  const at = (day: number, hour: number, min = 0) => addDays(first, day) + hour * 3_600_000 + min * 60_000

  const ids: string[] = []
  for (const s of ITEMS) {
    const opening: Record<string, number> = {}
    for (const size of s.sizes ?? ['']) for (const colour of s.colours ?? ['']) opening[variantKey(size, colour)] = s.each
    ids.push(
      await saveItem(
        {
          name: s.name, categoryId: s.cat, unit: s.unit, sellPrice: Br(s.sell), buyPrice: Br(s.buy),
          lowestPrice: s.lowest ? Br(s.lowest) : undefined, lowStockAt: s.low,
          sizes: s.sizes ?? [], colours: s.colours ?? [], openingStock: opening,
          expiryDate: s.expiresIn ? addDays(today, s.expiresIn) : undefined,
        },
        at(0, 8),
      ),
    )
  }

  const hanna = await saveCustomer({ name: 'Hanna G.', phone: '' }, at(0, 9))
  const selam = await saveCustomer({ name: 'Selam T.' }, at(0, 9))
  const meron = await saveCustomer({ name: 'Meron A.' }, at(0, 9))

  const nowHour = new Date(now).getHours()
  for (let day = 1; day <= 15; day++) {
    const isToday = addDays(first, day) === today
    const sales = 4 + Math.floor(rand() * 5)
    for (let n = 0; n < sales; n++) {
      const hour = 9 + Math.floor((n / sales) * 10)
      if (isToday && hour > Math.max(9, nowHour - 1)) break
      const variants = await db.variants.toArray()
      const lines: CartLine[] = []
      const count = rand() < 0.65 ? 1 : 2
      for (let k = 0; k < count; k++) {
        const itemIndex = Math.floor(rand() * ITEMS.length)
        const spec = ITEMS[itemIndex]
        const choices = variants.filter((v) => v.itemId === ids[itemIndex] && v.stockQty > 0)
        if (!choices.length) continue
        const v = pick(choices)
        if (lines.some((l) => l.variantId === v.id)) continue
        const bargained = spec.sell >= 1000 && rand() < 0.5
        const price = bargained ? Br(spec.sell - 50 * (1 + Math.floor(rand() * 3))) : Br(spec.sell)
        const qty = spec.sell < 500 && rand() < 0.3 ? 2 : 1
        lines.push({ itemId: ids[itemIndex], variantId: v.id, qty: Math.min(qty, v.stockQty), unitPrice: price })
      }
      if (!lines.length) continue
      const r = rand()
      const credit = r > 0.95 && day < 14
      const methodId = credit ? 'pm-credit' : r < 0.46 ? 'pm-cash' : r < 0.86 ? 'pm-telebirr' : 'pm-bank'
      await createSale(
        {
          lines, methodId,
          customerId: credit ? pick([hanna, selam]) : undefined,
          bankName: methodId === 'pm-bank' ? pick(['CBE', 'CBE', 'Awash', 'Dashen']) : undefined,
        },
        at(day, hour, Math.floor(rand() * 50)),
      )
    }

    // Running costs.
    if (day % 2 === 0) await saveExpense({ date: at(day, 8, 30), amount: Br(200 + 20 * Math.floor(rand() * 5)), categoryId: 'exp-transport', methodId: 'pm-cash', note: 'Bajaj to Merkato and back' })
    if (day % 5 === 0) await saveExpense({ date: at(day, 10), amount: Br(120), categoryId: 'exp-packaging', methodId: 'pm-telebirr', note: 'Shopping bags' })
    const e = toEthiopian(new Date(addDays(first, day)))
    if (e.day === 1) await saveExpense({ date: at(day, 9), amount: Br(8000), categoryId: 'exp-rent', methodId: 'pm-bank', note: 'Stall rent' })
    if (day === 3) await saveExpense({ date: at(day, 11), amount: Br(300), categoryId: 'exp-airtime', methodId: 'pm-telebirr', note: 'Data bundle' })
    if (day === 6) await saveExpense({ date: at(day, 12), amount: Br(200), categoryId: 'exp-tax', methodId: 'pm-cash', note: 'Market fee' })

    if (day === 8) {
      const vs = await db.variants.toArray()
      for (const name of ['Earrings', 'Lipstick']) {
        const id = ids[ITEMS.findIndex((i) => i.name === name)]
        const v = vs.find((x) => x.itemId === id)!
        const spec = ITEMS.find((i) => i.name === name)!
        await restock({ itemId: id, qtyByVariant: { [v.id]: 12 }, totalPaid: Br(spec.buy * 12), methodId: 'pm-cash', supplier: 'Merkato wholesaler' }, at(day, 8))
      }
    }
  }

  // Older credit that is overdue, and some payments back.
  const necklace = ids[ITEMS.findIndex((i) => i.name === 'Necklace')]
  const nv = (await db.variants.where('itemId').equals(necklace).toArray())[0]
  if (nv.stockQty > 0) await createSale({ lines: [{ itemId: necklace, variantId: nv.id, qty: 1, unitPrice: Br(450) }], methodId: 'pm-credit', customerId: meron }, at(0, 15))
  const credit = await db.sales.where('customerId').equals(hanna).first()
  if (credit) await recordCreditPayment({ customerId: hanna, amount: Math.max(5000, Math.round(credit.total / 3 / 5000) * 5000), methodId: 'pm-telebirr', date: credit.createdAt + 86_400_000 })

  // A bill that repeats, a customer order she is waiting on, and stock on the way.
  await saveRecurring({ amount: Br(8000), categoryId: 'exp-rent', methodId: 'pm-bank', note: 'Stall rent', every: 'month', nextDate: addDays(today, 12) })
  const sneakers = ids[ITEMS.findIndex((i) => i.name === 'Sneakers')]
  const sv = (await db.variants.where('itemId').equals(sneakers).toArray()).find((v) => v.size === '43')
  await savePreorder(
    {
      customerName: 'Liya M.', phone: '0911 234 567',
      lines: [{ itemId: sneakers, variantId: sv?.id, name: 'Sneakers', detail: '43', qty: 1, unitPrice: Br(3200) }],
      fulfilment: 'motor', address: 'Bole, near Edna Mall', deliveryFee: Br(150), riderName: 'Dawit', riderPhone: '0922 345 678', riderCost: Br(120),
      dueDate: addDays(today, 2), firstPayment: { amount: Br(1000), methodId: 'pm-telebirr' },
    },
    at(13, 11),
  )
  await saveSupplierOrder(
    {
      supplier: 'Merkato wholesaler', phone: '0933 456 789', paid: Br(3000), methodId: 'pm-cash', expectedAt: addDays(today, 1),
      lines: [
        { itemId: sneakers, variantId: sv?.id, name: 'Sneakers', detail: '43', qty: 3, unitCost: Br(2300) },
        { name: 'Hair oil 100ml', qty: 12, unitCost: Br(150), sellPrice: Br(250), categoryId: 'cat-cosmetics', unit: 'piece' },
      ],
    },
    at(14, 10),
  )
}
