# Income & Margin Planner – Dashboard

A Next.js dashboard to project dividend income, plan paycheck allocations, and (optionally) model safe margin withdrawals.

## Quick start
```bash
pnpm i   # or npm i / yarn
pnpm dev # next dev
```

Bring your own UI lib (the sample imports shadcn/ui). Replace with your components or install shadcn.

## Live data
- Yahoo: `/api/quotes/yahoo?symbols=YSPY,IWMY,ULTY,TQQY,PLTY`
- Morningstar: add `MORNINGSTAR_KEY` and wire the fetch in `app/api/morningstar/dividends/route.ts`.

## Notes
- Minimal export: this page focuses on the Paycheck Plan using your Aug 28 snapshot.
- For the full interactive version (inline holdings editing, rebalancing, charts), paste your canvas file here.
