import { ymToIndex } from './engine/engine'
import { thisMonth } from './engine/sample'
import type { Profile, Projection } from './engine/types'
import { duration, monthLabel, short } from './format'

export interface Milestone {
  key: string
  label: string
  /** Month index reached, or null when not within 40 years. */
  at: number | null
  when: string
  amount?: string
  tone: 'good' | 'bad' | 'warn' | 'plain'
  status: string
}

export function nowIndex(p: Profile): number {
  return Math.max(0, Math.min(479, ymToIndex(thisMonth()) - ymToIndex(p.start)))
}

export function ageAt(p: Profile, m: number): number {
  return Math.floor((ymToIndex(p.start) + m - ymToIndex(p.born)) / 12)
}

export function milestones(p: Profile, pr: Projection): Milestone[] {
  const now = nowIndex(p)
  const out: Milestone[] = []
  const when = (m: number | null) => (m == null ? 'Not within 40 years' : monthLabel(pr.ym[m]))
  const until = (m: number | null): Pick<Milestone, 'tone' | 'status'> =>
    m == null ? { tone: 'bad', status: 'Out of reach' } : m <= now ? { tone: 'good', status: 'Reached' } : { tone: 'plain', status: `in ${duration(m - now)}` }

  if (p.emergency.fullMonths > 0) {
    out.push({ key: 'ef-min', label: `Emergency fund: ${p.emergency.minMonths} months`, at: pr.emergencyMinAt, when: when(pr.emergencyMinAt), ...until(pr.emergencyMinAt) })
    out.push({
      key: 'ef-full', label: `Emergency fund: ${p.emergency.fullMonths} months`, at: pr.emergencyFullAt, when: when(pr.emergencyFullAt),
      amount: pr.emergencyFullAt != null ? short(pr.emergencyTarget[pr.emergencyFullAt], p) : undefined, ...until(pr.emergencyFullAt),
    })
  }
  for (const l of pr.loans) {
    const saved = l.interestEmiOnly - l.interest
    out.push({
      key: `loan-${l.id}`, label: `${l.name} paid off`, at: l.closesAt, when: when(l.closesAt),
      amount: saved > 1 ? `${short(saved, p)} interest saved` : undefined,
      ...(l.closesAt == null ? { tone: 'bad' as const, status: 'Never closes' } : until(l.closesAt)),
    })
  }
  for (const g of pr.goals) {
    let tone: Milestone['tone'] = 'bad'
    let status = 'Out of reach'
    if (g.reachedAt != null) {
      const late = g.reachedAt - g.deadlineAt
      if (late <= 0) {
        tone = 'good'
        status = late === 0 ? 'On time' : `On time, ${duration(-late)} early`
      } else {
        tone = late <= 6 ? 'warn' : 'bad'
        status = `${duration(late)} late`
      }
    }
    out.push({
      key: `goal-${g.id}`, label: g.name, at: g.reachedAt, when: when(g.reachedAt),
      amount: short(g.targetWhenReached ?? g.targetAtDeadline, p), tone, status,
    })
  }
  if (p.longTerm.monthlySpend > 0) {
    const fa = pr.fi.firstAge
    const funded = Math.round(pr.fi.funded * 100)
    out.push({
      key: 'fi', label: 'Financial independence',
      at: fa == null ? null : (fa - ageAt(p, 0)) * 12 - 1,
      when: fa == null ? 'Not within 40 years' : `Age ${fa}`,
      amount: short(pr.fi.targetAtAge, p),
      tone: fa != null && fa <= p.longTerm.targetAge ? 'good' : funded >= 90 ? 'warn' : 'bad',
      status: `${funded}% funded at ${p.longTerm.targetAge}`,
    })
  }
  return out.sort((a, b) => (a.at ?? 1e9) - (b.at ?? 1e9))
}
