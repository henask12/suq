import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Empty, LoadingBlock, Page, Sheet, TextInput } from '../components/ui'
import { saveCustomer } from '../db/logic'
import { useApp } from '../lib/app'
import { useBalances } from '../lib/data'
import { daysBetween } from '../lib/dates'
import { fmtBr } from '../lib/money'

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

export default function CreditBook() {
  const { t, shortDate } = useApp()
  const navigate = useNavigate()
  const balances = useBalances()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')

  const owing = (balances ?? []).filter((b) => b.owed > 0)
  const settled = (balances ?? []).filter((b) => b.owed <= 0)
  const total = owing.reduce((s, b) => s + b.owed, 0)
  const overdue = owing.filter((b) => b.oldestOpenAt && daysBetween(b.oldestOpenAt, Date.now()) > 14).length

  return (
    <Page
      back="/"
      title={t('Owed to you')}
      nav
      actions={
        <button type="button" onClick={() => setAdding(true)} className="flex h-11 items-center px-1 text-[14.5px] font-semibold text-brand">
          {t('Add person')}
        </button>
      }
    >
      <section className="flex items-end justify-between gap-3 rounded-2xl bg-night px-4 py-3.5 text-white">
        <div>
          <p className="text-[13px] text-night-muted">{owing.length ? t('{n} people owe you', { n: owing.length }) : t('Nobody owes you')}</p>
          <p className="num mt-1 text-[34px] leading-none font-bold">{fmtBr(total)}</p>
        </div>
        {overdue > 0 && <p className="text-right text-[12.5px] font-semibold text-[#f2c77a]">{t('{n} owed over 14 days', { n: overdue })}</p>}
      </section>

      {!balances && <LoadingBlock />}
      {balances && balances.length === 0 && (
        <Empty title={t('No one on credit yet')}>{t('Choose Credit at checkout to sell to someone who pays later.')}</Empty>
      )}

      {owing.length > 0 && <People list={owing} t={t} shortDate={shortDate} />}
      {settled.length > 0 && (
        <>
          <h2 className="mt-1 px-1 text-[13px] font-semibold text-muted">{t('Paid up')}</h2>
          <People list={settled} t={t} shortDate={shortDate} />
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title={t('Add person')}>
        <div className="flex flex-col gap-3">
          <TextInput aria-label={t('Name')} placeholder={t('Name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <TextInput aria-label={t('Phone (optional)')} placeholder={t('Phone (optional)')} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Button
            disabled={!name.trim()}
            onClick={async () => {
              const id = await saveCustomer({ name, phone })
              setAdding(false)
              setName('')
              setPhone('')
              navigate(`/credit/${id}`)
            }}
          >
            {t('Save')}
          </Button>
        </div>
      </Sheet>
    </Page>
  )
}

function People({
  list,
  t,
  shortDate,
}: {
  list: NonNullable<ReturnType<typeof useBalances>>
  t: ReturnType<typeof useApp>['t']
  shortDate: (ts: number) => string
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-1">
      {list.map((b) => {
        const days = b.oldestOpenAt ? daysBetween(b.oldestOpenAt, Date.now()) : 0
        const old = b.owed > 0 && days > 14
        return (
          <Link key={b.customer.id} to={`/credit/${b.customer.id}`} className="flex h-[60px] items-center gap-3 rounded-xl px-2.5">
            <span className="flex size-10 flex-none items-center justify-center rounded-full bg-rule text-sm font-bold">{initials(b.customer.name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{b.customer.name}</span>
              <span className={`block truncate text-[12.5px] ${old ? 'font-semibold text-warn' : 'text-muted'}`}>
                {b.owed > 0
                  ? old
                    ? t('Owed {n} days, since {d}', { n: days, d: shortDate(b.oldestOpenAt!) })
                    : t('Since {d}', { d: shortDate(b.oldestOpenAt!) }) + (b.paid > 0 ? ` · ${t('paid {x} so far', { x: fmtBr(b.paid) })}` : '')
                  : b.customer.phone || t('Nothing owed')}
              </span>
            </span>
            <span className="num text-[17px] font-bold">{fmtBr(Math.max(0, b.owed))}</span>
            <ChevronRight size={18} className="text-faint" aria-hidden />
          </Link>
        )
      })}
    </section>
  )
}
