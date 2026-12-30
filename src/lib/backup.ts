// Backup: everything in one JSON file (photos inside as data URLs).
// Export: spreadsheet files (CSV) that Excel and Google Sheets open, Amharic included.

import { ALL_TABLES, db, type TableName } from '../db/db'
import { dayKey, fmtDate, fmtTime, type Calendar, type Lang } from './dates'
import { findLatestWebBackup, isNativeApp, shareNativeFile } from './native'

interface BackupFile {
  app: 'suq'
  version: 1
  exportedAt: number
  tables: Partial<Record<TableName, unknown[]>>
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = rej
    r.readAsDataURL(b)
  })

const dataUrlToBlob = async (url: string) => (await fetch(url)).blob()

export async function makeBackup(): Promise<File> {
  const file: BackupFile = { app: 'suq', version: 1, exportedAt: Date.now(), tables: {} }
  for (const name of ALL_TABLES) {
    const rows = await db.table(name).toArray()
    if (name === 'items') {
      for (const r of rows) if (r.photo instanceof Blob) r.photo = await blobToDataUrl(r.photo)
    }
    file.tables[name] = rows
  }
  const json = JSON.stringify(file)
  return new File([json], `suq-backup-${dayKey(Date.now())}.json`, { type: 'application/json' })
}

async function shopAlreadySetUp() {
  const row = await db.settings.get('setupDone')
  return row?.value === true
}

/** On first open of the Android app, import a Suq backup left on the phone by the web app. */
export async function tryAutoImportWebBackup(): Promise<boolean> {
  if (!isNativeApp()) return false
  if (await shopAlreadySetUp()) return false
  const file = await findLatestWebBackup()
  if (!file) return false
  try {
    await restoreBackup(file)
    if (!(await shopAlreadySetUp()) && ((await db.items.count()) > 0 || (await db.sales.count()) > 0)) {
      await db.settings.put({ key: 'setupDone', value: true })
    }
    return await shopAlreadySetUp()
  } catch {
    return false
  }
}

export async function restoreBackup(f: Blob) {
  let data: BackupFile
  try {
    data = JSON.parse(await f.text())
  } catch {
    throw new Error('This is not a Suq backup file.')
  }
  if (data?.app !== 'suq' || !data.tables) throw new Error('This is not a Suq backup file.')
  const items = (data.tables.items ?? []) as { photo?: unknown }[]
  for (const it of items) {
    if (typeof it.photo === 'string' && it.photo.startsWith('data:')) it.photo = await dataUrlToBlob(it.photo)
    else delete it.photo
  }
  await db.transaction('rw', ALL_TABLES.map((n) => db.table(n)), async () => {
    for (const name of ALL_TABLES) {
      const rows = data.tables[name]
      // Older backups have no preorders, orders, cash-ups or repeating bills: those start empty.
      if (!Array.isArray(rows) && name === 'settings') continue
      await db.table(name).clear()
      if (Array.isArray(rows) && rows.length) await db.table(name).bulkAdd(rows)
    }
  })
}

/** Opens the phone's share menu when it can send files, otherwise downloads. */
export async function shareOrDownload(file: File, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (isNativeApp()) return shareNativeFile(file, title)
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
      // fall through to a download
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (rows: unknown[][]) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
const birr = (santim: number) => Math.round(santim) / 100

export async function exportCsv(kind: 'sales' | 'expenses' | 'items', cal: Calendar, lang: Lang): Promise<File> {
  const methods = new Map((await db.paymentMethods.toArray()).map((m) => [m.id, m.name]))
  const cats = new Map((await db.categories.toArray()).map((c) => [c.id, c.name]))
  const when = (ts: number) => fmtDate(ts, cal, lang)
  let rows: unknown[][] = []
  if (kind === 'sales') {
    const customers = new Map((await db.customers.toArray()).map((c) => [c.id, c.name]))
    const sales = await db.sales.orderBy('createdAt').toArray()
    rows.push(['Date', 'Gregorian date', 'Time', 'Item', 'Size / colour', 'Qty', 'Listed price', 'Sold at', 'Line total', 'Buying price', 'Payment', 'Bank', 'Reference', 'Customer', 'Status'])
    for (const s of sales)
      for (const l of s.lines)
        rows.push([
          when(s.createdAt), dayKey(s.createdAt), fmtTime(s.createdAt), l.name, l.variantLabel, l.qty, birr(l.listPrice), birr(l.unitPrice),
          birr(l.qty * l.unitPrice), birr(l.unitCost), methods.get(s.methodId), s.bankName, s.reference,
          s.customerId ? customers.get(s.customerId) : '', s.status,
        ])
  } else if (kind === 'expenses') {
    const list = await db.expenses.orderBy('date').toArray()
    rows.push(['Date', 'Gregorian date', 'Category', 'Note', 'Paid with', 'Amount'])
    for (const e of list) rows.push([when(e.date), dayKey(e.date), cats.get(e.categoryId), e.note, methods.get(e.methodId), birr(e.amount)])
  } else {
    const items = await db.items.toArray()
    const variants = await db.variants.toArray()
    rows.push(['Item', 'Category', 'Size', 'Colour', 'In stock', 'Buying price', 'Transport', 'Delivery', 'Selling price', 'Lowest price', 'Archived'])
    for (const it of items.sort((a, b) => a.name.localeCompare(b.name)))
      for (const v of variants.filter((x) => x.itemId === it.id))
        rows.push([
          it.name, cats.get(it.categoryId), v.size, v.colour, v.stockQty, birr(it.buyPrice),
          it.transportPrice ? birr(it.transportPrice) : '', it.deliveryPrice ? birr(it.deliveryPrice) : '',
          birr(it.sellPrice), it.lowestPrice ? birr(it.lowestPrice) : '', it.archived ? 'yes' : '',
        ])
  }
  return new File([toCsv(rows)], `suq-${kind}-${dayKey(Date.now())}.csv`, { type: 'text/csv' })
}
