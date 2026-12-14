import { useMemo, useState } from 'react'
import { addMonths, project, requiredInHand } from '../engine/engine'
import { thisMonth, uid } from '../engine/sample'
import type { Profile, Projection } from '../engine/types'
import { money } from '../format'
import { milestones, nowIndex } from '../milestones'
import { usePlan } from '../store'
import { Card, Chip, Field, MonthInput, Num, Toggle } from '../ui'
import { symbol } from './editors'

export function WhatIf() {
  const { profile: p, projection: base, update } = usePlan()
  const s = symbol(p)
  const firstMonth = addMonths(thisMonth() < p.start ? p.start : thisMonth(), 1)
  const [month, setMonth] = useState(firstMonth)
  const [inHand, setInHand] = useState<number | undefined>()
  const [living, setLiving] = useState<number | undefined>()
  const [extra, setExtra] = useState<Record<string, number | undefined>>({})
  const [wanted, setWanted] = useState<Record<string, boolean>>({})
  const [need, setNeed] = useState<{ value: number | null; done: boolean } | null>(null)

  const scenario: Profile = useMemo(() => {
    const changes = inHand != null || living != null ? [...p.changes, { id: '__scenario', month, note: 'What-if', inHand, livingCosts: living }] : p.changes
    const loans = p.loans.map((l) => (extra[l.id] != null ? { ...l, extraMonthly: extra[l.id] as number } : l))
    return { ...p, changes, loans }
  }, [p, month, inHand, living, extra])
  const sc = useMemo(() => project(scenario), [scenario])
  const changed = inHand != null || living != null || Object.values(extra).some((v) => v != null)

  const before = milestones(p, base)
  const after = milestones(scenario, sc)

  const targets = [
    ...base.goals.map((g) => ({ key: g.id, label: `${g.name} on time` })),
    ...(p.longTerm.monthlySpend > 0 ? [{ key: '__fi', label: `Independent by ${p.longTerm.targetAge}` }] : []),
  ]
  const ok = (pr: Projection) =>
    targets.every((t) => {
      if (!wanted[t.key]) return true
      if (t.key === '__fi') return pr.fi.funded >= 1
      const g = pr.goals.find((x) => x.id === t.key)
      return g != null && g.reachedAt != null && g.reachedAt <= g.deadlineAt
    })
  const anyWanted = targets.some((t) => wanted[t.key])

  return (
    <>
      <Card title="Try a change">
        <p className="note">Nothing here is saved until you choose to keep it. Leave a box empty to keep that part of your plan as it is.</p>
        <div className="grid">
          <Field label="From which month"><MonthInput value={month} min={p.start} onChange={setMonth} /></Field>
          <Field label="Take-home per month becomes"><Num optional value={inHand} prefix={s} placeholder={String(Math.round(p.inHand))} onChange={setInHand} /></Field>
          <Field label="Living costs per month become" hint="Total excluding loans."><Num optional value={living} prefix={s} onChange={setLiving} /></Field>
          {p.loans.map((l) => (
            <Field key={l.id} label={`${l.name}: extra paid per month`} hint={`Now ${money(l.extraMonthly, p)}.`}>
              <Num optional value={extra[l.id]} prefix={s} onChange={(n) => setExtra({ ...extra, [l.id]: n })} />
            </Field>
          ))}
        </div>
      </Card>

      <Card title="What moves">
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Milestone</th><th>Today's plan</th><th>With this change</th></tr>
            </thead>
            <tbody>
              {before.map((b) => {
                const a = after.find((x) => x.key === b.key)
                const moved = a != null && (a.when !== b.when || a.status !== b.status)
                return (
                  <tr key={b.key}>
                    <td>{b.label}</td>
                    <td>{b.when}<div className="sub">{b.status}</div></td>
                    <td className={moved ? 'moved' : ''}>
                      {changed && a ? (<>{a.when}<div className="sub"><Chip tone={a.tone}>{a.status}</Chip></div></>) : <span className="sub">no change yet</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {changed && (
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                update((x) => ({
                  ...x,
                  changes: inHand != null || living != null ? [...x.changes, { id: uid('c'), month, note: 'From what-if', inHand, livingCosts: living }] : x.changes,
                  loans: x.loans.map((l) => (extra[l.id] != null ? { ...l, extraMonthly: extra[l.id] as number } : l)),
                }))
                setInHand(undefined)
                setLiving(undefined)
                setExtra({})
              }}
            >
              Keep this in my plan
            </button>
            <button className="ghost" onClick={() => { setInHand(undefined); setLiving(undefined); setExtra({}) }}>Clear</button>
          </div>
        )}
      </Card>

      {targets.length > 0 && (
        <Card title="What pay would I need?">
          <p className="note">Pick what you want on time. This finds the take-home you would need from the month chosen above, with everything else unchanged.</p>
          <div className="checks">
            {targets.map((t) => (
              <Toggle key={t.key} label={t.label} checked={!!wanted[t.key]} onChange={(b) => { setWanted({ ...wanted, [t.key]: b }); setNeed(null) }} />
            ))}
          </div>
          <div className="actions">
            <button
              className="primary"
              disabled={!anyWanted}
              onClick={() => {
                if (ok(base)) setNeed({ value: null, done: true })
                else setNeed({ value: requiredInHand(p, month, ok), done: false })
              }}
            >
              Work it out
            </button>
          </div>
          {need && (
            <div className="result">
              {need.done ? (
                <p>Your current plan already gets there. No extra pay is needed.</p>
              ) : need.value == null ? (
                <p>No realistic pay gets there from that month. Try a later deadline or a bigger share of savings for that goal.</p>
              ) : (
                <>
                  <p>
                    You would need about <strong>{money(Math.ceil(need.value / 100) * 100, p)}</strong> take-home per month from then,
                    which is {money(Math.ceil(need.value / 100) * 100 - base.income[nowIndex(p)], p)} more than your pay today.
                  </p>
                  <button className="ghost small" onClick={() => setInHand(Math.ceil((need.value as number) / 100) * 100)}>Try it above</button>
                </>
              )}
            </div>
          )}
        </Card>
      )}
    </>
  )
}
