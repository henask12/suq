import { Delete, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import { isNativeApp } from '../lib/native'
import { checkPin } from '../lib/pin'

export default function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { t, settings } = useApp()
  const [pin, setPin] = useState('')
  const [wrong, setWrong] = useState(false)
  const [forgot, setForgot] = useState(false)

  useEffect(() => {
    if (pin.length < 4) return
    checkPin(pin, settings.pinSalt, settings.pinHash).then((ok) => {
      if (ok) onUnlock()
      else {
        setWrong(true)
        setPin('')
      }
    })
  }, [pin, settings.pinSalt, settings.pinHash, onUnlock])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) setPin((p) => (p.length < 4 ? p + e.key : p))
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const press = (d: string) => {
    setWrong(false)
    setPin((p) => (p.length < 4 ? p + d : p))
  }

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-6 bg-ground px-6">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand text-white">
        <Store size={30} aria-hidden />
      </span>
      <div className="text-center">
        <h1 className="num text-2xl font-bold">{t('Enter your PIN')}</h1>
        <p className={`mt-1 h-5 text-sm ${wrong ? 'font-semibold text-danger' : 'text-muted'}`} role="status">
          {wrong ? t('Wrong PIN. Try again.') : settings.stallName}
        </p>
      </div>
      <div className="flex gap-3" aria-label={t('{n} of 4 digits entered', { n: pin.length })}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-4 rounded-full ${i < pin.length ? 'bg-ink' : 'border-2 border-[#9aa39d]'}`} />
        ))}
      </div>
      <div className="grid w-full max-w-[300px] grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="num h-16 rounded-2xl bg-white text-2xl font-bold shadow-[inset_0_0_0_1px_var(--color-line)] active:bg-rule">
            {d}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} className="num h-16 rounded-2xl bg-white text-2xl font-bold shadow-[inset_0_0_0_1px_var(--color-line)] active:bg-rule">
          0
        </button>
        <button type="button" aria-label={t('Delete')} onClick={() => setPin((p) => p.slice(0, -1))} className="flex h-16 items-center justify-center rounded-2xl text-muted active:bg-rule">
          <Delete size={26} aria-hidden />
        </button>
      </div>
      <button type="button" onClick={() => setForgot(!forgot)} className="h-11 text-sm font-semibold text-brand">
        {t('Forgot PIN?')}
      </button>
      {forgot && (
        <p className="max-w-[340px] text-center text-[13px] leading-relaxed text-muted">
          {isNativeApp()
            ? t('The PIN cannot be recovered. To start again, clear Suq’s data in the phone settings, then restore your latest backup file. Anything after that backup will be lost.')
            : t('The PIN cannot be recovered. To start again, clear this site\'s data in the browser settings, then restore your latest backup file. Anything after that backup will be lost.')}
        </p>
      )}
    </div>
  )
}
