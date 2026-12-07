# LKR Budget

A private, offline-first budgeting app for Sri Lankan rupees. Import a bank statement CSV, let the app categorise it, set monthly limits and see where the money goes. No backend, no account, no tracking: everything stays in your browser.

<!-- Add a screenshot here: docs/screenshot.png -->

## Features

- Import bank CSVs in `DD/MM/YYYY` or ISO dates, with either a single amount column or separate debit/credit columns
- Automatic categorisation tuned for Sri Lankan merchants (Keells, Cargills, PickMe, Dialog, CEB and more), editable per transaction
- Monthly budget limits per category with over/under tracking
- Six-month spending trend and savings rate
- Safe re-imports: rows already in the app are skipped
- CSV export, light and dark themes, responsive layout

## Run it

Open `index.html` in a browser. That is all; there is nothing to install.

```bash
npm test           # runs the unit tests (Node 18+)
npm run build      # re-bundles src/ into dist/app.js after you edit the code
npm start          # optional: serve the folder on localhost
```

`dist/app.js` is committed so the app runs straight from disk and on GitHub Pages with no build step. Browsers refuse to load ES modules from `file://`, which is why `src/` is bundled into one classic script.

## CSV format

```csv
Date,Description,Amount
05/11/2026,"Cargills, Kollupitiya",-3200
01/12/2026,Salary - December,185000
```

Negative amounts are expenses. Columns named `Narration`, `Debit` and `Credit` are also recognised. See `data/sample-statement.csv`.

## Project layout

```
src/lib.js     Parsing, categorisation, merging, summaries (pure functions, no DOM)
src/app.js     UI rendering and event handling
build.mjs      Dependency-free bundler that produces dist/app.js
dist/app.js    Generated bundle loaded by index.html
test/          Unit tests for the logic layer
data/          Sample statement
```

## Design decisions

- **Logic separated from UI.** Everything testable lives in `lib.js`, so the parsing and money maths have real tests.
- **Whole-word rule matching.** "bus" must not categorise "business lunch" as transport, so rules use word boundaries.
- **Duplicate-safe imports.** Merging compares date, description and amount as a multiset, so re-importing is harmless while two genuine identical purchases on one day are both kept.
- **Local-only storage.** Financial data never leaves the device.

## Roadmap

- Recurring transaction detection
- Per-bank import presets
- Export/import of budgets
- Charts by category

## Licence

MIT
