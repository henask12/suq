import Dexie, { type EntityTable } from 'dexie'

export type Unit = 'piece' | 'pair' | 'set'
export type MethodKind = 'cash' | 'mobile' | 'bank' | 'credit'
export type MoveType =
  | 'opening'
  | 'restock'
  | 'sale'
  | 'void'
  | 'return'
  | 'damaged'
  | 'lost'
  | 'correction'

/** Money fields are whole santim. Timestamps are ms since epoch. */
export interface Item {
  id: string
  name: string
  categoryId: string
  unit: Unit
  photo?: Blob
  buyPrice: number // average buying price of what is on the shelf
  sellPrice: number
  lowestPrice?: number
  lowStockAt: number // per size/colour when the item has them
  sizes: string[]
  colours: string[]
  archived: boolean
  createdAt: number
  updatedAt: number
}

export interface Variant {
  id: string
  itemId: string
  size: string // '' when the item has no sizes
  colour: string // '' when the item has no colours
  stockQty: number
}

export interface SaleLine {
  itemId: string
  variantId: string
  name: string
  variantLabel: string
  qty: number
  listPrice: number
  unitPrice: number
  unitCost: number
}

export interface Sale {
  id: string
  createdAt: number
  lines: SaleLine[]
  total: number
  methodId: string
  bankName?: string
  reference?: string
  cashReceived?: number
  customerId?: string // set for credit sales
  status: 'completed' | 'voided'
  voidReason?: string
  note?: string
}

export interface SaleReturn {
  id: string
  saleId: string
  lineIndex: number
  qty: number
  refund: number
  reason?: string
  createdAt: number
}

export interface Customer {
  id: string
  name: string
  phone?: string
  note?: string
  createdAt: number
}

export interface CreditPayment {
  id: string
  customerId: string
  amount: number
  methodId: string
  date: number
  saleId?: string // set when paid at the moment of a credit sale
  note?: string
}

export interface Expense {
  id: string
  date: number
  amount: number
  categoryId: string
  methodId: string
  note?: string
  createdAt: number
}

export interface StockMove {
  id: string
  itemId: string
  variantId: string
  type: MoveType
  qtyChange: number
  unitCost: number
  totalCost: number
  methodId?: string // how a restock was paid
  supplier?: string
  saleId?: string
  note?: string
  createdAt: number
}

export interface Category {
  id: string
  kind: 'item' | 'expense'
  name: string
  nameAm?: string
  sortOrder: number
}

export interface PaymentMethod {
  id: string
  kind: MethodKind
  name: string
  nameAm?: string
  active: boolean
  sortOrder: number
  banks?: string[]
}

export interface Setting {
  key: string
  value: unknown
}

export class SuqDB extends Dexie {
  items!: EntityTable<Item, 'id'>
  variants!: EntityTable<Variant, 'id'>
  sales!: EntityTable<Sale, 'id'>
  returns!: EntityTable<SaleReturn, 'id'>
  customers!: EntityTable<Customer, 'id'>
  creditPayments!: EntityTable<CreditPayment, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  stockMoves!: EntityTable<StockMove, 'id'>
  categories!: EntityTable<Category, 'id'>
  paymentMethods!: EntityTable<PaymentMethod, 'id'>
  settings!: EntityTable<Setting, 'key'>

  constructor(name = 'suq') {
    super(name)
    this.version(1).stores({
      items: 'id, categoryId, name',
      variants: 'id, itemId',
      sales: 'id, createdAt, customerId, methodId',
      returns: 'id, saleId, createdAt',
      customers: 'id, name',
      creditPayments: 'id, customerId, date, saleId',
      expenses: 'id, date, categoryId',
      stockMoves: 'id, itemId, variantId, createdAt, type',
      categories: 'id, kind',
      paymentMethods: 'id, kind',
      settings: 'key',
    })
  }
}

export const db = new SuqDB()

export const ALL_TABLES = [
  'items',
  'variants',
  'sales',
  'returns',
  'customers',
  'creditPayments',
  'expenses',
  'stockMoves',
  'categories',
  'paymentMethods',
  'settings',
] as const

export type TableName = (typeof ALL_TABLES)[number]
