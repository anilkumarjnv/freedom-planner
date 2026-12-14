import { useState } from 'react'
import { editCheckin, setMapValue } from '../actuals'
import { addMonths, emiForTenure, ymToIndex } from '../engine/engine'
import { thisMonth } from '../engine/sample'
import type { Loan } from '../engine/types'
import { duration, monthLabel, money, pct, short } from '../format'
import { nowIndex } from '../milestones'
import { usePlan } from '../store'
import { Card, Chip, Empty, Field, LineChart, MonthInput, Num, Pct, Stat } from '../ui'
import type { Page } from '../App'
import { symbol } from './editors'

export function Loans({ go }: { go: (p: Page) => void }) {
  const { profile: p, projection: pr, update } = usePlan()
  const [sel, setSel] = useState(p.loans[0]?.id)
  const [full, setFull] = useState(false)
  const [rateDraft, setRateDraft] = useState({ month: thisMonth(), day: 1, rate: 0 })
  const [emiDraft, setEmiDraft] = useState({ month: thisMonth(), emi: 0 })
  const s = symbol(p)
  const loan = p.loans.find((l) => l.id === sel) ?? p.loans[0]
  if (!loan)
    return (
      <Card>
        <Empty>You have no loans in your plan.</Empty>
        <button className="primary" onClick={() => go('plan')}>Add a loan under Plan</button>
      </Card>
    )
  const r = pr.loans.find((x) => x.id === loan.id)!
  const now = nowIndex(p)
  const daily = loan.interestMethod === 'daily'
  const set = (patch: Partial<Loan>) => update((x) => ({ ...x, loans: x.loans.map((l) => (l.id === loan.id ? { ...l, ...patch } : l)) }))
  const actualOf = (m: number) => p.checkins.find((c) => c.month === pr.ym[m])?.loans?.[loan.id]
  const opening = (m: number) => (m === 0 ? loan.balance : r.balance[m - 1])
  const last = r.closesAt ?? 479
  const recorded = p.checkins.filter((c) => c.loans?.[loan.id] != null)
  const paidSoFar = recorded.reduce((a, c) => a + (c.loans?.[loan.id] ?? 0), 0)
  const borrowed = loan.originalAmount && loan.originalAmount > 0 ? loan.originalAmount : loan.balance
  const outstanding = r.balance[Math.min(now, 479)]
  const saved = r.interestEmiOnly - r.interest
  const from = full ? 0 : Math.max(0, now - 3)
  const to = full ? last : Math.min(last, now + 12)
  const rows = Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k)

  // the lender's tenure, when given
  const tenureIdx = loan.tenureEnd ? ymToIndex(loan.tenureEnd) - ymToIndex(p.start) : null
  const tenure = tenureIdx != null && tenureIdx >= 0 && tenureIdx <= 479 ? tenureIdx : null
  const leftAtTenure = tenure != null ? r.balanceEmiOnly[tenure] : 0
  const emiNow = r.planned[now] > 0 ? (loan.emiChanges ?? []).reduce((e, c) => (ymToIndex(c.month) <= ymToIndex(p.start) + now ? c.emi : e), loan.emi) : loan.emi
  const emiToFit = tenure != null && tenure >= now && opening(now) > 0.5 ? emiForTenure(opening(now), r.rate[now] || loan.rate, tenure - now + 1) : null

  const lastEmiOnly = r.closesAtEmiOnly ?? 479
  const years = Array.from({ length: Math.ceil((lastEmiOnly + 1) / 12) + 1 }, (_, y) => Math.min(479, y === 0 ? 0 : y * 12 - 1))
  const byYear = new Map<number, { paid: number; interest: number; end: number }>()
  for (let m = 0; m <= last; m++) {
    const y = Number(pr.ym[m].slice(0, 4))
    const e = byYear.get(y) ?? { paid: 0, interest: 0, end: 0 }
    e.paid += r.paid[m]
    e.interest += r.interestByMonth[m]
    e.end = r.balance[m]
    byYear.set(y, e)
  }

  return (
    <>
      {p.loans.length > 1 && (
        <div className="tabs" role="tablist">
          {p.loans.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === loan.id} className={l.id === loan.id ? 'on' : ''} onClick={() => setSel(l.id)}>{l.name}</button>
          ))}
        </div>
      )}

      <div className="stats">
        <Stat label="Outstanding" value={short(outstanding, p)} sub={`after ${monthLabel(pr.ym[now])}`} />
        <Stat label="Paid off by" value={r.closesAt == null ? 'Not in 40 yrs' : monthLabel(pr.ym[r.closesAt])} sub={r.closesAt != null && r.closesAt > now ? `in ${duration(r.closesAt - now)}` : undefined} />
        <Stat label="Interest you will pay" value={short(r.interest, p)} sub={saved > 1 ? `${short(saved, p)} less than EMI only` : 'from plan start'} />
        <Stat label="Repaid so far" value={pct(Math.max(0, 1 - outstanding / borrowed))} sub={loan.originalAmount ? 'of the amount borrowed' : 'of the balance at plan start'} />
      </div>

      <Card title="Your plan against paying only the EMI">
        <div className="tablewrap">
          <table>
            <thead><tr><th /><th className="r">Your plan</th><th className="r">EMI only</th></tr></thead>
            <tbody>
              {tenure != null && <tr><td>Lender's tenure ends</td><td className="r">{monthLabel(pr.ym[tenure])}</td><td className="r">{monthLabel(pr.ym[tenure])}</td></tr>}
              <tr><td>Paid off by</td><td className="r">{r.closesAt == null ? '-' : monthLabel(pr.ym[r.closesAt])}</td><td className="r">{r.closesAtEmiOnly == null ? 'Not in 40 yrs' : monthLabel(pr.ym[r.closesAtEmiOnly])}</td></tr>
              <tr><td>Months to go</td><td className="r">{r.closesAt == null ? '-' : Math.max(0, r.closesAt - now + 1)}</td><td className="r">{r.closesAtEmiOnly == null ? '-' : Math.max(0, r.closesAtEmiOnly - now + 1)}</td></tr>
              <tr><td>Total interest</td><td className="r">{money(r.interest, p)}</td><td className="r">{money(r.interestEmiOnly, p)}</td></tr>
              <tr><td>Balance after {monthLabel(pr.ym[now])}</td><td className="r">{money(outstanding, p)}</td><td className="r">{money(r.balanceEmiOnly[now], p)}</td></tr>
            </tbody>
          </table>
        </div>
        {tenure != null && (
          <div className="tenure">
            {r.closesAt != null && r.closesAt < tenure && <p><Chip tone="good">{duration(tenure - r.closesAt)} early</Chip> Your plan finishes before the {monthLabel(pr.ym[tenure])} tenure.</p>}
            {r.closesAt != null && r.closesAt > tenure && <p><Chip tone="bad">{duration(r.closesAt - tenure)} late</Chip> Your plan runs past the {monthLabel(pr.ym[tenure])} tenure.</p>}
            {r.closesAt === tenure && <p><Chip tone="good">On the tenure</Chip> Your plan finishes in the tenure's last month.</p>}
            {leftAtTenure > 0.5
              ? <p><Chip tone="warn">EMI falls short</Chip> Paying only the EMI would leave {money(leftAtTenure, p)} owing when the tenure ends{r.closesAtEmiOnly != null ? `, and take until ${monthLabel(pr.ym[r.closesAtEmiOnly])}` : ''}. Lenders usually extend the tenure or raise the EMI when this happens.</p>
              : r.closesAtEmiOnly != null && r.closesAtEmiOnly < tenure && <p>Paying only the EMI would already finish {duration(tenure - r.closesAtEmiOnly)} before the tenure ends.</p>}
            {emiToFit != null && Math.abs(emiToFit - emiNow) > 1 && <p className="note" style={{ margin: 0 }}>At today's rate, an EMI of {money(emiToFit, p)} would finish exactly on the tenure. Yours is {money(emiNow, p)}.</p>}
          </div>
        )}
        {tenure == null && <p className="note">Add the month your tenure ends under <button className="link" onClick={() => go('plan')}>Plan</button> to compare your plan with it.</p>}
        {saved > 1 && r.closesAt != null && r.closesAtEmiOnly != null && (
          <p className="note">Your extra payments finish the loan {duration(r.closesAtEmiOnly - r.closesAt)} sooner and save {money(saved, p)} in interest.</p>
        )}
        <LineChart
          labels={years.map((m) => pr.ym[m].slice(0, 4))}
          format={(n) => short(n, p)}
          series={[
            { name: 'Your plan', values: years.map((m) => r.balance[m]), color: 'var(--accent)' },
            { name: 'EMI only', values: years.map((m) => r.balanceEmiOnly[m]), color: 'var(--muted)', dashed: true },
          ]}
        />
      </Card>

      <Card
        title="Payment schedule"
        action={<button className="ghost small" onClick={() => setFull(!full)}>{full ? 'Show near months' : 'Show full schedule'}</button>}
      >
        <p className="note">
          Type what you really paid in a month and the rest of the schedule adjusts. Clear the box to go back to the plan.
          {recorded.length > 0 && ` Recorded so far: ${recorded.length} payment${recorded.length === 1 ? '' : 's'}, ${money(paidSoFar, p)}.`}
        </p>
        <div className="tablewrap">
          <table className="sched">
            <thead>
              <tr><th>Month</th><th className="r">Opening</th><th className="r">Rate</th><th className="r">Interest</th><th className="r">Planned</th><th>Actually paid</th><th className="r">Principal</th><th className="r">Closing</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const actual = actualOf(m)
                return (
                  <tr key={m} className={m === now ? 'current' : ''}>
                    <td>{monthLabel(pr.ym[m])}</td>
                    <td className="r">{money(opening(m), p)}</td>
                    <td className="r">{pct(r.rate[m], 2)}</td>
                    <td className="r">{money(r.interestByMonth[m], p)}</td>
                    <td className="r">{money(r.planned[m], p)}</td>
                    <td className="cellinput">
                      <Num optional value={actual} prefix={s} placeholder="as planned"
                        onChange={(n) => update((x) => editCheckin(x, pr.ym[m], (c) => ({ ...c, loans: setMapValue(c.loans, loan.id, n) })))} />
                    </td>
                    <td className="r">{money(r.paid[m] - r.interestByMonth[m], p)}</td>
                    <td className="r">{money(r.balance[m], p)}</td>
                    <td>{actual != null ? <Chip tone="good">Paid</Chip> : m < now ? <Chip tone="plain">Assumed</Chip> : m === now ? <Chip tone="warn">Due</Chip> : null}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {!full && to < last && <p className="note">Showing {monthLabel(pr.ym[from])} to {monthLabel(pr.ym[to])}. The loan runs to {monthLabel(pr.ym[last])}.</p>}
      </Card>

      <Card title="Year by year">
        <div className="tablewrap">
          <table>
            <thead><tr><th>Year</th><th className="r">Paid</th><th className="r">Interest</th><th className="r">Principal</th><th className="r">Balance at year end</th></tr></thead>
            <tbody>
              {[...byYear.entries()].map(([y, e]) => (
                <tr key={y}><td>{y}</td><td className="r">{money(e.paid, p)}</td><td className="r">{money(e.interest, p)}</td><td className="r">{money(e.paid - e.interest, p)}</td><td className="r">{money(e.end, p)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="When the lender changes something">
        <p className="note">Floating rate moved, or the bank revised your EMI? Add it here and the schedule recalculates from that month.</p>
        <p className="note">Interest on this loan is charged {daily ? `daily, between due dates on day ${loan.dueDay ?? 1} of each month` : 'monthly (rate ÷ 12)'}. Change that under <button className="link" onClick={() => go('plan')}>Plan</button> if your statement differs.</p>
        <div className="grid">
          <Field label="Rate changes from"><MonthInput value={rateDraft.month} min={daily ? addMonths(p.start, -1) : p.start} onChange={(v) => setRateDraft({ ...rateDraft, month: v })} /></Field>
          {daily && <Field label="Day of that month" hint="The date the new rate takes effect."><Num value={rateDraft.day} min={1} onChange={(n) => setRateDraft({ ...rateDraft, day: Math.min(31, Math.max(1, Math.round(n ?? 1))) })} /></Field>}
          <Field label="New interest rate per year"><Pct value={rateDraft.rate} onChange={(n) => setRateDraft({ ...rateDraft, rate: n })} /></Field>
        </div>
        <div className="actions">
          <button className="ghost" disabled={rateDraft.rate <= 0} onClick={() => { set({ rateChanges: [...(loan.rateChanges ?? []).filter((c) => c.month !== rateDraft.month), daily ? rateDraft : { month: rateDraft.month, rate: rateDraft.rate }] }); setRateDraft({ month: thisMonth(), day: 1, rate: 0 }) }}>Add rate change</button>
        </div>
        <div className="grid" style={{ marginTop: 16 }}>
          <Field label="EMI changes from"><MonthInput value={emiDraft.month} min={p.start} onChange={(v) => setEmiDraft({ ...emiDraft, month: v })} /></Field>
          <Field label="New EMI"><Num value={emiDraft.emi} prefix={s} onChange={(n) => setEmiDraft({ ...emiDraft, emi: n ?? 0 })} /></Field>
        </div>
        <div className="actions">
          <button className="ghost" disabled={emiDraft.emi <= 0} onClick={() => { set({ emiChanges: [...(loan.emiChanges ?? []).filter((c) => c.month !== emiDraft.month), emiDraft] }); setEmiDraft({ month: thisMonth(), emi: 0 }) }}>Add EMI change</button>
        </div>
        {((loan.rateChanges?.length ?? 0) > 0 || (loan.emiChanges?.length ?? 0) > 0) && (
          <div className="tablewrap" style={{ marginTop: 12 }}>
            <table>
              <thead><tr><th>From</th><th>Change</th><th /></tr></thead>
              <tbody>
                <tr><td>To begin with</td><td>Rate {pct(loan.rate, 2)}, EMI {money(loan.emi, p)}</td><td /></tr>
                {[...(loan.rateChanges ?? [])].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month)).map((c) => (
                  <tr key={'r' + c.month}><td>{daily && c.day ? `${c.day} ` : ''}{monthLabel(c.month)}</td><td>Rate becomes {pct(c.rate, 2)}</td>
                    <td className="r"><button className="icon" aria-label="Remove rate change" onClick={() => set({ rateChanges: loan.rateChanges!.filter((x) => x.month !== c.month) })}>×</button></td></tr>
                ))}
                {[...(loan.emiChanges ?? [])].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month)).map((c) => (
                  <tr key={'e' + c.month}><td>{monthLabel(c.month)}</td><td>EMI becomes {money(c.emi, p)}</td>
                    <td className="r"><button className="icon" aria-label="Remove EMI change" onClick={() => set({ emiChanges: loan.emiChanges!.filter((x) => x.month !== c.month) })}>×</button></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3>Prepayment plan</h3>
        <div className="grid">
          <Field label="Extra you pay every month"><Num value={loan.extraMonthly} prefix={s} onChange={(n) => set({ extraMonthly: n ?? 0 })} /></Field>
          <Field label="Yearly lump-sum prepayment"><Num value={loan.lumpSum} prefix={s} onChange={(n) => set({ lumpSum: n ?? 0 })} /></Field>
          <Field label="Amount originally borrowed" hint="Optional. Used for the share repaid."><Num optional value={loan.originalAmount} prefix={s} onChange={(n) => set({ originalAmount: n })} /></Field>
        </div>
        <p className="note">Balance, starting rate and lump-sum month are under <button className="link" onClick={() => go('plan')}>Plan</button>.</p>
      </Card>
    </>
  )
}
