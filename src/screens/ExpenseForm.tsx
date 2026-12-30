import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { NewCategorySheet } from '../components/pickers'
import { Button, Chip, ChipRow, DateField, Label, LoadingPage, MoneyInput, Page, Segmented, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { deleteExpense, nextDue, saveExpense, saveRecurring } from '../db/logic'
import { useApp } from '../lib/app'
import { useCategories, useMethods } from '../lib/data'
import { dayKey, fromDayKey, startOfDay } from '../lib/dates'
import { fmtBr } from '../lib/money'

export default function ExpenseForm() {
  const { id } = useParams()
  const { t, label, settings } = useApp()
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
  const [repeat, setRepeat] = useState<'never' | 'week' | 'month'>('never')
  const [addingCat, setAddingCat] = useState(false)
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
  if (id && !existing) return <LoadingPage back="/expenses" title={t('Expense')} />

  const payMethods = (methods ?? []).filter((m) => m.kind !== 'credit')
  const ts = fromDayKey(day)
  const isToday = ts === startOfDay(Date.now())

  const save = async () => {
    if (amount <= 0 || !categoryId) return
    // Keep the time of day for today's expenses so they sort in order.
    const when = isToday && !existing ? Date.now() : existing && dayKey(existing.date) === day ? existing.date : ts + 12 * 3_600_000
    await saveExpense({
      id,
      amount,
      categoryId,
      methodId,
      date: when,
      note: note.trim() || undefined,
    })
    if (!id && repeat !== 'never') {
      await saveRecurring({
        amount,
        categoryId,
        methodId,
        note: note.trim() || undefined,
        every: repeat,
        nextDate: nextDue(startOfDay(when), repeat, settings.cal),
      })
      toast(t('Expense saved. It will remind you next time it is due.'))
    } else toast(t('Expense saved'))
    navigate('/expenses', { replace: true })
  }

  const remove = async () => {
    if (!id) return
    const ok = await confirm({
      title: t('Delete this expense?'),
      yes: t('Delete'),
      danger: true,
    })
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
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-muted">{t('Category')}</h2>
          <button type="button" onClick={() => setAddingCat(true)} className="h-8 text-[13.5px] font-semibold text-brand">
            + {t('New category')}
          </button>
        </div>
        <ChipRow>
          {cats?.map((c) => (
            <Chip key={c.id} on={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
              {label(c)}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-muted">{t('Paid with')}</h2>
        <Segmented value={methodId} onChange={setMethodId} options={payMethods.map((m) => ({ value: m.id, label: label(m) }))} />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <DateField label={isToday ? t('Today') : t('Date')} value={ts} onChange={(v) => v && setDay(dayKey(v))} max={Date.now()} />
        <TextInput
          aria-label={t('Note (optional)')}
          placeholder={t('Note (optional)')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {!id && (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-muted">{t('Does it repeat?')}</h2>
          <Segmented
            small
            value={repeat}
            onChange={setRepeat}
            options={[
              { value: 'never', label: t('No') },
              { value: 'week', label: t('Every week') },
              { value: 'month', label: t('Every month') },
            ]}
          />
          {repeat !== 'never' && (
            <p className="mt-2 text-[12.5px] text-muted">
              {t('Like rent or a salary. Home reminds you when it is due, and you tap Paid.')}
            </p>
          )}
        </div>
      )}

      {id && (
        <Button tone="danger" size="md" onClick={remove}>
          <Trash2 size={18} aria-hidden />
          {t('Delete expense')}
        </Button>
      )}
      <NewCategorySheet open={addingCat} onClose={() => setAddingCat(false)} kind="expense" onAdded={setCategoryId} />
    </Page>
  )
}
