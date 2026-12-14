import { useEffect, useState } from 'react'
import { ymToIndex } from '../engine/engine'
import { thisMonth } from '../engine/sample'
import type { NetWorthEntry } from '../engine/types'
import { monthLabel, money, short } from '../format'
import { usePlan } from '../store'
import { Card, Empty, Field, LineChart, MonthInput, Num, Stat } from '../ui'
import { symbol } from './editors'

const ASSETS: [string, string][] = [
  ['cash', 'Bank and cash'], ['emergency', 'Emergency fund'], ['deposits', 'Deposits and bonds'],
  ['funds', 'Mutual funds and shares'], ['retirement', 'Retirement account'], ['other', 'Other assets'], ['home', 'Home value (optional)'],
]

export function NetWorth() {
  const { profile: p, projection: pr, update } = usePlan()
  const s = symbol(p)
  const [month, setMonth] = useState(thisMonth() < p.start ? p.start : thisMonth())
  const existing = p.netWorth.find((e) => e.month === month)
  const blank = (): NetWorthEntry => ({ month, assets: {}, otherDebts: 0 })
  const [draft, setDraft] = useState<NetWorthEntry>(existing ?? blank())
  useEffect(() => {
    setDraft(existing ?? blank())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])

  const idx = (ym: string) => Math.max(0, Math.min(479, ymToIndex(ym) - ymToIndex(p.start)))
  const loansAt = (ym: string) => pr.loans.reduce((a, l) => a + l.balance[idx(ym)], 0)
  const assetsOf = (e: NetWorthEntry) => Object.values(e.assets).reduce((a, b) => a + (b || 0), 0)
  const netOf = (e: NetWorthEntry) => assetsOf(e) - loansAt(e.month) - e.otherDebts
  const liquidOf = (e: NetWorthEntry) => assetsOf(e) - (e.assets.home || 0) - e.otherDebts
  const rows = [...p.netWorth].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month))
  const last = rows[rows.length - 1]

  return (
    <>
      {last && (
        <div className="stats">
          <Stat label="Net worth" value={short(netOf(last), p)} sub={monthLabel(last.month)} />
          <Stat label="Savings and investments" value={short(liquidOf(last), p)} sub="not counting home or home loans" />
          <Stat label="Loans outstanding" value={short(loansAt(last.month), p)} />
          {rows.length > 1 && <Stat label="Change since first entry" value={short(netOf(last) - netOf(rows[0]), p)} />}
        </div>
      )}

      <Card title={`Balances for ${monthLabel(month)}`}>
        <p className="note">Type what each balance is right now. Loan balances are filled in from your plan.</p>
        <div className="grid">
          <Field label="Month"><MonthInput value={month} min={p.start} onChange={setMonth} /></Field>
          {ASSETS.map(([k, label]) => (
            <Field key={k} label={label}>
              <Num optional value={draft.assets[k]} prefix={s} onChange={(n) => setDraft({ ...draft, assets: { ...draft.assets, [k]: n ?? 0 } })} />
            </Field>
          ))}
          <Field label="Other debts" hint="Credit card dues, money owed to people."><Num value={draft.otherDebts} prefix={s} onChange={(n) => setDraft({ ...draft, otherDebts: n ?? 0 })} /></Field>
        </div>
        <p className="note">Loans from your plan this month: {money(loansAt(month), p)}.</p>
        <div className="actions">
          <button className="primary" onClick={() => update((x) => ({ ...x, netWorth: [...x.netWorth.filter((e) => e.month !== month), { ...draft, month }] }))}>
            {existing ? 'Update' : 'Save'}
          </button>
        </div>
      </Card>

      <Card title="Over time">
        {rows.length < 2 ? (
          <Empty>Add balances in two different months to see the trend.</Empty>
        ) : (
          <LineChart
            labels={rows.map((e) => monthLabel(e.month))}
            format={(n) => short(n, p)}
            series={[
              { name: 'Net worth', values: rows.map(netOf), color: 'var(--accent)' },
              { name: 'Savings and investments', values: rows.map(liquidOf), color: 'var(--blue)' },
            ]}
          />
        )}
        {rows.length > 0 && (
          <div className="tablewrap">
            <table>
              <thead><tr><th>Month</th><th className="r">Assets</th><th className="r">Loans + debts</th><th className="r">Net worth</th><th /></tr></thead>
              <tbody>
                {[...rows].reverse().map((e) => (
                  <tr key={e.month}>
                    <td><button className="link" onClick={() => setMonth(e.month)}>{monthLabel(e.month)}</button></td>
                    <td className="r">{money(assetsOf(e), p)}</td>
                    <td className="r">{money(loansAt(e.month) + e.otherDebts, p)}</td>
                    <td className="r">{money(netOf(e), p)}</td>
                    <td className="r"><button className="icon" aria-label="Remove entry" onClick={() => update((x) => ({ ...x, netWorth: x.netWorth.filter((y) => y.month !== e.month) }))}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
