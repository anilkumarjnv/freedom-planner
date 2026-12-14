import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { project, requiredInHand, ymToIndex, indexToYm } from './engine'
import type { Profile } from './types'
import { sampleProfile } from './sample'

const PRIVATE = 'private/my-profile.json'

describe('engine: generic behaviour', () => {
  const base = sampleProfile()

  it('round-trips month labels', () => {
    expect(indexToYm(ymToIndex('2031-12'))).toBe('2031-12')
  })

  it('produces a full projection without NaN', () => {
    const pr = project(base)
    for (const arr of [pr.income, pr.living, pr.savings, pr.emergency, pr.longTerm, pr.netWorth]) {
      expect(arr.length).toBe(480)
      expect(arr.every(Number.isFinite)).toBe(true)
    }
  })

  it('works with no loans and no goals', () => {
    const p: Profile = { ...base, loans: [], goals: [] }
    const pr = project(p)
    expect(pr.loans.length).toBe(0)
    expect(pr.emergencyFullAt).not.toBeNull()
    expect(pr.longTerm[479]).toBeGreaterThan(0)
  })

  it('a logged hike raises savings from that month only', () => {
    const before = project(base)
    const after = project({ ...base, changes: [{ id: 'c', month: '2027-06', note: 'hike', inHand: base.inHand + 10000 }] })
    const k = ymToIndex('2027-06') - ymToIndex(base.start)
    expect(after.savings[k - 1]).toBeCloseTo(before.savings[k - 1], 6)
    expect(after.savings[k] - before.savings[k]).toBeCloseTo(10000 * base.saveShare, 6)
  })

  it('assumed raises restart 12 months after a logged pay change', () => {
    const pr = project({ ...base, changes: [{ id: 'c', month: '2027-04', note: 'hike', inHand: 70000 }] })
    const k = ymToIndex('2027-04') - ymToIndex(base.start)
    expect(pr.income[k + 11]).toBeCloseTo(70000, 6)
    expect(pr.income[k + 12]).toBeCloseTo(70000 * (1 + base.raise), 6)
  })

  it('more pay never delays a goal, and the solver finds the pay that hits a deadline', () => {
    const g = base.goals[0]
    const need = requiredInHand(base, '2027-01', (pr) => {
      const r = pr.goals.find((x) => x.id === g.id)!
      return r.reachedAt != null && r.reachedAt <= r.deadlineAt
    })
    if (need != null) {
      const pr = project({ ...base, changes: [{ id: 'x', month: '2027-01', note: '', inHand: need * 1.001 }] })
      const r = pr.goals.find((x) => x.id === g.id)!
      expect(r.reachedAt).not.toBeNull()
      expect(r.reachedAt!).toBeLessThanOrEqual(r.deadlineAt)
    }
  })

  it('paying extra closes a loan sooner and saves interest', () => {
    const pr = project(base)
    for (const l of pr.loans) {
      if (l.closesAt != null && l.closesAtEmiOnly != null) expect(l.closesAt).toBeLessThanOrEqual(l.closesAtEmiOnly)
      expect(l.interest).toBeLessThanOrEqual(l.interestEmiOnly + 1)
    }
  })
})

// Cross-check against the spreadsheet this app grew out of. The profile is personal, so it lives
// in a git-ignored folder and the check is skipped when the file is absent.
describe.skipIf(!existsSync(PRIVATE))('engine: matches the reference spreadsheet', () => {
  const p = existsSync(PRIVATE) ? (JSON.parse(readFileSync(PRIVATE, 'utf8')) as Profile) : sampleProfile()
  const pr = project(p)
  const idx = (ym: string) => ymToIndex(ym) - ymToIndex(p.start)

  it('first-year savings', () => expect(pr.savings[0]).toBeCloseTo(4780, 6))
  it('loan closes Jul 2034', () => expect(pr.loans[0].closesAt).toBe(idx('2034-07')))
  it('loan schedule matches the spreadsheet to the rupee', () => {
    const l = pr.loans[0]
    // [interest, closing balance] for Nov 2026 onwards, from the sheet's Loan Schedule
    const sheet = [[19358, 3053865], [18825, 3047170], [19410, 3041060], [19371, 3034911], [17461, 3026852], [19281, 3020613], [18620, 3013713], [19197, 3007390], [18539, 2775409], [17679, 2767568]]
    sheet.forEach(([interest, closing], m) => {
      expect(l.interestByMonth[m]).toBe(interest)
      expect(l.balance[m]).toBe(closing)
    })
    expect(l.balance[idx('2034-05')]).toBe(158705)
    expect(l.interest).toBe(997836)
    expect(l.closesAtEmiOnly).toBe(idx('2056-06'))
  })
  it('emergency fund full May 2029', () => expect(pr.emergencyFullAt).toBe(idx('2029-05')))
  it('bike reached Dec 2032', () => expect(pr.goals[0].reachedAt).toBe(idx('2032-12')))
  it('property cash reached Apr 2039', () => expect(pr.goals[1].reachedAt).toBe(idx('2039-04')))
  it('about 99% funded at 50, first FI age 51', () => {
    expect(pr.fi.funded).toBeGreaterThan(0.975)
    expect(pr.fi.funded).toBeLessThan(0.995)
    expect(pr.fi.firstAge).toBe(51)
  })
  it('a Nov 2027 switch to 1,36,931 in-hand puts the bike on time', () => {
    const sw = project({ ...p, changes: [{ id: 's', month: '2027-11', note: '', inHand: 136931 }] })
    expect(sw.goals[0].reachedAt).toBeLessThanOrEqual(sw.goals[0].deadlineAt)
    expect(sw.goals[1].reachedAt).toBe(idx('2030-11'))
  })
})

