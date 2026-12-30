import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Chip, ChipRow, LoadingPage, Page, Segmented, Stepper, TextInput, useUi } from '../components/ui'
import { db } from '../db/db'
import { adjustStock, itemCost, variantLabel } from '../db/logic'
import { useApp } from '../lib/app'
import { withStock } from '../lib/data'
import { fmtBr } from '../lib/money'
import { fmtQty, isMeasured } from '../lib/units'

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

  if (item === undefined) return <LoadingPage back title={t('Adjust stock')} />
  if (item === null) return <Navigate to="/items" replace />
  if (!variantId && item.variants.length) return <LoadingPage back title={t('Adjust stock')} />
  const v = item.variants.find((x) => x.id === variantId)
  if (!v) return <Navigate to={`/items/${id}`} replace />
  const newCount = count ?? v.stockQty
  const measured = isMeasured(item.unit)
  const minQty = measured ? 0.1 : 1

  const save = async () => {
    if (saving) return
    setSaving(true)
    await adjustStock({
      itemId: item.id,
      variantId: v.id,
      type: kind,
      qty,
      newCount,
      note,
    })
    toast(t('Stock updated'))
    navigate(`/items/${item.id}`, { replace: true })
  }

  return (
    <Page
      back={`/items/${item.id}`}
      title={t('Adjust stock')}
      footer={
        <Button
          onClick={save}
          disabled={saving || (kind === 'correction' ? newCount === v.stockQty : qty < minQty || qty > v.stockQty)}
          className="w-full"
        >
          <Check size={20} strokeWidth={2.6} aria-hidden />
          {t('Save')}
        </Button>
      }
    >
      <p className="-mt-2 text-sm text-muted">{item.name}</p>

      {item.variants.length > 1 && (
        <ChipRow>
          {item.variants.map((x) => (
            <Chip
              key={x.id}
              on={x.id === variantId}
              onClick={() => {
                setVariantId(x.id)
                setCount(null)
                setQty(1)
              }}
            >
              {variantLabel(x)} · {fmtQty(x.stockQty)}
            </Chip>
          ))}
        </ChipRow>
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
            <span className="block text-[12.5px] font-medium text-muted">{t('The app thinks {n}', { n: fmtQty(v.stockQty) })}</span>
          </span>
          <Stepper value={newCount} onChange={setCount} label={item.name} decimal={measured} />
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-[14px] border border-line bg-white px-3.5 py-3">
          <span className="text-[15px] font-semibold">
            {kind === 'damaged' ? t('How many are damaged?') : t('How many are lost?')}
            <span className="block text-[12.5px] font-medium text-muted">
              {t('Counts as a loss of {x}', {
                x: fmtBr(Math.round(qty * itemCost(item))),
              })}
            </span>
          </span>
          <Stepper value={qty} onChange={setQty} min={minQty} max={Math.max(minQty, v.stockQty)} label={item.name} decimal={measured} />
        </div>
      )}
      {kind !== 'correction' && v.stockQty <= 0 && (
        <p className="text-[13px] font-semibold text-warn">{t('There are none of these in stock.')}</p>
      )}

      <TextInput
        aria-label={t('Note (optional)')}
        placeholder={t('Note (optional)')}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {kind === 'correction' && (
        <p className="text-[13px] text-muted">{t('A count correction fixes the number only. It is not counted as a loss in reports.')}</p>
      )}
    </Page>
  )
}
