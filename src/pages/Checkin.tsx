import { useEffect, useState } from 'react'
import { ymToIndex } from '../engine/engine'
import { thisMonth } from '../engine/sample'
import type { Checkin as CheckinT } from '../engine/types'
import { monthLabel, money } from '../format'
import { loggedSpend, splitLikePlan } from '../spending'
import { usePlan } from '../store'
import type { Page } from '../App'
import { Card, Chip, Empty, Field, MonthInput, Num, Stat } from '../ui'
import { symbol } from './editors'

export function Checkin({ go }: { go: (p: Page) => void }) {
  const { profile: p, projection: pr, update } = usePlan()
  const s = symbol(p)
  const [month, setMonth] = useState(thisMonth() < p.start ? p.start : thisMonth())
  const m = Math.max(0, Math.min(479, ymToIndex(month) - ymToIndex(p.start)))
  const existing = p.checkins.find((c) => c.month === month)

  const log = loggedSpend(p, month)
  const planFor = (): CheckinT => ({
    month,
    income: Math.round(pr.income[m]),
    emergency: Math.round(pr.emergencyPlanned[m]),
    longTerm: Math.round(pr.longTermPlanned[m]),
    goals: Object.fromEntries(pr.goals.map((g) => [g.id, Math.round(g.planned[m])])),
    loans: Object.fromEntries(pr.loans.filter((l) => l.planned[m] > 0).map((l) => [l.id, Math.round(l.planned[m])])),
  })
  const [draft, setDraft] = useState<CheckinT>(existing ?? planFor())
  useEffect(() => {
    setDraft(existing ?? planFor())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])

  // the month's sums: what came in, what went out, and what that leaves
  const income = draft.income ?? Math.round(pr.income[m])
  const spent = log.count > 0 ? log.total : draft.spent ?? pr.living[m]
  const spentSource = log.count > 0 ? 'log' : draft.spent != null ? 'typed' : 'plan'
  const loansPaid = pr.loans.reduce((a, l) => a + (l.planned[m] > 0 ? draft.loans?.[l.id] ?? 0 : 0), 0)
  const draftSaved = (draft.emergency ?? 0) + (draft.longTerm ?? 0) + pr.goals.reduce((a, g) => a + (draft.goals?.[g.id] ?? 0), 0)
  const available = income - spent - loansPaid
  const gap = available - draftSaved
  // planned amounts are rounded per pot, so allow a few units of rounding
  const settled = Math.abs(gap) < 3
  const fillFromLeft = () => {
    const parts = splitLikePlan(available, [pr.emergencyPlanned[m], ...pr.goals.map((g) => g.planned[m]), pr.longTermPlanned[m]])
    setDraft({ ...draft, emergency: parts[0], goals: Object.fromEntries(pr.goals.map((g, i) => [g.id, parts[i + 1]])), longTerm: parts[parts.length - 1] })
  }

  const savedOf = (c: CheckinT) => (c.emergency ?? 0) + (c.longTerm ?? 0) + Object.values(c.goals ?? {}).reduce((a, b) => a + b, 0)
  const plannedAt = (i: number) => pr.emergencyPlanned[i] + pr.longTermPlanned[i] + pr.goals.reduce((a, g) => a + g.planned[i], 0)
  const history = [...p.checkins].sort((a, b) => ymToIndex(b.month) - ymToIndex(a.month))
  const totalSaved = history.reduce((a, c) => a + savedOf(c), 0)
  const totalPlanned = history.reduce((a, c) => a + plannedAt(ymToIndex(c.month) - ymToIndex(p.start)), 0)

  return (
    <>
      {history.length > 0 && (
        <div className="stats">
          <Stat label="Months checked in" value={String(history.length)} />
          <Stat label="Actually saved" value={money(totalSaved, p)} />
          <Stat label="Plan for those months" value={money(totalPlanned, p)} />
          <Stat label={totalSaved >= totalPlanned ? 'Ahead by' : 'Behind by'} value={money(Math.abs(totalSaved - totalPlanned), p)} />
        </div>
      )}

      <Card title={`Check in for ${monthLabel(month)}`}>
        <p className="note">The boxes start with what the plan expected. Change any that were different, then save. Your real numbers replace the plan for this month and every later date adjusts.</p>
        <div className="grid">
          <Field label="Month"><MonthInput value={month} min={p.start} onChange={setMonth} /></Field>
        </div>
        <h3>Money in and out</h3>
        <div className="grid">
          <Field label="Income received" hint={`The plan expected ${money(pr.income[m], p)}.`}>
            <Num value={income} prefix={s} onChange={(n) => setDraft({ ...draft, income: n ?? 0 })} />
          </Field>
          {log.count > 0 ? (
            <Field label="Spent on living" hint={`From your spending log: ${log.count} entr${log.count === 1 ? 'y' : 'ies'}. It updates as you log.`}>
              <span className="num locked"><span className="affix">{s}</span><input readOnly aria-readonly="true" value={String(Math.round(log.total))} /></span>
            </Field>
          ) : (
            <Field label="Spent on living" hint={`Nothing is logged for ${monthLabel(month)}. Type a total, or leave it empty to assume the plan's ${money(pr.living[m], p)}.`}>
              <Num optional value={draft.spent} prefix={s} placeholder={String(Math.round(pr.living[m]))} onChange={(n) => setDraft({ ...draft, spent: n })} />
            </Field>
          )}
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button className="link" onClick={() => go('spend')}>{log.count > 0 ? 'Open the spending log' : 'Log this month\u2019s spending'}</button>
        </div>
        <h3>Put into savings</h3>
        <div className="grid">
          <Field label="Emergency fund"><Num value={draft.emergency} prefix={s} onChange={(n) => setDraft({ ...draft, emergency: n ?? 0 })} /></Field>
          {pr.goals.map((g) => (
            <Field key={g.id} label={g.name}>
              <Num value={draft.goals?.[g.id] ?? 0} prefix={s} onChange={(n) => setDraft({ ...draft, goals: { ...draft.goals, [g.id]: n ?? 0 } })} />
            </Field>
          ))}
          <Field label="Long-term investments"><Num value={draft.longTerm} prefix={s} onChange={(n) => setDraft({ ...draft, longTerm: n ?? 0 })} /></Field>
        </div>
        {pr.loans.some((l) => l.planned[m] > 0) && (
          <>
            <h3>Paid on loans</h3>
            <div className="grid">
              {pr.loans.filter((l) => l.planned[m] > 0).map((l) => (
                <Field key={l.id} label={l.name}>
                  <Num value={draft.loans?.[l.id] ?? 0} prefix={s} onChange={(n) => setDraft({ ...draft, loans: { ...draft.loans, [l.id]: n ?? 0 } })} />
                </Field>
              ))}
            </div>
          </>
        )}
        <div className="sums">
          <div><span>Income</span><strong>{money(income, p)}</strong></div>
          <div><span>Spent on living{spentSource === 'log' ? ' (from log)' : spentSource === 'plan' ? ' (plan figure)' : ''}</span><strong>− {money(spent, p)}</strong></div>
          {loansPaid > 0 && <div><span>Paid on loans</span><strong>− {money(loansPaid, p)}</strong></div>}
          <div className="sums-total"><span>Left to save</span><strong>{money(available, p)}</strong></div>
          <div><span>Put into savings above</span><strong>{money(draftSaved, p)}</strong></div>
          <div className={settled ? 'ok' : gap > 0 ? 'ok' : 'short'}>
            <span>{settled ? 'Everything is accounted for' : gap > 0 ? 'Not yet put anywhere' : 'More saved than was left'}</span>
            <strong>{settled ? '' : money(Math.abs(gap), p)}</strong>
          </div>
          {!settled && available >= 0 && (
            <button className="ghost small" onClick={fillFromLeft}>Set savings to {money(available, p)}, split like the plan</button>
          )}
        </div>
        <div className="actions">
          <button className="primary" onClick={() => update((x) => ({ ...x, checkins: [...x.checkins.filter((c) => c.month !== month), { ...draft, month, income, spent: log.count > 0 ? log.total : draft.spent }] }))}>
            {existing ? 'Update check-in' : 'Save check-in'}
          </button>
          {existing && <Chip tone="good">Saved</Chip>}
        </div>
      </Card>

      <Card title="Past check-ins">
        {history.length === 0 ? (
          <Empty>None yet. One check-in a month is enough to keep the plan honest.</Empty>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Month</th><th className="r">Saved</th><th className="r">Plan</th><th className="r">Spent</th><th /><th /></tr>
              </thead>
              <tbody>
                {history.map((c) => {
                  const i = ymToIndex(c.month) - ymToIndex(p.start)
                  const diff = savedOf(c) - plannedAt(i)
                  const logged = loggedSpend(p, c.month)
                  const spentShown = logged.count > 0 ? logged.total : c.spent
                  return (
                    <tr key={c.month}>
                      <td><button className="link" onClick={() => setMonth(c.month)}>{monthLabel(c.month)}</button></td>
                      <td className="r">{money(savedOf(c), p)}</td>
                      <td className="r">{money(plannedAt(i), p)}</td>
                      <td className="r">{spentShown != null ? money(spentShown, p) : '-'}</td>
                      <td><Chip tone={diff >= -1 ? 'good' : 'warn'}>{diff >= -1 ? (diff > 1 ? `+${money(diff, p)}` : 'On plan') : money(diff, p)}</Chip></td>
                      <td className="r"><button className="icon" aria-label="Remove check-in" onClick={() => update((x) => ({ ...x, checkins: x.checkins.filter((y) => y.month !== c.month) }))}>×</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
