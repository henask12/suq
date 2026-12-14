import { db, type Category, type PaymentMethod } from './db'

export const DEFAULT_ITEM_CATEGORIES: Category[] = [
  { id: 'cat-bags', kind: 'item', name: 'Bags', nameAm: 'ቦርሳ', sortOrder: 1 },
  { id: 'cat-shoes', kind: 'item', name: 'Shoes', nameAm: 'ጫማ', sortOrder: 2 },
  { id: 'cat-clothes', kind: 'item', name: 'Clothes', nameAm: 'ልብስ', sortOrder: 3 },
  { id: 'cat-jewelry', kind: 'item', name: 'Jewelry', nameAm: 'ጌጣጌጥ', sortOrder: 4 },
  { id: 'cat-cosmetics', kind: 'item', name: 'Cosmetics', nameAm: 'መዋቢያ', sortOrder: 5 },
]

/** Starter item categories for each kind of shop. She can pick more than one and add her own later. */
export const SHOP_TYPES: { id: string; name: string; nameAm: string; cats: [string, string, string][] }[] = [
  {
    id: 'fashion',
    name: 'Fashion',
    nameAm: 'ፋሽን',
    cats: DEFAULT_ITEM_CATEGORIES.map((c) => [c.id, c.name, c.nameAm!]),
  },
  {
    id: 'beauty',
    name: 'Beauty',
    nameAm: 'ውበት',
    cats: [
      ['cat-skin', 'Skin care', 'የቆዳ እንክብካቤ'],
      ['cat-hair', 'Hair care', 'የፀጉር እንክብካቤ'],
      ['cat-makeup', 'Makeup', 'ሜካፕ'],
      ['cat-perfume', 'Perfume', 'ሽቶ'],
    ],
  },
  {
    id: 'grocery',
    name: 'Groceries',
    nameAm: 'ሸቀጣ ሸቀጥ',
    cats: [
      ['cat-grain', 'Grain and flour', 'እህልና ዱቄት'],
      ['cat-oil', 'Oil and spices', 'ዘይትና ቅመም'],
      ['cat-drinks', 'Drinks', 'መጠጥ'],
      ['cat-food', 'Packaged food', 'የታሸገ ምግብ'],
      ['cat-soap', 'Soap and cleaning', 'ሳሙናና ማጽጃ'],
    ],
  },
  {
    id: 'electronics',
    name: 'Phones and electronics',
    nameAm: 'ስልክና ኤሌክትሮኒክስ',
    cats: [
      ['cat-phones', 'Phones', 'ስልክ'],
      ['cat-accessories', 'Accessories', 'መለዋወጫ'],
      ['cat-chargers', 'Chargers and cables', 'ቻርጀርና ገመድ'],
      ['cat-audio', 'Earphones and speakers', 'ኤርፎንና ስፒከር'],
    ],
  },
  {
    id: 'fabric',
    name: 'Fabric and traditional clothes',
    nameAm: 'ጨርቅና የባህል ልብስ',
    cats: [
      ['cat-fabric', 'Fabric', 'ጨርቅ'],
      ['cat-kemis', 'Habesha kemis', 'የሀበሻ ቀሚስ'],
      ['cat-netela', 'Netela and gabi', 'ነጠላና ጋቢ'],
      ['cat-sewing', 'Thread and buttons', 'ክርና ቁልፍ'],
    ],
  },
  {
    id: 'other',
    name: 'Something else',
    nameAm: 'ሌላ',
    cats: [['cat-general', 'General', 'ጠቅላላ']],
  },
]

/** Adds the starter categories for the chosen kinds of shop (skips ones she already has). */
export async function addShopCategories(typeIds: string[]) {
  await db.transaction('rw', db.categories, async () => {
    const have = await db.categories.where('kind').equals('item').toArray()
    const names = new Set(have.map((c) => c.name.toLowerCase()))
    let order = have.reduce((m, c) => Math.max(m, c.sortOrder), 0)
    for (const type of SHOP_TYPES.filter((x) => typeIds.includes(x.id)))
      for (const [id, name, nameAm] of type.cats) {
        if (names.has(name.toLowerCase()) || (await db.categories.get(id))) continue
        names.add(name.toLowerCase())
        await db.categories.add({ id, kind: 'item', name, nameAm, sortOrder: ++order })
      }
  })
}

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

/** Adds the expense categories and payment methods the first time the app opens.
 *  Item categories come from the kind of shop she picks in setup. */
export async function ensureDefaults() {
  await db.transaction('rw', db.categories, db.paymentMethods, async () => {
    if ((await db.categories.where('kind').equals('expense').count()) === 0) {
      await db.categories.bulkAdd(DEFAULT_EXPENSE_CATEGORIES)
    }
    if ((await db.paymentMethods.count()) === 0) {
      await db.paymentMethods.bulkAdd(DEFAULT_METHODS)
    }
  })
}