describe('engine: daily interest', () => {
  const loan = { id: 'l', name: 'Loan', balance: 1000000, rate: 0.073, emi: 10000, extraMonthly: 0, lumpSum: 0, lumpMonth: 1, lumpSource: 'other' as const, investFreed: false }
  const base = { ...sampleProfile(), start: '2027-02', loans: [loan], goals: [] }

  it('charges by the days between due dates, rounded to a whole unit', () => {
    const l = project({ ...base, loans: [{ ...loan, interestMethod: 'daily' as const, dueDay: 10 }] }).loans[0]
    // 10 Jan to 10 Feb 2027 is 31 days; 10 Feb to 10 Mar is 28
    expect(l.interestByMonth[0]).toBe(Math.round((1000000 * 0.073 * 31) / 365))
    expect(l.interestByMonth[1]).toBe(Math.round((l.balance[0] * 0.073 * 28) / 365))
  })

  it('splits a period at the day the rate changes', () => {
    const l = project({ ...base, loans: [{ ...loan, interestMethod: 'daily' as const, dueDay: 10, rateChanges: [{ month: '2027-01', day: 20, rate: 0.0365 }] }] }).loans[0]
    // 10 days at 7.3% then 21 days at 3.65%
    expect(l.interestByMonth[0]).toBe(Math.round((1000000 * (0.073 * 10 + 0.0365 * 21)) / 365))
    expect(l.rate[0]).toBeCloseTo(0.0365, 9)
  })

  it('monthly interest is unchanged when no method is set', () => {
    const l = project(base).loans[0]
    expect(l.interestByMonth[0]).toBeCloseTo((1000000 * 0.073) / 12, 6)
  })
})

describe('engine: loan tracking', () => {
  const base = sampleProfile()
  const start = ymToIndex(base.start)

  it('a rate rise slows the payoff and a rate cut speeds it up', () => {
    const at = (rate: number) =>
      project({ ...base, loans: base.loans.map((l) => ({ ...l, rateChanges: [{ month: indexToYm(start + 6), rate }] })) }).loans[0]
    const same = project(base).loans[0]
    expect(at(0.14).interest).toBeGreaterThan(same.interest)
    expect(at(0.05).interest).toBeLessThan(same.interest)
    expect(at(0.14).rate[5]).toBeCloseTo(base.loans[0].rate, 9)
    expect(at(0.14).rate[6]).toBeCloseTo(0.14, 9)
  })

  it('an EMI revision changes the planned payment from that month', () => {
    const l0 = base.loans[0]
    const pr = project({ ...base, loans: [{ ...l0, emiChanges: [{ month: indexToYm(start + 3), emi: l0.emi + 1000 }] }] })
    expect(pr.loans[0].planned[2]).toBeCloseTo(l0.emi + l0.extraMonthly, 6)
    expect(pr.loans[0].planned[3]).toBeCloseTo(l0.emi + 1000 + l0.extraMonthly, 6)
  })

  it('a recorded payment replaces the plan for that month and the schedule adds up', () => {
    const l0 = base.loans[0]
    const month = indexToYm(start + 2)
    const pr = project({ ...base, checkins: [{ month, loans: { [l0.id]: 50000 } }] })
    const r = pr.loans[0]
    expect(r.paid[2]).toBe(50000)
    expect(r.balance[2]).toBeCloseTo(r.balance[1] + r.interestByMonth[2] - 50000, 6)
    expect(r.closesAt!).toBeLessThanOrEqual(project(base).loans[0].closesAt!)
  })

  it('a recorded goal contribution shows up in the goal balance', () => {
    const g = base.goals[0]
    const month = indexToYm(start + 1)
    const plain = project(base).goals[0]
    const pr = project({ ...base, checkins: [{ month, goals: { [g.id]: 25000 } }] }).goals[0]
    expect(pr.contributed[1]).toBe(25000)
    expect(pr.balance[1] - plain.balance[1]).toBeCloseTo(25000 - plain.planned[1], 6)
  })
})

