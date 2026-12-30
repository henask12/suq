import { Check, Store, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button, Chip, ChipRow, Segmented, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { setSetting } from '../db/logic'
import { loadSampleData } from '../db/sample'
import { SHOP_TYPES, addShopCategories } from '../db/seed'
import { useApp } from '../lib/app'
import { restoreBackup } from '../lib/backup'
import { useMethods } from '../lib/data'

export default function Setup() {
  const { t, lang, cal, date, label } = useApp()
  const { toast } = useUi()
  const methods = useMethods(true)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [types, setTypes] = useState<string[]>(['fashion'])
  const backupRef = useRef<HTMLInputElement>(null)

  const importBackup = async (file: File) => {
    setBusy(true)
    try {
      await restoreBackup(file)
      toast(t('Backup restored'))
    } catch (e) {
      toast(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'))
      setBusy(false)
    }
  }

  const finish = async (sample: boolean) => {
    setBusy(true)
    try {
      await setSetting('shopTypes', types)
      await addShopCategories(types)
      if (sample) await loadSampleData()
      await setSetting('stallName', name.trim())
      await setSetting('setupDone', true)
    } catch {
      toast(t('Something went wrong. Please try again.'))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-5 px-4 pt-[calc(28px+env(safe-area-inset-top))] pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-3.5">
        <span className="flex size-14 flex-none items-center justify-center rounded-2xl bg-brand text-white">
          <Store size={30} strokeWidth={2} aria-hidden />
        </span>
        <div>
          <h1 className="num text-[34px] leading-none font-extrabold">
            Suq <span className="font-sans text-2xl font-bold text-brand">ሱቅ</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('Sales, stock and money for your stall.')}</p>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Language')}</h2>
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
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Calendar')}</h2>
        <Segmented
          value={cal}
          onChange={(v) => setSetting('cal', v)}
          options={[
            { value: 'eth', label: t('Ethiopian') },
            { value: 'greg', label: t('Gregorian') },
          ]}
        />
        <p className="mt-2 px-0.5 text-[13.5px] text-muted">
          {t('Today shows as')} <b className="text-ink">{date(Date.now())}</b>
        </p>
      </div>

      <div>
        <label htmlFor="stall" className="mb-2 block text-sm font-semibold text-muted">
          {t('Stall name (optional)')}
        </label>
        <TextInput id="stall" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Your stall name')} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('What do you sell? Pick all that fit.')}</h2>
        <ChipRow wrap>
          {SHOP_TYPES.map((x) => (
            <Chip key={x.id} on={types.includes(x.id)} onClick={() => setTypes(types.includes(x.id) ? types.filter((y) => y !== x.id) : [...types, x.id])}>
              {lang === 'am' ? x.nameAm : t(x.name)}
            </Chip>
          ))}
        </ChipRow>
        <p className="mt-2 px-0.5 text-[12.5px] text-muted">{t('This adds starter categories. You can add your own any time.')}</p>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('How do customers pay you?')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {methods?.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.active}
              onClick={() => db.paymentMethods.update(m.id, { active: !m.active })}
              className={`flex min-h-12 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[14.5px] font-semibold ${
                m.active ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--color-brand)]' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
              }`}
            >
              <span
                className={`flex size-5 flex-none items-center justify-center rounded-md ${
                  m.active ? 'bg-brand text-white' : 'shadow-[inset_0_0_0_1.5px_#9aa39d]'
                }`}
              >
                {m.active && <Check size={14} strokeWidth={3.2} aria-hidden />}
              </span>
              <span className="leading-tight">
                {m.kind === 'bank' ? t('Bank, any bank') : m.kind === 'credit' ? t('Credit, people I know') : label(m)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="text-[13px] text-muted">{t('You can change all of this later in Settings.')}</p>
      <div className="rounded-2xl border border-line bg-white p-3.5">
        <h2 className="text-[15px] font-bold">{t('Used Suq in the browser?')}</h2>
        <p className="mt-1 text-[13px] leading-snug text-muted">
          {t('If you used Suq in the browser, tap Back up and share there, then import that file here.')}
        </p>
        <Button tone="secondary" size="md" className="mt-3 w-full" disabled={busy} onClick={() => backupRef.current?.click()}>
          <Upload size={18} aria-hidden />
          {t('Import from the web app')}
        </Button>
        <input
          ref={backupRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void importBackup(file)
          }}
        />
      </div>
      <div className="flex-1" />
      <Button disabled={busy || !types.length} onClick={() => finish(false)}>
        {t('Start')}
      </Button>
      <button type="button" disabled={busy} onClick={() => finish(true)} className="h-11 text-[14.5px] font-semibold text-brand">
        {busy ? t('Setting up…') : t('Try it first with sample items')}
      </button>
    </div>
  )
}
