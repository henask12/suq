import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export interface CartEntry {
  itemId: string // '' for a one-off item that is not in her list
  variantId: string // a made-up key for one-off items
  qty: number
  unitPrice: number // agreed price, santim
  name?: string // one-off item
  detail?: string // one-off item
  unitCost?: number // one-off item: what she paid for it
}

interface CartCtx {
  lines: CartEntry[]
  count: number
  add: (e: Omit<CartEntry, 'qty'>, qty?: number) => void
  setQty: (variantId: string, qty: number) => void
  setPrice: (variantId: string, unitPrice: number) => void
  clear: () => void
}

const KEY = 'suq-cart'
const Ctx = createContext<CartCtx | null>(null)

function load(): CartEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as CartEntry[]) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartEntry[]>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(lines))
    } catch {
      /* storage can be unavailable; the cart then lives only in memory */
    }
  }, [lines])

  const value = useMemo<CartCtx>(
    () => ({
      lines,
      count: lines.reduce((t, l) => t + l.qty, 0),
      add: (e, qty = 1) =>
        setLines((ls) => {
          const found = ls.find((l) => l.variantId === e.variantId)
          if (found) return ls.map((l) => (l.variantId === e.variantId ? { ...l, qty: l.qty + qty } : l))
          return [...ls, { ...e, qty }]
        }),
      setQty: (variantId, qty) =>
        setLines((ls) =>
          qty <= 0 ? ls.filter((l) => l.variantId !== variantId) : ls.map((l) => (l.variantId === variantId ? { ...l, qty } : l)),
        ),
      setPrice: (variantId, unitPrice) =>
        setLines((ls) => ls.map((l) => (l.variantId === variantId ? { ...l, unitPrice } : l))),
      clear: () => setLines([]),
    }),
    [lines],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useCart() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCart outside CartProvider')
  return c
}
