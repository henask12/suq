import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronRight, Download, Share2, Smartphone, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Page, Segmented, Sheet, TextInput, useUi } from '../components/ui'
import { db, type Category } from '../db/db'
import { setSetting } from '../db/logic'
import { clearAllData, loadSampleData } from '../db/sample'
import { useApp } from '../lib/app'
import { exportCsv, makeBackup, restoreBackup, shareOrDownload } from '../lib/backup'
import { useBalances, useCategories, useMethods } from '../lib/data'
import { daysBetween } from '../lib/dates'
import { canInstall, isInstalled, onInstallChange, promptInstall } from '../lib/install'
import { uid } from '../lib/money'

type Editor = null | 'name' | 'payments' | 'item-cats' | 'expense-cats' | 'low'

export default function Settings() {
  const { t, lang, cal, date, settings, label } = useApp()
  const { toast, confirm } = useUi()
  const methods = useMethods(true)
  const itemCats = useCategories('item')
  const expenseCats = useCategories('expense')
  const balances = useBalances()
  const counts = useLiveQuery(async () => ({ items: await db.items.count(), sales: await db.sales.count() }))
  const [editor, setEditor] = useState<Editor>(null)
  const [busy, setBusy] = useState(false)
  const [installable, setInstallable] = useState(canInstall())
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => onInstallChange(() => setInstallable(canInstall())), [])

  const backupDays = settings.lastBackupAt ? daysBetween(settings.lastBackupAt, Date.now()) : null

  const backup = async () => {
    setBusy(true)
    try {
      const file = await makeBackup()
      const how = await shareOrDownload(file, t('Suq backup'))
      if (how !== 'cancelled') {
        await setSetting('lastBackupAt', Date.now())
        toast(how === 'shared' ? t('Backup shared') : t('Backup saved to Downloads'))
      }
    } catch {
      toast(t('Something went wrong. Please try again.'))
    }
    setBusy(false)
  }

  const restore = async (f: File) => {
    const ok = await confirm({
      title: t('Restore this backup?'),
      body: t('Everything on this phone will be replaced by what is in the backup file.'),
      yes: t('Restore'),
      danger: true,
    })
    if (!ok) return
    try {
      await restoreBackup(f)
      toast(t('Backup restored'))
    } catch (e) {
      toast(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'))
    }
  }

  const csv = async (kind: 'sales' | 'expenses' | 'items') => {
    const f = await exportCsv(kind, cal, lang)
    await shareOrDownload(f, f.name)
  }

  const activeNames = (methods ?? []).filter((m) => m.active).map((m) => label(m)).join(', ')
  const people = balances?.length ?? 0

  return (
    <Page back="/" title={t('Settings')}>
      <Card className="flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center gap-2.5">
          <span className={`flex size-10 flex-none items-center justify-center rounded-xl ${backupDays === null || backupDays > 7 ? 'bg-warn-tint text-[#a85f00]' : 'bg-brand-tint text-brand'}`}>
            <Download size={20} aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-bold">{t('Backup')}</h2>
            <p className={`text-[13px] font-semibold ${backupDays === null || backupDays > 7 ? 'text-warn' : 'text-brand'}`}>
              {backupDays === null
                ? t('No backup yet')
                : backupDays === 0
                  ? t('Last backup today')
                  : t('Last backup {d}, {n} days ago', { d: date(settings.lastBackupAt, false), n: backupDays })}
            </p>
          </div>
        </div>
        <Button size="md" onClick={backup} disabled={busy}>
          <Share2 size={18} aria-hidden />
          {t('Back up and share')}
        </Button>
        <p className="text-[13px] leading-snug text-muted">
          {t('Saves everything in one file. Send it to Telegram, Google Drive or yourself, so a lost phone never means lost records.')}
        </p>
        <Button tone="secondary" size="md" onClick={() => fileRef.current?.click()}>
          <Upload size={18} aria-hidden />
          {t('Restore from a backup file')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) restore(f)
          }}
        />
      </Card>

      <Card className="flex flex-col gap-3 p-3.5">
        <div>
          <h2 className="mb-1.5 text-sm font-semibold text-muted">{t('Language')}</h2>
          <Segmented
            value={lang}
            onChange={(v) => setSetting('lang', v)}
            options={[
              { value: 'en', label: 'English' },
              { value: 'am', label: 'አማርኛ' },
            ]}
          />
        </div>
        <div>
          <h2 className="mb-1.5 text-sm font-semibold text-muted">{t('Calendar')}</h2>
          <Segmented
            value={cal}
            onChange={(v) => setSetting('cal', v)}
            options={[
              { value: 'eth', label: t('Ethiopian') },
              { value: 'greg', label: t('Gregorian') },
            ]}
          />
        </div>
        <p className="rounded-xl bg-ground px-3 py-2.5 text-[13.5px]">
          <span className="text-muted">{t('Preview:')}</span> <b>{t('Sales today')}</b> · {date(Date.now())}
        </p>
      </Card>

      <Card className="px-3.5">
        <Row label={t('Stall name')} value={settings.stallName || t('Not set')} onClick={() => setEditor('name')} />
        <Row label={t('Payments')} value={activeNames} onClick={() => setEditor('payments')} />
        <Row label={t('People on credit')} value={String(people)} to="/credit" />
        <Row label={t('Item categories')} value={String(itemCats?.length ?? 0)} onClick={() => setEditor('item-cats')} />
        <Row label={t('Expense categories')} value={String(expenseCats?.length ?? 0)} onClick={() => setEditor('expense-cats')} />
        <Row label={t('Low-stock alert')} value={t('{n} or fewer', { n: settings.lowStockDefault })} onClick={() => setEditor('low')} last />
      </Card>

      <Card className="p-3.5">
        <h2 className="mb-2.5 text-[15px] font-bold">{t('Export to a spreadsheet (CSV)')}</h2>
        <div className="grid grid-cols-3 gap-2">
          {(['sales', 'expenses', 'items'] as const).map((k) => (
            <Button key={k} tone="secondary" size="md" onClick={() => csv(k)} className="!px-1 text-[14px]">
              {k === 'sales' ? t('Sales') : k === 'expenses' ? t('Expenses') : t('Items')}
            </Button>
          ))}
        </div>
      </Card>

      <Card className="px-3.5">
        {isInstalled() ? (
          <p className="flex min-h-[52px] items-center gap-2.5 border-b border-rule text-sm text-muted">
            <Check size={20} className="text-brand" aria-hidden />
            {t('Installed on this phone')}
          </p>
        ) : installable ? (
          <button type="button" onClick={() => promptInstall()} className="flex h-[52px] w-full items-center gap-2.5 border-b border-rule text-[15px] font-semibold text-brand">
            <Smartphone size={20} aria-hidden />
            {t('Install on home screen')}
          </button>
        ) : (
          <p className="flex min-h-[52px] items-center gap-2.5 border-b border-rule py-2 text-[13.5px] leading-snug text-muted">
            <Smartphone size={20} className="flex-none" aria-hidden />
            {t('To install: open the browser menu and choose "Install app" or "Add to Home screen".')}
          </p>
        )}
        <p className="flex min-h-[52px] items-center gap-2.5 text-sm text-muted">
          <Check size={20} className="text-brand" aria-hidden />
          <span className="flex-1">{t('Data kept on this phone, works offline')}</span>
          <span>Suq 1.0</span>
        </p>
      </Card>

      <Card className="flex flex-col gap-2 p-3.5">
        <h2 className="text-[15px] font-bold">{t('Sample data')}</h2>
        <p className="text-[13px] leading-snug text-muted">{t('Try the app with made-up items and two weeks of sales, then delete it all before you start for real.')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            tone="secondary"
            size="md"
            disabled={busy}
            onClick={async () => {
              if (counts && (counts.items || counts.sales)) {
                const ok = await confirm({ title: t('Replace everything with sample data?'), body: t('Your own items, sales and expenses will be deleted.'), yes: t('Load sample'), danger: true })
                if (!ok) return
              }
              setBusy(true)
              await loadSampleData()
              setBusy(false)
              toast(t('Sample data loaded'))
            }}
            className="text-[14px]"
          >
            {t('Load sample')}
          </Button>
          <Button
            tone="danger"
            size="md"
            onClick={async () => {
              const ok = await confirm({
                title: t('Delete all data?'),
                body: t('All items, sales, expenses and credit records on this phone will be deleted. This cannot be undone.'),
                yes: t('Delete all'),
                danger: true,
              })
              if (!ok) return
              await clearAllData()
              toast(t('All data deleted'))
            }}
            className="text-[14px]"
          >
            {t('Delete all')}
          </Button>
        </div>
      </Card>

      <NameEditor open={editor === 'name'} onClose={() => setEditor(null)} />
      <PaymentsEditor open={editor === 'payments'} onClose={() => setEditor(null)} />
      <CategoryEditor open={editor === 'item-cats'} kind="item" list={itemCats ?? []} onClose={() => setEditor(null)} />
      <CategoryEditor open={editor === 'expense-cats'} kind="expense" list={expenseCats ?? []} onClose={() => setEditor(null)} />
      <LowEditor open={editor === 'low'} onClose={() => setEditor(null)} />
    </Page>
  )
}

