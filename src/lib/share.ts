// Receipts and summaries as plain text, sent through Telegram or any app on the phone.

import type { PaymentMethod, Preorder, Sale } from '../db/db'
import type { AppCtx } from './app'
import { fmtBr, fmtNum } from './money'
import { fmtQty } from './units'

const line = '--------------------'

export function saleReceipt(sale: Sale, methods: PaymentMethod[], app: AppCtx) {
  const { t, date, time, settings, label } = app
  const m = methods.find((x) => x.id === sale.methodId)
  const rows = sale.lines.map((l) => {
    const name = l.name === 'Delivery' ? t('Delivery') : l.name
    const what = [name, l.variantLabel].filter(Boolean).join(' (') + (l.variantLabel ? ')' : '')
    return `${what}\n  ${fmtQty(l.qty)} × ${fmtNum(l.unitPrice)} = ${fmtNum(Math.round(l.qty * l.unitPrice))}`
  })
  const paid = [label(m), sale.bankName, sale.reference ? `${t('Ref')} ${sale.reference}` : ''].filter(Boolean).join(' · ')
  return [
    settings.stallName || 'Suq',
    `${t('Receipt')} · ${date(sale.createdAt)} · ${time(sale.createdAt)}`,
    line,
    ...rows,
    line,
    `${t('Total')}: ${fmtBr(sale.total)}`,
    sale.prepaid ? `${t('Paid before')}: ${fmtBr(sale.prepaid)}` : '',
    `${t('Paid with')}: ${paid}`,
    sale.cashReceived && sale.cashReceived > sale.total ? `${t('Change')}: ${fmtBr(sale.cashReceived - sale.total)}` : '',
    '',
    t('Thank you!'),
  ]
    .filter((x) => x !== '')
    .join('\n')
}

export function preorderText(p: Preorder, total: number, paid: number, app: AppCtx) {
  const { t, date, settings } = app
  return [
    settings.stallName || 'Suq',
    `${t('Preorder')} #${p.number} · ${p.customerName}`,
    line,
    ...p.lines.map((l) => `${[l.name, l.detail].filter(Boolean).join(' · ')}\n  ${fmtQty(l.qty)} × ${fmtNum(l.unitPrice)} = ${fmtNum(Math.round(l.qty * l.unitPrice))}`),
    p.deliveryFee ? `${t('Delivery')}: ${fmtNum(p.deliveryFee)}` : '',
    line,
    `${t('Total')}: ${fmtBr(total)}`,
    `${t('Paid')}: ${fmtBr(paid)}`,
    `${t('Left to pay')}: ${fmtBr(Math.max(0, total - paid))}`,
    p.dueDate ? `${t('Ready by')}: ${date(p.dueDate)}` : '',
    '',
    t('Thank you!'),
  ]
    .filter((x) => x !== '')
    .join('\n')
}

/** Opens Telegram with the text ready to send (the app if installed, else the website). */
export function sendOnTelegram(text: string) {
  window.open(`https://t.me/share/url?url=${encodeURIComponent(text)}`, '_blank', 'noopener')
}

/** The phone's own share menu; falls back to copying. Returns what happened. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export const telLink = (phone: string) => `tel:${phone.replace(/[^0-9+]/g, '')}`
