import { useEffect, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { UiProvider } from './components/ui'
import { ensureDefaults } from './db/seed'
import { AppProvider, useApp, useSettings } from './lib/app'
import { CartProvider } from './lib/cart'
import Checkout from './screens/Checkout'
import CreditBook from './screens/CreditBook'
import CustomerDetail from './screens/CustomerDetail'
import ExpenseForm from './screens/ExpenseForm'
import Expenses from './screens/Expenses'
import Home from './screens/Home'
import ItemDetail from './screens/ItemDetail'
import ItemForm from './screens/ItemForm'
import Items from './screens/Items'
import Reports from './screens/Reports'
import Restock from './screens/Restock'
import SaleDetail from './screens/SaleDetail'
import Sales from './screens/Sales'
import Sell from './screens/Sell'
import Settings from './screens/Settings'
import Setup from './screens/Setup'
import StockAdjust from './screens/StockAdjust'

export default function App() {
  const [ready, setReady] = useState(false)
  const settings = useSettings()

  useEffect(() => {
    ensureDefaults().then(() => setReady(true))
  }, [])

  useEffect(() => {
    // Ask the browser not to clear her data when the phone runs low on space.
    if (settings?.setupDone) navigator.storage?.persist?.().catch(() => {})
  }, [settings?.setupDone])

  useEffect(() => {
    if (settings) document.documentElement.lang = settings.lang === 'am' ? 'am' : 'en'
  }, [settings])

  if (!ready || !settings) return null

  return (
    <AppProvider settings={settings}>
      <UiProvider>
        <CartProvider>
          <HashRouter>
            {settings.setupDone ? (
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/sell" element={<Sell />} />
                <Route path="/sell/checkout" element={<Checkout />} />
                <Route path="/sales" element={<Sales />} />
                <Route path="/sales/:id" element={<SaleDetail />} />
                <Route path="/items" element={<Items />} />
                <Route path="/items/new" element={<ItemForm />} />
                <Route path="/items/:id" element={<ItemDetail />} />
                <Route path="/items/:id/edit" element={<ItemForm />} />
                <Route path="/items/:id/restock" element={<Restock />} />
                <Route path="/items/:id/adjust" element={<StockAdjust />} />
                <Route path="/expenses" element={<Expenses />} />
                <Route path="/expenses/new" element={<ExpenseForm />} />
                <Route path="/expenses/:id" element={<ExpenseForm />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/credit" element={<CreditBook />} />
                <Route path="/credit/:id" element={<CustomerDetail />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            ) : (
              <Setup />
            )}
          </HashRouter>
          <UpdateBanner />
        </CartProvider>
      </UiProvider>
    </AppProvider>
  )
}

function UpdateBanner() {
  const { t } = useApp()
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div className="fixed inset-x-0 top-0 z-[80] mx-auto flex max-w-[480px] items-center gap-3 bg-night px-4 pt-[calc(10px+env(safe-area-inset-top))] pb-2.5 text-white">
      <p className="flex-1 text-sm font-semibold">{t('A new version of Suq is ready.')}</p>
      <button type="button" onClick={() => updateServiceWorker(true)} className="h-9 rounded-full bg-brand px-4 text-sm font-bold">
        {t('Update')}
      </button>
    </div>
  )
}
