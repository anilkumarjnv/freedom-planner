import { useState } from 'react'
import { editCheckin, setMapValue } from '../actuals'
import { goalTarget } from '../engine/engine'
import type { Checkin } from '../engine/types'
import { duration, monthLabel, money, pct, short } from '../format'
import { ageAt, nowIndex } from '../milestones'
import { usePlan } from '../store'
import { Card, Chip, LineChart, Num, Stat } from '../ui'
import type { Page } from '../App'
import { symbol } from './editors'

interface Pool {
  key: string
  name: string
  balance: number[]
  planned: number[]
  contributed: number[]
  target: (m: number) => number
  reachedAt: number | null
  deadlineAt: number | null
  startBalance: number
  returnRate: number
  actual: (c: Checkin | undefined) => number | undefined
  write: (c: Checkin, v: number | undefined) => Checkin
  note: string
}

export function Goals({ go }: { go: (p: Page) => void }) {
  const { profile: p, projection: pr, update } = usePlan()
  const s = symbol(p)
  const now = nowIndex(p)
  const [sel, setSel] = useState('ef')
  const [full, setFull] = useState(false)

  const fiToday = p.longTerm.monthlySpend * 12 * p.longTerm.multiple
  const pools: Pool[] = [
    {
      key: 'ef', name: 'Emergency fund', balance: pr.emergency, planned: pr.emergencyPlanned, contributed: pr.emergencyIn,
      target: (m) => pr.emergencyTarget[m], reachedAt: pr.emergencyFullAt, deadlineAt: null,
      startBalance: p.emergency.saved, returnRate: p.emergency.returnRate,
      actual: (c) => c?.emergency, write: (c, v) => ({ ...c, emergency: v }),
      note: `Target is ${p.emergency.fullMonths} months of essentials plus loan EMIs. It rises with inflation and drops when a loan closes.`,
    },
    ...p.goals.map((g, i): Pool => {
      const r = pr.goals[i]
      return {
        key: g.id, name: g.name, balance: r.balance, planned: r.planned, contributed: r.contributed,
        target: (m) => goalTarget(g, m), reachedAt: r.reachedAt, deadlineAt: r.deadlineAt,
        startBalance: g.saved, returnRate: g.returnRate,
        actual: (c) => c?.goals?.[g.id], write: (c, v) => ({ ...c, goals: setMapValue(c.goals, g.id, v) }),
        note: g.kind === 'property'
          ? 'Target is the down payment plus buying costs. It rises with the property price until you buy.'
          : g.growth > 0 ? 'Target rises with the price growth you set.' : 'Target is fixed.',
      }
    }),
    {
      key: 'lt', name: 'Long-term fund', balance: pr.longTerm, planned: pr.longTermPlanned, contributed: pr.longTermIn,
      target: (m) => fiToday * Math.pow(1 + p.inflation, (m + 1) / 12) - (p.countRetirementAccount ? pr.retirementAccount[m] : 0),
      reachedAt: pr.fi.firstAge == null ? null : (pr.fi.firstAge - ageAt(p, 0)) * 12 - 1, deadlineAt: pr.fi.targetIndex,
      startBalance: p.longTerm.saved, returnRate: p.longTerm.returnRate,
      actual: (c) => c?.longTerm, write: (c, v) => ({ ...c, longTerm: v }),
      note: p.countRetirementAccount
        ? 'Target is what your investments must reach for independence, after counting your retirement account. It rises with inflation.'
        : 'Target is the amount needed for independence. It rises with inflation.',
    },
  ]
  const pool = pools.find((x) => x.key === sel) ?? pools[0]
  const ci = (m: number) => p.checkins.find((c) => c.month === pr.ym[m])
  const put = pool.contributed.slice(0, now + 1).reduce((a, b) => a + b, 0)
  const targetNow = pool.target(now)
  const late = pool.reachedAt != null && pool.deadlineAt != null ? pool.reachedAt - pool.deadlineAt : null

  // flat monthly amount that would reach the target by the deadline, from this month
  let needed: number | null = null
  if (pool.deadlineAt != null && pool.deadlineAt >= now && (late == null || late > 0)) {
    const n = pool.deadlineAt - now + 1
    const rm = Math.max(pool.returnRate / 12, 1e-9)
    const have = (now === 0 ? pool.startBalance : pool.balance[now - 1]) * Math.pow(1 + rm, n)
    const gap = pool.target(pool.deadlineAt) - have
    needed = gap <= 0 ? 0 : (gap * rm) / (Math.pow(1 + rm, n) - 1)
  }

  const end = Math.min(479, Math.max(pool.reachedAt ?? 0, pool.deadlineAt ?? 0, now + 12) + 6)
  const from = full ? 0 : Math.max(0, now - 3)
  const to = full ? end : Math.min(end, now + 12)
  const rows = Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k)
  const step = Math.max(1, Math.ceil((end + 1) / 60))
  const pts = Array.from({ length: Math.floor(end / step) + 1 }, (_, k) => k * step)

  return (
    <>
      <div className="tabs" role="tablist">
        {pools.map((x) => (
          <button key={x.key} role="tab" aria-selected={x.key === pool.key} className={x.key === pool.key ? 'on' : ''} onClick={() => setSel(x.key)}>{x.name}</button>
        ))}
      </div>

      <div className="stats">
        <Stat label="Balance" value={short(pool.balance[now], p)} sub={`after ${monthLabel(pr.ym[now])}`} />
        <Stat label="Target right now" value={short(targetNow, p)} sub={targetNow > 0 ? `${pct(Math.min(1, pool.balance[now] / targetNow))} there` : undefined} />
        <Stat label="Put in so far" value={short(put, p)} sub="since plan start" />
        <Stat
          label={pool.key === 'lt' ? 'Independent at' : 'Reached by'}
          value={pool.reachedAt == null ? 'Not in 40 yrs' : pool.key === 'lt' ? `Age ${pr.fi.firstAge}` : monthLabel(pr.ym[pool.reachedAt])}
          sub={late == null ? (pool.reachedAt != null && pool.reachedAt > now ? `in ${duration(pool.reachedAt - now)}` : undefined) : late > 0 ? `${duration(late)} late` : 'on time'}
        />
      </div>

      {needed != null && needed > 0 && (
        <Card>
          <p>
            To have this by {monthLabel(pr.ym[Math.min(479, pool.deadlineAt! + 1)])} you would need to put in about <strong>{money(needed, p)}</strong> every month from now.
            The plan currently puts in {money(pool.planned[now], p)} this month.
          </p>
          <div className="actions">
            <button className="ghost small" onClick={() => go('whatif')}>See what pay gets you there</button>
            <button className="ghost small" onClick={() => go('plan')}>Change its share of savings</button>
          </div>
        </Card>
      )}

      <Card title="Balance against target">
        <LineChart
          labels={pts.map((m) => monthLabel(pr.ym[m]))}
          format={(n) => short(n, p)}
          series={[
            { name: 'Balance', values: pts.map((m) => pool.balance[m]), color: 'var(--accent)' },
            { name: 'Target', values: pts.map((m) => Math.max(0, pool.target(m))), color: 'var(--muted)', dashed: true },
          ]}
        />
        <p className="note">{pool.note}</p>
      </Card>

      <Card title="Month by month" action={<button className="ghost small" onClick={() => setFull(!full)}>{full ? 'Show near months' : 'Show all months'}</button>}>
        <p className="note">Type what you really put in. Clear the box to go back to the plan. A month left blank is assumed to follow the plan.</p>
        <div className="tablewrap">
          <table className="sched">
            <thead><tr><th>Month</th><th className="r">Planned</th><th>Actually put in</th><th className="r">Balance</th><th className="r">Target</th><th /></tr></thead>
            <tbody>
              {rows.map((m) => {
                const actual = pool.actual(ci(m))
                const reached = pool.balance[m] >= pool.target(m) - 0.5
                return (
                  <tr key={m} className={m === now ? 'current' : ''}>
                    <td>{monthLabel(pr.ym[m])}</td>
                    <td className="r">{money(pool.planned[m], p)}</td>
                    <td className="cellinput">
                      <Num optional value={actual} prefix={s} placeholder="as planned"
                        onChange={(n) => update((x) => editCheckin(x, pr.ym[m], (c) => pool.write(c, n)))} />
                    </td>
                    <td className="r">{money(pool.balance[m], p)}</td>
                    <td className="r">{money(Math.max(0, pool.target(m)), p)}</td>
                    <td>
                      {reached ? <Chip tone="good">Target met</Chip>
                        : actual != null ? <Chip tone={actual >= pool.planned[m] - 0.5 ? 'good' : 'warn'}>{actual >= pool.planned[m] - 0.5 ? 'Logged' : 'Below plan'}</Chip>
                        : m < now ? <Chip tone="plain">Assumed</Chip> : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
