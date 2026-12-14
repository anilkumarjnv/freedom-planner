import { useState } from 'react'
import { ymToIndex } from '../engine/engine'
import { thisMonth, uid } from '../engine/sample'
import type { Change } from '../engine/types'
import { monthLabel, money } from '../format'
import { usePlan } from '../store'
import { Card, Empty, Field, MonthInput, Num } from '../ui'
import { symbol } from './editors'

export function Changes() {
  const { profile: p, projection: pr, update } = usePlan()
  const s = symbol(p)
  const blank = (): Change => ({ id: uid('c'), month: thisMonth() < p.start ? p.start : thisMonth(), note: '' })
  const [draft, setDraft] = useState<Change>(blank)
  const sorted = [...p.changes].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month))
  const hasValue = draft.inHand != null || draft.retirementContribution != null || draft.livingCosts != null
  const at = (ym: string) => Math.max(0, Math.min(479, ymToIndex(ym) - ymToIndex(p.start)))

  return (
    <>
      <Card title="Something changed?">
        <p className="note">Got a hike, switched jobs, moved city? Add it once. Fill only what changed; the plan recalculates from that month. You can also enter a future month to plan ahead.</p>
        <div className="grid">
          <Field label="From which month"><MonthInput value={draft.month} min={p.start} onChange={(v) => setDraft({ ...draft, month: v })} /></Field>
          <Field label="What changed">
            <input value={draft.note} placeholder="Appraisal, job switch, moved flat" onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </Field>
          <Field label="New take-home per month"><Num optional value={draft.inHand} prefix={s} onChange={(n) => setDraft({ ...draft, inHand: n })} /></Field>
          <Field label="New retirement contribution" hint="Leave blank to keep the same share of your pay."><Num optional value={draft.retirementContribution} prefix={s} onChange={(n) => setDraft({ ...draft, retirementContribution: n })} /></Field>
          <Field label="New living costs per month" hint="Total excluding loan payments. Leave blank if unchanged."><Num optional value={draft.livingCosts} prefix={s} onChange={(n) => setDraft({ ...draft, livingCosts: n })} /></Field>
        </div>
        <button
          className="primary"
          disabled={!hasValue}
          onClick={() => {
            update((x) => ({ ...x, changes: [...x.changes, draft] }))
            setDraft(blank())
          }}
        >
          Add change
        </button>
      </Card>

      <Card title="History">
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>From</th><th>What</th><th className="r">Take-home</th><th className="r">Living costs</th><th className="r">Savings then</th><th /></tr>
            </thead>
            <tbody>
              <tr>
                <td>{monthLabel(p.start)}</td><td>Plan start</td><td className="r">{money(p.inHand, p)}</td>
                <td className="r">{money(pr.living[0], p)}</td><td className="r">{money(pr.savings[0], p)}</td><td />
              </tr>
              {sorted.map((c) => (
                <tr key={c.id}>
                  <td>{monthLabel(c.month)}</td>
                  <td>{c.note || '-'}</td>
                  <td className="r">{c.inHand != null ? money(c.inHand, p) : '-'}</td>
                  <td className="r">{c.livingCosts != null ? money(c.livingCosts, p) : '-'}</td>
                  <td className="r">{money(pr.savings[at(c.month)], p)}</td>
                  <td className="r"><button className="icon" aria-label="Remove change" onClick={() => update((x) => ({ ...x, changes: x.changes.filter((y) => y.id !== c.id) }))}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sorted.length === 0 && <Empty>No changes logged yet.</Empty>}
      </Card>
    </>
  )
}
