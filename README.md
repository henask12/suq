# Suq (ሱቅ) – stall tracker

An app for one small shop or stall: sales, stock, expenses, credit for people she knows,
and reports. It is a progressive web app (PWA), so it installs from the browser onto the
home screen, works with no internet, and keeps all data on the phone. On a computer or
tablet it uses the full width, with a menu down the left side.

- Any kind of shop: fashion, beauty, groceries, phones, fabric or anything else, with her own categories
- Items sold by the piece, pair, set, pack, kg, litre or metre (part amounts like 1.5 kg), with sizes and colours
- Payments: Cash, telebirr, bank transfer (any bank) and credit
- Prices can be bargained at checkout, with an optional lowest price per item; one-off items not in her list
- **Preorders**: who ordered what, phone number, prepayments, and pickup at the stall, her own delivery or a motor rider
- **Stock orders**: a log of new stock ordered from suppliers; marking one received adds the stock
- **Daily cash-up**: counts the drawer note by note and shows whether it is over or short
- **Receipts and summaries on Telegram** (or any app on the phone)
- **Expiry alerts** for cosmetics, food or medicine, and **repeating bills** such as rent
- **PIN lock**
- Reports by day, week, month or any dates, with arrows to go back month by month, and a six-month view
- English and Amharic, Ethiopian or Gregorian calendar (both changeable in Settings)
- Backup to one file that can be sent to Telegram or Google Drive, and restored from it
- Spreadsheet (CSV) export of sales, expenses and items

## Put it on her phone (no coding needed)

The ready-built app is in the `dist` folder (run `npm run build` to make it if you cloned from GitHub).

1. Go to <https://app.netlify.com/drop> and sign up for a free account.
   (A drop without an account is deleted after about an hour.)
2. Drag the whole `dist` folder onto the page. Netlify gives you a link ending in `netlify.app`.
3. On her Android phone, open that link in **Chrome**, wait a moment, then tap the menu (⋮) and choose
   **Install app** (or **Add to Home screen**). Suq now opens from its own icon, full screen, even offline.
   On an iPhone: open the link in Safari, tap Share, then **Add to Home Screen**.
4. To publish a new version later, drag the new `dist` folder onto the project's **Deploys** page on Netlify.
   The app on her phone shows "A new version of Suq is ready" with an **Update** button.

**Or publish straight from GitHub:** in Netlify choose *Add new project › Import an existing project*,
pick the `suq` repository, and keep the settings from `netlify.toml` (build `npm run build`, publish `dist`).
Every push to `main` then updates the app automatically.

The first screen asks for language, calendar, stall name, what she sells and how customers pay.
**Try it first with sample items** loads made-up stock and two weeks of sales;
Settings › Sample data › **Delete all** clears it before she starts for real.

**Backups matter.** Her data lives only on her phone. Clearing Chrome's data, uninstalling,
or losing the phone loses everything since the last backup. Home shows a reminder after 7 days;
Settings › **Back up and share** sends one file to Telegram, Google Drive or anywhere else.

## Work on the code

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run dev        # http://localhost:5173 (also shows a Network address for a phone on the same Wi-Fi)
npm test           # money, stock, credit and calendar rules
npm run build      # makes the dist folder
npm run preview    # serves dist at http://localhost:4173 to check the built app
```

Install and offline mode only work over HTTPS (or on localhost), so test those on the deployed link.

### How it is built

| Part | Choice |
| --- | --- |
| App | React 19 + TypeScript, built with Vite |
| Styling | Tailwind CSS 4 |
| Data | IndexedDB on the phone through Dexie (`src/db/db.ts`) |
| Offline and install | vite-plugin-pwa (service worker, manifest, update prompt) |
| Fonts | Inter, Bricolage Grotesque, Noto Sans Ethiopic, bundled so they work offline |

```
src/
  db/db.ts          tables: items, variants (sizes/colours), sales, returns, customers,
                    creditPayments, expenses, stockMoves, categories, paymentMethods, settings,
                    preorders, supplierOrders, cashups, recurring
  db/logic.ts       every change to money or stock (sale, void, return, restock, adjust, credit,
                    preorders, supplier orders, cash-up, repeating bills)
  db/seed.ts        starter categories for each kind of shop, and payment methods
  db/sample.ts      sample data
  lib/reports.ts    profit, money in and out, credit balances (pure functions, tested)
  lib/ethiopian.ts  Ethiopian calendar conversion (tested day by day)
  lib/backup.ts     backup, restore and CSV export
  lib/share.ts      receipts and summaries as text, sent with Telegram
  lib/pin.ts        PIN lock (only a salted fingerprint of the PIN is kept)
  lib/units.ts      pieces, pairs, kg, litres, metres
  i18n/am.ts        Amharic text for every English phrase
  screens/          one file per screen
  components/ui.tsx shared buttons, inputs, date picker, sheets, side and bottom navigation
  components/pickers.tsx  item picker, one-off item, share sheet, new category
```

### Rules the numbers follow

- Money is stored as whole santim (100 santim = 1 birr) and shown in whole birr.
- Each sale line saves the buying price at that moment, so later price changes never rewrite old profit.
- Restocking is not an expense: the money turns into stock and is counted when the goods sell.
  The buying price becomes the average of what is on the shelf.
- Net profit = sales − cost of goods sold − expenses − damaged or lost stock.
- A credit sale counts as a sale on the day it is made; the money counts as "money in" when it is paid.
- Returns count on the day the item comes back. A stock count correction is not a loss.
- A preorder prepayment counts as money in on the day it is taken. When the order is handed over
  it becomes a sale, and only the rest counts as money in then. A delivery fee is part of the sale;
  what she pays the rider is its cost.
- A supplier order changes nothing until it is marked received; then it is a restock on that day.
- Cash-up: expected cash = cash at the start + cash taken − cash expenses − cash paid for stock.
- If the PIN is forgotten there is no way to recover it: clear the site's data and restore a backup.

### Amharic

All Amharic text is in `src/i18n/am.ts` (English phrase → Amharic). It was written for this app and
should be read by a native speaker; any phrase can be changed there without touching the screens.
