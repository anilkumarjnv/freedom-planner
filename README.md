# Freedom Planner

A web app that shows when each of your money goals happens, and what changes when your life does.
You enter your pay, living costs, loans and goals; it projects 40 years month by month.

- **Timeline**: emergency fund, loan payoff, each goal and financial independence, with on-time / late status.
- **Changes**: log a hike, job switch or cost change once; the plan recalculates from that month.
- **What if**: try a change without saving it, or ask what pay you would need to hit goals on time.
- **Check in**: once a month, record what you actually saved and paid.
- **Net worth**: record balances and see the trend.

All data stays in the browser (localStorage). Settings has backup download and restore.

## Run

```
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests
npm run build      # production build in dist/, installable as a PWA when served over HTTPS
```

## Layout

- `src/engine/` — the calculation engine (pure TypeScript, no UI). `engine.test.ts` covers it.
- `src/pages/` — screens. `editors.tsx` holds the forms shared by first-run setup and the Plan screen.
- `private/` — git-ignored. Put a personal plan backup at `private/my-profile.json` to enable the
  extra tests that cross-check the engine against the original spreadsheet.

This is a planning calculator, not financial advice.
