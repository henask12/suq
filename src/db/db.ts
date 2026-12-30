import Dexie, { type EntityTable } from 'dexie'

/** Counted units take whole numbers; measured units (kg, litre, metre) take decimals. */
export type Unit = 'piece' | 'pair' | 'set' | 'pack' | 'kg' | 'litre' | 'metre'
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
  transportPrice?: number // extra cost per item to bring stock to the stall
  deliveryPrice?: number // extra delivery cost per item
  sellPrice: number
  lowestPrice?: number
  lowStockAt: number // per size/colour when the item has them
  sizes: string[]
  colours: string[]
  expiryDate?: number // earliest expiry of what is on the shelf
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

/** itemId and variantId are '' for a one-off item that is not in stock. */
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
  prepaid?: number // already received earlier as preorder prepayments
  preorderId?: string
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
  recurringId?: string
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
  orderId?: string // supplier order that brought the stock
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

/* ---------------------------------------------------------------- preorders */

export type Fulfilment = 'pickup' | 'self' | 'motor'
export type PreorderStatus = 'ordered' | 'ready' | 'out' | 'done' | 'cancelled'

export interface PreorderLine {
  itemId?: string // set when it is one of her items
  variantId?: string
  name: string
  detail?: string // size, colour or other wishes
  qty: number
  unitPrice: number
  unitCost?: number // for products she does not stock
}

/** Money taken before delivery. A refund on cancelling is a negative amount. */
export interface PreorderPayment {
  amount: number
  methodId: string
  date: number
}

export interface Preorder {
  id: string
  number: number // short number for talking about it, e.g. #12
  customerName: string
  phone?: string
  customerId?: string
  lines: PreorderLine[]
  payments: PreorderPayment[]
  fulfilment: Fulfilment
  address?: string
  deliveryFee?: number // charged to the customer
  riderName?: string
  riderPhone?: string
  riderCost?: number // paid to the motor rider
  dueDate?: number
  status: PreorderStatus
  note?: string
  saleId?: string
  createdAt: number
  updatedAt: number
}

/* ---------------------------------------------------------------- supplier orders */

export interface SupplierOrderLine {
  itemId?: string // existing item; otherwise a new product created on arrival
  variantId?: string
  name: string
  detail?: string
  qty: number
  unitCost: number
  // for a new product
  categoryId?: string
  unit?: Unit
  sellPrice?: number
}

export interface SupplierOrder {
  id: string
  number: number
  supplier: string
  phone?: string
  lines: SupplierOrderLine[]
  paid: number // paid so far (for her records)
  methodId: string
  expectedAt?: number
  status: 'ordered' | 'received' | 'cancelled'
  receivedAt?: number
  note?: string
  createdAt: number
}

/* ---------------------------------------------------------------- cash and repeats */

export interface CashUp {
  id: string
  day: number // local midnight
  openingFloat: number
  expected: number
  counted: number
  kept: number // left in the drawer for tomorrow
  notes?: Record<string, number> // count of each note or coin, in birr
  note?: string
  createdAt: number
}

export interface Recurring {
  id: string
  amount: number
  categoryId: string
  methodId: string
  note?: string
  every: 'week' | 'month'
  nextDate: number
  active: boolean
  createdAt: number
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
  preorders!: EntityTable<Preorder, 'id'>
  supplierOrders!: EntityTable<SupplierOrder, 'id'>
  cashups!: EntityTable<CashUp, 'id'>
  recurring!: EntityTable<Recurring, 'id'>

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
    this.version(2).stores({
      preorders: 'id, status, createdAt, dueDate, number',
      supplierOrders: 'id, status, createdAt, number',
      cashups: 'id, day',
      recurring: 'id, nextDate',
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
  'preorders',
  'supplierOrders',
  'cashups',
  'recurring',
] as const

export type TableName = (typeof ALL_TABLES)[number]