function Row({ label, value, onClick, to, last = false }: { label: string; value: string; onClick?: () => void; to?: string; last?: boolean }) {
  const body: ReactNode = (
    <>
      <span className="flex-none text-[15px] font-semibold">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[13.5px] text-muted">{value}</span>
      <ChevronRight size={18} className="flex-none text-faint" aria-hidden />
    </>
  )
  const cls = `flex h-[52px] w-full items-center gap-2.5 text-left ${last ? '' : 'border-b border-rule'}`
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  )
}

function NameEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, settings } = useApp()
  const [v, setV] = useState(settings.stallName)
  useEffect(() => setV(settings.stallName), [open, settings.stallName])
  return (
    <Sheet open={open} onClose={onClose} title={t('Stall name')}>
      <div className="flex flex-col gap-3">
        <TextInput aria-label={t('Stall name')} value={v} onChange={(e) => setV(e.target.value)} placeholder={t('Your stall name')} />
        <Button
          onClick={async () => {
            await setSetting('stallName', v.trim())
            onClose()
          }}
        >
          {t('Save')}
        </Button>
      </div>
    </Sheet>
  )
}

function LowEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, settings } = useApp()
  const [v, setV] = useState(String(settings.lowStockDefault))
  useEffect(() => setV(String(settings.lowStockDefault)), [open, settings.lowStockDefault])
  return (
    <Sheet open={open} onClose={onClose} title={t('Low-stock alert')}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{t('New items without sizes warn you when stock reaches this number. Each item can have its own number.')}</p>
        <TextInput inputMode="numeric" aria-label={t('Low-stock alert')} value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} />
        <Button
          onClick={async () => {
            await setSetting('lowStockDefault', Math.max(0, Number.parseInt(v, 10) || 0))
            onClose()
          }}
        >
          {t('Save')}
        </Button>
      </div>
    </Sheet>
  )
}

function PaymentsEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, label } = useApp()
  const methods = useMethods(true)
  const bank = methods?.find((m) => m.kind === 'bank')
  const [newBank, setNewBank] = useState('')
  const addBank = async () => {
    const name = newBank.trim()
    if (!bank || !name || bank.banks?.includes(name)) return
    const list = (bank.banks ?? []).filter((b) => b !== 'Other')
    await db.paymentMethods.update(bank.id, { banks: [...list, name, 'Other'] })
    setNewBank('')
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('Payments')}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-2">
          {methods?.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.active}
              onClick={() => {
                const others = methods.filter((x) => x.active && x.id !== m.id && x.kind !== 'credit')
                if (m.active && m.kind !== 'credit' && others.length === 0) return // keep at least one way to be paid
                db.paymentMethods.update(m.id, { active: !m.active })
              }}
              className={`flex h-12 items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-semibold ${
                m.active ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
              }`}
            >
              <span className={`flex size-5 items-center justify-center rounded-md ${m.active ? 'bg-brand text-white' : 'shadow-[inset_0_0_0_1.5px_#9aa39d]'}`}>
                {m.active && <Check size={14} strokeWidth={3.2} aria-hidden />}
              </span>
              {label(m)}
            </button>
          ))}
        </div>
        {bank && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted">{t('Banks to choose from')}</h3>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {bank.banks?.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => b !== 'Other' && db.paymentMethods.update(bank.id, { banks: bank.banks!.filter((x) => x !== b) })}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[13.5px] font-semibold shadow-[inset_0_0_0_1px_var(--color-line)]"
                  aria-label={b === 'Other' ? b : t('Remove {x}', { x: b })}
                >
                  {b === 'Other' ? t('Other') : b}
                  {b !== 'Other' && <span aria-hidden className="text-faint">×</span>}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <TextInput aria-label={t('Add a bank')} placeholder={t('Add a bank')} value={newBank} onChange={(e) => setNewBank(e.target.value)} />
              <Button tone="secondary" size="md" onClick={addBank} className="h-[52px] flex-none">
                {t('Add')}
              </Button>
            </div>
          </div>
        )}
        <Button onClick={onClose}>{t('Done')}</Button>
      </div>
    </Sheet>
  )
}