describe('spending log', () => {
  it('totals a month by day and by category against the plan', async () => {
    const { monthSpending, shiftMonth, daysIn } = await import('../spending')
    const base = sampleProfile()
    const [a, b] = base.expenses
    const p = {
      ...base,
      spends: [
        { id: '1', date: '2027-02-03', amount: 250, category: a.id },
        { id: '2', date: '2027-02-03', amount: 100, category: b.id, note: 'tea' },
        { id: '3', date: '2027-02-28', amount: 40, category: 'deleted-category' },
        { id: '4', date: '2027-03-01', amount: 999, category: a.id },
      ],
    }
    const planned = base.expenses.reduce((s, e) => s + e.amount, 0)
    const m = monthSpending(p, '2027-02', planned * 2)
    expect(m.total).toBe(390)
    expect(m.byDay.length).toBe(28)
    expect(m.byDay[2]).toBe(350)
    expect(m.byDay[27]).toBe(40)
    expect(m.categories.find((c) => c.id === a.id)).toMatchObject({ spent: 250, budget: a.amount * 2 })
    expect(m.categories.find((c) => c.id === 'other')).toMatchObject({ spent: 40, budget: 0 })
    expect(m.items[0].id).toBe('3')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(daysIn('2028-02')).toBe(29)
  })

  it('does not change the projection', () => {
    const base = sampleProfile()
    const withLog = { ...base, spends: [{ id: '1', date: `${base.start}-05`, amount: 5000, category: 'other' }] }
    expect(project(withLog).netWorth).toEqual(project(base).netWorth)
  })
})

describe('check-in helpers', () => {
  it('reads a month total from the spending log', async () => {
    const { loggedSpend } = await import('../spending')
    const p = { ...sampleProfile(), spends: [
      { id: '1', date: '2027-02-03', amount: 250.5, category: 'other' },
      { id: '2', date: '2027-02-20', amount: 100, category: 'other' },
      { id: '3', date: '2027-03-01', amount: 999, category: 'other' },
    ] }
    expect(loggedSpend(p, '2027-02')).toEqual({ total: 350.5, count: 2 })
    expect(loggedSpend(p, '2027-01')).toEqual({ total: 0, count: 0 })
  })

  it('splits what is left like the plan, to the exact total', async () => {
    const { splitLikePlan } = await import('../spending')
    expect(splitLikePlan(1000, [1, 1, 2])).toEqual([250, 250, 500])
    const odd = splitLikePlan(1001, [1, 1, 1])
    expect(odd.reduce((a, b) => a + b, 0)).toBe(1001)
    expect(splitLikePlan(500, [0, 0, 0])).toEqual([0, 0, 500])
    expect(splitLikePlan(-200, [1, 1])).toEqual([0, 0])
  })
})

describe('spending history', () => {
  it('gives one row per month, including empty ones, with category totals', async () => {
    const { spendingHistory, firstLoggedMonth } = await import('../spending')
    const base = sampleProfile()
    const a = base.expenses[0].id
    const p = { ...base, spends: [
      { id: '1', date: '2026-12-30', amount: 100, category: a },
      { id: '2', date: '2027-02-01', amount: 40, category: a },
      { id: '3', date: '2027-02-15', amount: 60, category: 'gone' },
      { id: '4', date: '2027-04-01', amount: 999, category: a },
    ] }
    expect(firstLoggedMonth(p)).toBe('2026-12')
    expect(firstLoggedMonth(base)).toBeNull()
    const h = spendingHistory(p, '2026-12', '2027-03')
    expect(h.map((r) => r.ym)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03'])
    expect(h.map((r) => r.total)).toEqual([100, 0, 100, 0])
    expect(h[2]).toMatchObject({ count: 2, byCategory: { [a]: 40, other: 60 } })
  })
})

describe('engine: tenure', () => {
  it('the EMI worked out for a tenure closes the loan in exactly that many months', async () => {
    const { emiForTenure } = await import('./engine')
    const emi = emiForTenure(1000000, 0.09, 120)
    const loan = { id: 'l', name: 'Loan', balance: 1000000, rate: 0.09, emi, extraMonthly: 0, lumpSum: 0, lumpMonth: 1, lumpSource: 'other' as const, investFreed: false }
    const l = project({ ...sampleProfile(), loans: [loan], goals: [] }).loans[0]
    expect(l.closesAt).toBe(119)
    expect(l.closesAtEmiOnly).toBe(119)
  })
})
