import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Chip, Page, Segmented, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { adjustStock, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { withStock } from '../lib/data'
import { fmtBr } from '../lib/money'

type Kind = 'damaged' | 'lost' | 'correction'

export default function StockAdjust() {
  const { id = '' } = useParams()
  const { t } = useApp()
  const { toast } = useUi()
  const navigate = useNavigate()
  const item = useLiveQuery(async () => {
    const it = await db.items.get(id)
    return it ? withStock([it], await db.variants.where('itemId').equals(id).toArray())[0] : null
  }, [id])
  const [variantId, setVariantId] = useState('')
  const [kind, setKind] = useState<Kind>('damaged')
  const [qty, setQty] = useState(1)
  const [count, setCount] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (item && !variantId && item.variants[0]) setVariantId(item.variants[0].id)
  }, [item, variantId])

  if (item === undefined) return null
  if (item === null) return <Navigate to="/items" replace />
  const v = item.variants.find((x) => x.id === variantId)
  if (!v) return null
  const newCount = count ?? v.stockQty

  const save = async () => {
    if (saving) return
    setSaving(true)
    await adjustStock({ itemId: item.id, variantId: v.id, type: kind, qty, newCount, note })
    toast(t('Stock updated'))
    navigate(`/items/${item.id}`, { replace: true })
  }

  return (
    <Page
      back={`/items/${item.id}`}
      title={t('Adjust stock')}
      footer={
        <Button onClick={save} disabled={saving || (kind === 'correction' ? newCount === v.stockQty : qty < 1 || qty > v.stockQty)} className="w-full">
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save')}
        </Button>
      }
    >
      <p className="-mt-2 text-sm text-muted">{item.name}</p>

      {item.variants.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {item.variants.map((x) => (
            <Chip key={x.id} on={x.id === variantId} onClick={() => { setVariantId(x.id); setCount(null); setQty(1) }}>
              {variantLabel(x)} · {x.stockQty}
            </Chip>
          ))}
        </div>
      )}

      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'damaged', label: t('Damaged') },
          { value: 'lost', label: t('Lost') },
          { value: 'correction', label: t('Counted') },
        ]}
      />

      {kind === 'correction' ? (
        <div className="flex items-center justify-between rounded-[14px] border border-line bg-white px-3.5 py-3">
          <span className="text-[15px] font-semibold">
            {t('How many are really there?')}
            <span className="block text-[12.5px] font-medium text-muted">{t('The app thinks {n}', { n: v.stockQty })}</span>
          </span>
          <Stepper value={newCount} onChange={setCount} label={item.name} />
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-[14px] border border-line bg-white px-3.5 py-3">
          <span className="text-[15px] font-semibold">
            {kind === 'damaged' ? t('How many are damaged?') : t('How many are lost?')}
            <span className="block text-[12.5px] font-medium text-muted">{t('Counts as a loss of {x}', { x: fmtBr(qty * item.buyPrice) })}</span>
          </span>
          <Stepper value={qty} onChange={setQty} min={1} max={Math.max(1, v.stockQty)} label={item.name} />
        </div>
      )}
      {kind !== 'correction' && v.stockQty <= 0 && (
        <p className="text-[13px] font-semibold text-warn">{t('There are none of these in stock.')}</p>
      )}

      <TextInput aria-label={t('Note (optional)')} placeholder={t('Note (optional)')} value={note} onChange={(e) => setNote(e.target.value)} />
      {kind === 'correction' && <p className="text-[13px] text-muted">{t('A count correction fixes the number only. It is not counted as a loss in reports.')}</p>}
    </Page>
  )
}