function CategoryEditor({ open, kind, list, onClose }: { open: boolean; kind: Category['kind']; list: Category[]; onClose: () => void }) {
  const { t, label, lang } = useApp()
  const { confirm, toast } = useUi()
  const [name, setName] = useState('')
  const add = async () => {
    if (!name.trim()) return
    await db.categories.add({ id: uid(), kind, name: name.trim(), sortOrder: list.length + 1 })
    setName('')
  }
  const remove = async (c: Category) => {
    const used = kind === 'item' ? await db.items.where('categoryId').equals(c.id).count() : await db.expenses.where('categoryId').equals(c.id).count()
    if (used > 0) {
      toast(t('{x} is still used, so it cannot be removed.', { x: label(c) }))
      return
    }
    if (await confirm({ title: t('Remove {x}?', { x: label(c) }), yes: t('Remove'), danger: true })) await db.categories.delete(c.id)
  }
  return (
    <Sheet open={open} onClose={onClose} title={kind === 'item' ? t('Item categories') : t('Expense categories')}>
      <div className="flex flex-col gap-3">
        <div className="rounded-xl border border-line px-3">
          {list.map((c, i) => (
            <div key={c.id} className={`flex h-12 items-center gap-2 ${i < list.length - 1 ? 'border-b border-rule' : ''}`}>
              <input
                aria-label={t('Name')}
                defaultValue={lang === 'am' && c.nameAm ? c.nameAm : c.name}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (!v) return
                  db.categories.update(c.id, lang === 'am' ? { nameAm: v } : { name: v })
                }}
                className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none"
              />
              <button type="button" onClick={() => remove(c)} className="h-10 px-2 text-sm font-semibold text-danger">
                {t('Remove')}
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <TextInput aria-label={t('New category')} placeholder={t('New category')} value={name} onChange={(e) => setName(e.target.value)} />
          <Button tone="secondary" size="md" onClick={add} className="h-[52px] flex-none">
            {t('Add')}
          </Button>
        </div>
        <Button onClick={onClose}>{t('Done')}</Button>
      </div>
    </Sheet>
  )
}
