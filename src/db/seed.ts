import { db, type Category, type PaymentMethod } from './db'

export const DEFAULT_ITEM_CATEGORIES: Category[] = [
  { id: 'cat-bags', kind: 'item', name: 'Bags', nameAm: 'ቦርሳ', sortOrder: 1 },
  { id: 'cat-shoes', kind: 'item', name: 'Shoes', nameAm: 'ጫማ', sortOrder: 2 },
  { id: 'cat-clothes', kind: 'item', name: 'Clothes', nameAm: 'ልብስ', sortOrder: 3 },
  { id: 'cat-jewelry', kind: 'item', name: 'Jewelry', nameAm: 'ጌጣጌጥ', sortOrder: 4 },
  { id: 'cat-cosmetics', kind: 'item', name: 'Cosmetics', nameAm: 'መዋቢያ', sortOrder: 5 },
]

export const DEFAULT_EXPENSE_CATEGORIES: Category[] = [
  { id: 'exp-rent', kind: 'expense', name: 'Stall rent', nameAm: 'የሱቅ ኪራይ', sortOrder: 1 },
  { id: 'exp-tax', kind: 'expense', name: 'Taxes and fees', nameAm: 'ግብርና ክፍያዎች', sortOrder: 2 },
  { id: 'exp-transport', kind: 'expense', name: 'Transport', nameAm: 'ትራንስፖርት', sortOrder: 3 },
  { id: 'exp-packaging', kind: 'expense', name: 'Packaging bags', nameAm: 'ፌስታልና ማሸጊያ', sortOrder: 4 },
  { id: 'exp-airtime', kind: 'expense', name: 'Airtime and data', nameAm: 'የአየር ሰዓትና ዳታ', sortOrder: 5 },
  { id: 'exp-power', kind: 'expense', name: 'Electricity', nameAm: 'መብራት', sortOrder: 6 },
  { id: 'exp-wages', kind: 'expense', name: 'Wages', nameAm: 'ደመወዝ', sortOrder: 7 },
  { id: 'exp-other', kind: 'expense', name: 'Other', nameAm: 'ሌላ', sortOrder: 8 },
]

export const DEFAULT_BANKS = ['CBE', 'Awash', 'Dashen', 'Abyssinia', 'Other']

export const DEFAULT_METHODS: PaymentMethod[] = [
  { id: 'pm-cash', kind: 'cash', name: 'Cash', nameAm: 'ጥሬ ገንዘብ', active: true, sortOrder: 1 },
  { id: 'pm-telebirr', kind: 'mobile', name: 'telebirr', active: true, sortOrder: 2 },
  { id: 'pm-bank', kind: 'bank', name: 'Bank', nameAm: 'ባንክ', active: true, sortOrder: 3, banks: DEFAULT_BANKS },
  { id: 'pm-credit', kind: 'credit', name: 'Credit', nameAm: 'ዱቤ', active: true, sortOrder: 4 },
]

/** Adds the starter categories and payment methods the first time the app opens. */
export async function ensureDefaults() {
  await db.transaction('rw', db.categories, db.paymentMethods, async () => {
    if ((await db.categories.count()) === 0) {
      await db.categories.bulkAdd([...DEFAULT_ITEM_CATEGORIES, ...DEFAULT_EXPENSE_CATEGORIES])
    }
    if ((await db.paymentMethods.count()) === 0) {
      await db.paymentMethods.bulkAdd(DEFAULT_METHODS)
    }
  })
}
