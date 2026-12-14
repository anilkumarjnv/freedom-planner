import { useEffect, useRef, useState } from 'react'
import { thisMonth } from '../engine/sample'
import type { YM } from '../engine/types'
import { ICON } from '../icons'
import { monthLabel, money, pct, short } from '../format'
import { OTHER, firstLoggedMonth, shiftMonth, spendingHistory } from '../spending'
import { usePlan } from '../store'
import { Bar, Card, Chip, Empty, Stat } from '../ui'

const RANGES = [[6, '6 months'], [12, '12 months'], [0, 'All']] as const

/** Month-by-month view of the spending log. `open` jumps to one month's detail. */
export function SpendHistory({ open }: { open: (ym: YM) => void }) {
  const { profile: p } = usePlan()
  const [range, setRange] = useState<number>(6)
  const now = thisMonth()
  const bars = useRef<HTMLDivElement>(null)
  // start the chart at the newest month when it is wide enough to scroll
  useEffect(() => {
    if (bars.current) bars.current.scrollLeft = bars.current.scrollWidth
  }, [range])
  const first = firstLoggedMonth(p)
  if (first == null) return <Card><Empty>Nothing logged yet. Your months will appear here as you add expenses.</Empty></Card>

  const wanted = range === 0 ? first : shiftMonth(now, -(range - 1))
  const from = wanted < first ? first : wanted
  const rows = spendingHistory(p, from, now)
  const total = rows.reduce((a, r) => a + r.total, 0)
  const max = Math.max(1, ...rows.map((r) => r.total))
  const top = rows.reduce((a, r) => (r.total > a.total ? r : a), rows[0])
  const average = total / rows.length
  const tracker = p.planning === false
  const budget = p.expenses.reduce((a, e) => a + e.amount, 0)
  const income = tracker ? p.inHand + p.otherIncome : 0

  const cats = [...p.expenses.map((e) => ({ id: e.id, name: e.name })), { id: OTHER, name: 'Other' }]
    .map((c) => ({ ...c, total: rows.reduce((a, r) => a + (r.byCategory[c.id] ?? 0), 0) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)

  const years = new Map<string, number>()
  for (const r of rows) years.set(r.ym.slice(0, 4), (years.get(r.ym.slice(0, 4)) ?? 0) + r.total)

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Period">
        {RANGES.map(([n, label]) => (
          <button key={n} role="tab" aria-selected={range === n} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>{label}</button>
        ))}
      </div>

      <div className="stats">
        <Stat icon={ICON.wallet} label="Total spent" value={money(total, p)} sub={rows.length === 1 ? monthLabel(rows[0].ym) : `${monthLabel(rows[0].ym)} to ${monthLabel(now)}`} />
        <Stat icon={ICON.bars} tone="violet" label="Average per month" value={money(average, p)} sub={`over ${rows.length} month${rows.length === 1 ? '' : 's'}`} />
        <Stat icon={ICON.trend} tone="warn" label="Highest month" value={money(top.total, p)} sub={monthLabel(top.ym)} />
      </div>

      <Card title="Month by month">
        <div className="monthbars" role="list" ref={bars}>
          {rows.map((r) => (
            <button key={r.ym} role="listitem" className={`monthbar ${r.ym === now ? 'now' : ''}`} onClick={() => open(r.ym)} aria-label={`${monthLabel(r.ym)}: ${money(r.total, p)}`}>
              <span className="monthbar-value">{r.total > 0 ? short(r.total, p) : ''}</span>
              <span className="monthbar-track"><i style={{ height: `${r.total === 0 ? 0 : Math.max(4, (r.total / max) * 100)}%` }} /></span>
              <span className="monthbar-label">{monthLabel(r.ym).slice(0, 3)}<small>{r.ym.slice(2, 4)}</small></span>
            </button>
          ))}
        </div>
        <p className="note" style={{ marginTop: 12 }}>Tap a month to open its entries.</p>
      </Card>

      <Card title="Each month">
        <div className="tablewrap">
          <table className="history">
            <thead>
              <tr>
                <th>Month</th><th className="r">Spent</th><th className="r">Entries</th>
                {budget > 0 && <th className="r">Against budget</th>}
                {income > 0 && <th className="r">Left from income</th>}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.ym}>
                  <td><button className="link" onClick={() => open(r.ym)}>{monthLabel(r.ym)}</button>{r.ym === now && <> <Chip tone="plain">so far</Chip></>}</td>
                  <td className="r">{money(r.total, p)}</td>
                  <td className="r">{r.count}</td>
                  {budget > 0 && <td className="r">{r.count === 0 ? '-' : <Chip tone={r.total > budget ? 'bad' : 'good'}>{r.total > budget ? `${money(r.total - budget, p)} over` : `${money(budget - r.total, p)} under`}</Chip>}</td>}
                  {income > 0 && <td className="r">{r.count === 0 ? '-' : <Chip tone={r.total > income ? 'bad' : 'good'}>{r.total > income ? `-${money(r.total - income, p)}` : money(income - r.total, p)}</Chip>}</td>}
                </tr>
              ))}
            </tbody>
            {years.size > 1 && (
              <tfoot>
                {[...years.entries()].reverse().map(([y, t]) => (
                  <tr key={y}><td><strong>{y} total</strong></td><td className="r"><strong>{money(t, p)}</strong></td><td colSpan={1 + (budget > 0 ? 1 : 0) + (income > 0 ? 1 : 0)} /></tr>
                ))}
              </tfoot>
            )}
          </table>
        </div>
        {(budget > 0 || income > 0) && <p className="note">Past months are compared with today's budget{income > 0 ? ' and income' : ''}, not what they were at the time.</p>}
      </Card>

      {cats.length > 0 && (
        <Card title="Where it went">
          {cats.map((c) => (
            <div className="catrow" key={c.id}>
              <div className="catrow-head">
                <strong>{c.name}</strong>
                <span>{money(c.total, p)} · {pct(c.total / total)} · {money(c.total / rows.length, p)} a month</span>
              </div>
              <Bar value={c.total / cats[0].total} tone="violet" />
            </div>
          ))}
        </Card>
      )}
    </>
  )
}
