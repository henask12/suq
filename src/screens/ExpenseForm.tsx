import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Check, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Label, MoneyInput, Page, Segmented, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { deleteExpense, saveExpense } from '../db/logic'
import { useApp } from '../lib/app'
import { useCategories, useMethods } from '../lib/data'
import { dayKey, fromDayKey, startOfDay } from '../lib/dates'
import { fmtBr } from '../lib/money'

export default function ExpenseForm() {
  const { id } = useParams()
  const { t, label, date } = useApp()
  const { toast, confirm } = useUi()
  const navigate = useNavigate()
  const cats = useCategories('expense')
  const methods = useMethods()
  const existing = useLiveQuery(async () => (id ? ((await db.expenses.get(id)) ?? null) : undefined), [id])

  const [amount, setAmount] = useState(0)
  const [categoryId, setCategoryId] = useState('')
  const [methodId, setMethodId] = useState('pm-cash')
  const [day, setDay] = useState(dayKey(Date.now()))
  const [note, setNote] = useState('')
  const loaded = useRef(false)

  useEffect(() => {
    if (existing && !loaded.current) {
      loaded.current = true
      setAmount(existing.amount)
      setCategoryId(existing.categoryId)
      setMethodId(existing.methodId)
      setDay(dayKey(existing.date))
      setNote(existing.note ?? '')
    }
  }, [existing])

  if (existing === null) return <Navigate to="/expenses" replace />
  if (id && !existing) return null

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const ts = fromDayKey(day)
  const isToday = ts === startOfDay(Date.now())

  const save = async () => {
    if (amount <= 0 || !categoryId) return
    // Keep the time of day for today's expenses so they sort in order.
    const when = isToday && !existing ? Date.now() : existing && dayKey(existing.date) === day ? existing.date : ts + 12 * 3_600_000
    await saveExpense({ id, amount, categoryId, methodId, date: when, note: note.trim() || undefined })
    toast(t('Expense saved'))
    navigate('/expenses', { replace: true })
  }

  const remove = async () => {
    if (!id) return
    const ok = await confirm({ title: t('Delete this expense?'), yes: t('Delete'), danger: true })
    if (!ok) return
    await deleteExpense(id)
    toast(t('Expense deleted'))
    navigate('/expenses', { replace: true })
  }

  return (
    <Page
      back={true}
      title={id ? t('Edit expense') : t('Add expense')}
      footer={
        <Button onClick={save} disabled={amount <= 0 || !categoryId} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save expense')}
          {amount > 0 ? ` · ${fmtBr(amount)}` : ''}
        </Button>
      }
    >
      <div>
        <Label htmlFor="amount">{t('Amount')}</Label>
        <MoneyInput id="amount" big value={amount} onChange={setAmount} />
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Category')}</h2>
        <div className="grid grid-cols-2 gap-2">
          {cats?.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={categoryId === c.id}
              onClick={() => setCategoryId(c.id)}
              className={`min-h-12 rounded-xl px-3.5 py-2 text-left text-[14.5px] font-semibold ${
                categoryId === c.id ? 'bg-night text-white' : 'bg-white shadow-[inset_0_0_0_1px_var(--color-line)]'
              }`}
            >
              {label(c)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Paid with')}</h2>
        <Segmented value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="relative flex h-[52px] items-center gap-2 rounded-[14px] border border-line bg-white px-3">
          <CalendarDays size={18} className="flex-none" aria-hidden />
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold">{isToday ? t('Today') : t('Date')}</span>
            <span className="block truncate text-xs text-muted">{date(ts)}</span>
          </span>
          <input
            type="date"
            aria-label={t('Date')}
            value={day}
            max={dayKey(Date.now())}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="absolute inset-0 opacity-0"
          />
        </label>
        <TextInput aria-label={t('Note (optional)')} placeholder={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>

      {id && (
        <Button tone="danger" size="md" onClick={remove}>
          <Trash2 size={18} aria-hidden />
          {t('Delete expense')}
        </Button>
      )}
    </Page>
  )
}
