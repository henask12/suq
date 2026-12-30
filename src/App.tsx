import { useCallback, useEffect, useRef, useState } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { BootScreen, UiProvider } from './components/ui'
import { ensureDefaults } from './db/seed'
import { AppProvider, useApp, useSettings } from './lib/app'
import { CartProvider } from './lib/cart'
import { tryAutoImportWebBackup } from './lib/backup'
import { isNativeApp } from './lib/native'
import CashUp from './screens/CashUp'
import Checkout from './screens/Checkout'
import CreditBook from './screens/CreditBook'
import CustomerDetail from './screens/CustomerDetail'
import ExpenseForm from './screens/ExpenseForm'
import Expenses from './screens/Expenses'
import Home from './screens/Home'
import ItemDetail from './screens/ItemDetail'
import ItemForm from './screens/ItemForm'
import LockScreen from './screens/LockScreen'
import Items from './screens/Items'
import PreorderDetail from './screens/PreorderDetail'
import PreorderForm from './screens/PreorderForm'
import Preorders from './screens/Preorders'
import Reports from './screens/Reports'
import Restock from './screens/Restock'
import SaleDetail from './screens/SaleDetail'
import Sales from './screens/Sales'
import Sell from './screens/Sell'
import Settings from './screens/Settings'
import Setup from './screens/Setup'
import StockAdjust from './screens/StockAdjust'
import SupplierOrderDetail from './screens/SupplierOrderDetail'
import SupplierOrderForm from './screens/SupplierOrderForm'
import SupplierOrders from './screens/SupplierOrders'

export default function App() {
  const [ready, setReady] = useState(false)
  const settings = useSettings()
  const [unlocked, setUnlocked] = useState(false)
  const hiddenAt = useRef(0)
  const unlock = useCallback(() => setUnlocked(true), [])
  const lastPin = useRef<string | undefined>(undefined)

  // Turning the PIN on from Settings should not lock her out straight away.
  useEffect(() => {
    if (settings === undefined) return
    if (lastPin.current === '' && settings.pinHash) setUnlocked(true)
    lastPin.current = settings.pinHash
  }, [settings])

  // Lock again when the app comes back after more than a minute away.
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 60_000) setUnlocked(false)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await ensureDefaults()
      await tryAutoImportWebBackup()
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    // Ask the browser not to clear her data when the phone runs low on space.
    if (settings?.setupDone) navigator.storage?.persist?.().catch(() => {})
  }, [settings?.setupDone])

  useEffect(() => {
    if (settings) document.documentElement.lang = settings.lang === 'am' ? 'am' : 'en'
  }, [settings])

  if (!ready || !settings) return <BootScreen />
  // A PIN set just now (in Settings or by restoring a backup) does not lock her out mid-task.
  const justSet = lastPin.current === '' && !!settings.pinHash
  const locked = !!settings.pinHash && settings.setupDone && !unlocked && !justSet

  return (
    <AppProvider settings={settings}>
      {locked ? (
        <LockScreen onUnlock={unlock} />
      ) : (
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
                  <Route path="/cashup" element={<CashUp />} />
                  <Route path="/preorders" element={<Preorders />} />
                  <Route path="/preorders/new" element={<PreorderForm />} />
                  <Route path="/preorders/:id" element={<PreorderDetail />} />
                  <Route path="/preorders/:id/edit" element={<PreorderForm />} />
                  <Route path="/orders" element={<SupplierOrders />} />
                  <Route path="/orders/new" element={<SupplierOrderForm />} />
                  <Route path="/orders/:id" element={<SupplierOrderDetail />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              ) : (
                <Setup />
              )}
            </HashRouter>
            {!isNativeApp() && <UpdateBanner />}
          </CartProvider>
        </UiProvider>
      )}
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
