import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ShareSheet } from '../components/pickers'
import { Button, Card, DateField, Label, LoadingBlock, MoneyInput, Page, Segmented, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { saveCashUp } from '../db/logic'
import { useApp } from '../lib/app'
import { useReportData } from '../lib/data'
import { addDays, startOfDay } from '../lib/dates'
import { fmtBr, fmtNum } from '../lib/money'
import { expectedCash, summarize } from '../lib/reports'

// Ethiopian birr notes and the 1 birr coin.
const NOTES = [200, 100, 50, 10, 5, 1]

export default function CashUp() {
  const app = useApp()
  const { t, date, settings } = app
  const { toast } = useUi()
  const [day, setDay] = useState(startOfDay(Date.now()))
  const data = useReportData(day, addDays(day, 1))
  const saved = useLiveQuery(async () => (await db.cashups.where('day').equals(day).first()) ?? null, [day])
  const previous = useLiveQuery(async () => (await db.cashups.where('day').below(day).reverse().sortBy('day'))[0] ?? null, [day])
  const history = useLiveQuery(() => db.cashups.orderBy('day').reverse().limit(14).toArray())

  const [float, setFloat] = useState<number | null>(null)
  const [mode, setMode] = useState<'notes' | 'total'>('notes')
  const [notes, setNotes] = useState<Record<string, number>>({})
  const [typed, setTyped] = useState(0)
  const [kept, setKept] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [sharing, setSharing] = useState(false)

  // Load a saved count for this day, or start fresh.
  useEffect(() => {
    if (saved === undefined || previous === undefined) return
    if (saved) {
      setFloat(saved.openingFloat)
      setNotes(saved.notes ?? {})
      setMode(saved.notes && Object.keys(saved.notes).length ? 'notes' : 'total')
      setTyped(saved.counted)
      setKept(saved.kept)
      setNote(saved.note ?? '')
    } else {
      setFloat(previous?.kept ?? settings.cashFloat)
      setNotes({})
      setTyped(0)
      setKept(null)
      setNote('')
    }
  }, [saved, previous, settings.cashFloat])

  const s = useMemo(() => (data ? summarize(data, day, addDays(day, 1)) : undefined), [data, day])
  if (!s || float === null)
    return (
      <Page title={t('Cash-up')} back="/">
        <LoadingBlock />
      </Page>
    )

  const fromNotes = NOTES.reduce((tot, n) => tot + n * 100 * (notes[n] ?? 0), 0)
  const counted = mode === 'notes' ? fromNotes : typed
  const expected = expectedCash(s, float)
  const diff = counted - expected
  const keep = kept ?? Math.min(counted, float || counted)

  const save = async () => {
    await saveCashUp({ day, openingFloat: float, expected, counted, kept: keep, notes: mode === 'notes' ? notes : undefined, note: note.trim() || undefined })
    toast(t('Cash-up saved'), { label: t('Send summary'), run: () => setSharing(true) })
  }

  const summary = [
    `${settings.stallName || 'Suq'} · ${t('Daily summary')} · ${date(day)}`,
    `${t('Sales')}: ${fmtBr(s.salesTotal)} (${t('{n} sales', { n: s.salesCount })})`,
    `${t('Profit')}: ${fmtBr(s.net)}`,
    `${t('Expenses')}: ${fmtBr(s.expenses)}`,
    `${t('Cash counted')}: ${fmtBr(counted)} (${t('expected')} ${fmtBr(expected)}${diff ? `, ${diff > 0 ? t('over') : t('short')} ${fmtBr(Math.abs(diff))}` : ''})`,
    `telebirr: ${fmtBr(s.moneyInByKind.mobile)} · ${t('Bank')}: ${fmtBr(s.moneyInByKind.bank)}`,
    s.creditGiven ? `${t('Credit given')}: ${fmtBr(s.creditGiven)}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <Page
      wide
      back="/"
      title={t('Cash-up')}
      footer={
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button onClick={save}>
            <Check size={20} strokeWidth={2.6} aria-hidden />
            {saved ? t('Update cash-up') : t('Save cash-up')}
          </Button>
          <Button tone="secondary" onClick={() => setSharing(true)} aria-label={t('Send summary')} className="!px-4">
            <Send size={20} aria-hidden />
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-3.5">
          <DateField label={t('Day')} value={day} onChange={(v) => v && setDay(startOfDay(v))} max={Date.now()} />

          <Card className="p-3.5">
            <h2 className="mb-2 text-[15px] font-bold">{t('Cash that should be in the drawer')}</h2>
            <div className="mb-2 flex items-center gap-2.5">
              <Label htmlFor="float">{t('Started the day with')}</Label>
              <div className="ml-auto w-[150px]">
                <MoneyInput id="float" value={float} onChange={setFloat} />
              </div>
            </div>
            <Row k={t('Cash taken today')} v={`+ ${fmtBr(s.moneyInByKind.cash)}`} />
            <Row k={t('Cash expenses')} v={`− ${fmtBr(s.expensesByKind.cash)}`} />
            <Row k={t('Cash paid for stock')} v={`− ${fmtBr(s.restockByKind.cash)}`} />
            <div className="mt-1 flex justify-between border-t border-rule pt-2 text-[15px] font-bold">
              <span>{t('Expected')}</span>
              <span className="num text-lg">{fmtBr(expected)}</span>
            </div>
          </Card>

          <Card className="p-3.5">
            <h2 className="mb-2 text-[15px] font-bold">{t('Other money today')}</h2>
            <Row k="telebirr" v={fmtBr(s.moneyInByKind.mobile)} />
            <Row k={t('Bank')} v={fmtBr(s.moneyInByKind.bank)} />
            <Row k={t('Credit given')} v={fmtBr(s.creditGiven)} />
            <p className="mt-1.5 text-[12.5px] text-muted">{t('Check these against your telebirr and bank messages.')}</p>
          </Card>
        </div>

        <div className="flex flex-col gap-3.5">
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-[15px] font-bold">{t('Count the cash')}</h2>
            <Segmented
              small
              value={mode}
              onChange={setMode}
              options={[
                { value: 'notes', label: t('Count notes') },
                { value: 'total', label: t('Type the total') },
              ]}
            />
            {mode === 'notes' ? (
              <div className="rounded-xl border border-line px-3">
                {NOTES.map((n, i) => (
                  <div key={n} className={`flex h-14 items-center gap-2 ${i < NOTES.length - 1 ? 'border-b border-rule' : ''}`}>
                    <span className="num w-16 text-[15px] font-bold">{n === 1 ? t('1 coin') : `Br ${n}`}</span>
                    <span className="flex-1 text-right text-[13px] text-muted">{notes[n] ? fmtNum(n * 100 * notes[n]) : ''}</span>
                    <Stepper value={notes[n] ?? 0} onChange={(v) => setNotes({ ...notes, [n]: v })} label={`Br ${n}`} />
                  </div>
                ))}
              </div>
            ) : (
              <MoneyInput value={typed} onChange={setTyped} big ariaLabel={t('Cash counted')} />
            )}
            <div className={`flex items-center justify-between rounded-xl px-3.5 py-3 ${diff === 0 ? 'bg-brand-tint text-brand-dark' : diff > 0 ? 'bg-[#e6eefc] text-[#23467d]' : 'bg-warn-tint text-warn'}`}>
              <span className="text-sm font-semibold">
                {t('Counted')} {fmtBr(counted)}
                <span className="block text-[13px] font-bold">{diff === 0 ? t('Exactly right') : diff > 0 ? t('Over by {x}', { x: fmtBr(diff) }) : t('Short by {x}', { x: fmtBr(-diff) })}</span>
              </span>
            </div>
          </Card>

          <Card className="flex flex-col gap-3 p-3.5">
            <div className="flex items-center gap-2.5">
              <Label htmlFor="kept">{t('Leave in the drawer for tomorrow')}</Label>
              <div className="ml-auto w-[150px]">
                <MoneyInput id="kept" value={keep} onChange={setKept} />
              </div>
            </div>
            <TextInput aria-label={t('Note (optional)')} placeholder={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} />
          </Card>

          {history && history.length > 0 && (
            <Card className="px-3.5 pt-3 pb-1">
              <h2 className="text-[15px] font-bold">{t('Past cash-ups')}</h2>
              {history.map((c, i) => {
                const d = c.counted - c.expected
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDay(c.day)}
                    className={`flex w-full items-center gap-3 py-2.5 text-left ${i < history.length - 1 ? 'border-b border-rule' : ''}`}
                  >
                    <span className="min-w-0 flex-1 text-sm font-semibold">{date(c.day)}</span>
                    <span className="num text-sm">{fmtBr(c.counted)}</span>
                    <span className={`w-24 text-right text-[12.5px] font-semibold ${d === 0 ? 'text-brand' : d > 0 ? 'text-[#23467d]' : 'text-warn'}`}>
                      {d === 0 ? t('Exact') : `${d > 0 ? '+' : '−'}${fmtNum(Math.abs(d))}`}
                    </span>
                  </button>
                )
              })}
            </Card>
          )}
        </div>
      </div>
      <ShareSheet open={sharing} onClose={() => setSharing(false)} title={t('Send today\'s summary')} text={summary} />
    </Page>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span>{k}</span>
      <b className="num">{v}</b>
    </div>
  )
}
