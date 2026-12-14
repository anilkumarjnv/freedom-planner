import type { Change, Checkin, Goal, GoalResult, LoanResult, Profile, Projection, YM } from './types'

export const HORIZON = 480

export function ymToIndex(ym: YM): number {
  const [y, m] = ym.split('-').map(Number)
  return y * 12 + (m - 1)
}

export function indexToYm(i: number): YM {
  const y = Math.floor(i / 12)
  const m = (i % 12) + 1
  return `${y}-${String(m).padStart(2, '0')}`
}

export function addMonths(ym: YM, n: number): YM {
  return indexToYm(ymToIndex(ym) + n)
}

/** Months from a to b (b - a). */
export function monthsBetween(a: YM, b: YM): number {
  return ymToIndex(b) - ymToIndex(a)
}

export function pmt(ratePerMonth: number, n: number, pv: number): number {
  if (n <= 0) return 0
  if (ratePerMonth === 0) return pv / n
  return (pv * ratePerMonth) / (1 - Math.pow(1 + ratePerMonth, -n))
}

/** Whole days since 1970 for a calendar date (month is 1-12). */
function dayNumber(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / 86400000)
}

/** Day number of a loan's due date in the month with absolute index `abs`. */
function dueDate(abs: number, dueDay: number): number {
  const year = Math.floor(abs / 12)
  const month = (abs % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return dayNumber(year, month, Math.min(Math.max(1, Math.round(dueDay)), last))
}

interface RateStep { from: number; rate: number }

/**
 * Yearly-rate x days / 365 for the period from one due date to the next, splitting the
 * period wherever the rate changed. Multiply by the balance to get the interest.
 */
function dailyFactor(prev: number, due: number, baseRate: number, steps: RateStep[]): number {
  let sum = 0
  let at = prev
  let rate = baseRate
  for (const s of steps) {
    if (s.from <= prev) {
      rate = s.rate
      continue
    }
    if (s.from >= due) break
    sum += rate * (s.from - at)
    at = s.from
    rate = s.rate
  }
  return (sum + rate * (due - at)) / 365
}

/** The EMI (rounded up) that clears `balance` in `months` payments at a yearly `rate`. */
export function emiForTenure(balance: number, rate: number, months: number): number {
  return Math.ceil(pmt(rate / 12, months, balance))
}

interface PayState {
  inHand: number
  inHandSince: number
  retirementShare: number
  living: number | null
  livingSince: number
}

/** Resolve the Changes log into the state in effect for every month. */
function payStates(p: Profile, startIdx: number, months: number): PayState[] {
  const sorted: Change[] = [...p.changes].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month))
  let s: PayState = {
    inHand: p.inHand,
    inHandSince: startIdx,
    retirementShare: p.inHand > 0 ? p.retirementContribution / p.inHand : 0,
    living: null,
    livingSince: startIdx,
  }
  const out: PayState[] = []
  let k = 0
  for (let m = 0; m < months; m++) {
    const abs = startIdx + m
    while (k < sorted.length && ymToIndex(sorted[k].month) <= abs) {
      const c = sorted[k++]
      const at = Math.max(ymToIndex(c.month), startIdx)
      s = { ...s }
      if (c.inHand != null && c.inHand > 0) {
        s.inHand = c.inHand
        s.inHandSince = at
      }
      if (c.retirementContribution != null) {
        const salaryThen = s.inHand * Math.pow(1 + p.raise, Math.floor(Math.max(0, at - s.inHandSince) / 12))
        if (salaryThen > 0) s.retirementShare = c.retirementContribution / salaryThen
      }
      if (c.livingCosts != null && c.livingCosts > 0) {
        s.living = c.livingCosts
        s.livingSince = at
      }
    }
    out.push(s)
  }
  return out
}

export function project(p: Profile, months = HORIZON): Projection {
  const startIdx = ymToIndex(p.start)
  const ym = Array.from({ length: months }, (_, m) => indexToYm(startIdx + m))
  const states = payStates(p, startIdx, months)
  const checkins = new Map<number, Checkin>()
  for (const c of p.checkins) checkins.set(ymToIndex(c.month) - startIdx, c)

  const baseLiving = p.expenses.reduce((a, e) => a + e.amount, 0)
  const baseEssential = p.expenses.filter((e) => e.essential).reduce((a, e) => a + e.amount, 0)
  const essentialShare = baseLiving > 0 ? baseEssential / baseLiving : 1

  const zeros = () => new Array<number>(months).fill(0)
  const income = zeros(), living = zeros(), loanPayments = zeros(), propertyTopUp = zeros(), savings = zeros()
  const emergencyPlanned = zeros(), longTermPlanned = zeros(), emergencyIn = zeros(), longTermIn = zeros()
  const emergency = zeros(), emergencyTarget = zeros(), longTerm = zeros(), retirementAccount = zeros(), netWorth = zeros()

  // ---- loans
  const loanBal = p.loans.map((l) => l.balance)
  const loanBalEmi = p.loans.map((l) => l.balance)
  const loanRes: LoanResult[] = p.loans.map((l) => ({
    id: l.id, name: l.name, closesAt: null, closesAtEmiOnly: null, interest: 0, interestEmiOnly: 0, balance: zeros(), planned: zeros(),
    paid: zeros(), interestByMonth: zeros(), rate: zeros(), balanceEmiOnly: zeros(),
  }))

  const rateSteps = p.loans.map((l) => [...(l.rateChanges ?? [])].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month)))
  const dailySteps: RateStep[][] = p.loans.map((l) =>
    (l.rateChanges ?? [])
      .map((c) => {
        const [y, mo] = c.month.split('-').map(Number)
        const last = new Date(Date.UTC(y, mo, 0)).getUTCDate()
        return { from: dayNumber(y, mo, Math.min(Math.max(1, Math.round(c.day ?? 1)), last)), rate: c.rate }
      })
      .sort((a, b) => a.from - b.from),
  )
  const emiSteps = p.loans.map((l) => [...(l.emiChanges ?? [])].sort((a, b) => ymToIndex(a.month) - ymToIndex(b.month)))

  // ---- goals
  const goalBal = p.goals.map((g) => g.saved)
  const goalRes: GoalResult[] = p.goals.map((g) => {
    const deadlineAt = Math.max(0, ymToIndex(g.deadline) - startIdx - 1)
    return {
      id: g.id, name: g.name, kind: g.kind, reachedAt: null, deadlineAt, monthsLate: null,
      targetAtDeadline: goalTarget(g, deadlineAt), targetWhenReached: null, balance: zeros(), planned: zeros(), contributed: zeros(),
    }
  })
  /** For property goals: months since purchase (0 = not yet). */
  const sincePurchase = p.goals.map(() => 0)
  const boughtAt = p.goals.map(() => -1)

  let ef = p.emergency.saved
  let lt = p.longTerm.saved
  let ra = p.retirementBalance
  let efMinAt: number | null = null
  let efFullAt: number | null = null
  const raMonthly = p.retirementReturn / 12

  for (let m = 0; m < months; m++) {
    const abs = startIdx + m
    const year = Math.floor(m / 12)
    const st = states[m]
    const ci = checkins.get(m)

    // income and living costs
    const salary = st.inHand * Math.pow(1 + p.raise, Math.floor((abs - st.inHandSince) / 12))
    income[m] = salary + p.otherIncome * Math.pow(1 + p.raise, year)
    living[m] = st.living != null
      ? st.living * Math.pow(1 + p.inflation, Math.floor((abs - st.livingSince) / 12))
      : baseLiving * Math.pow(1 + p.inflation, year)
    const essentialLiving = st.living != null ? living[m] * essentialShare : baseEssential * Math.pow(1 + p.inflation, year)

    // loans: what leaves the salary this month
    let fromSalary = 0
    let freedToLongTerm = 0
    let openEmi = 0
    const month1to12 = (abs % 12) + 1
    const calYear = Math.floor(abs / 12)
    p.loans.forEach((l, i) => {
      const extraOn = l.extraFrom ? abs >= ymToIndex(l.extraFrom) : true
      const daily = l.interestMethod === 'daily'
      let rate = l.rate
      // interest on a balance of 1 for this month
      let factor: number
      if (daily) {
        const due = dueDate(abs, l.dueDay ?? 1)
        for (const s of dailySteps[i]) if (s.from <= due) rate = s.rate
        factor = dailyFactor(dueDate(abs - 1, l.dueDay ?? 1), due, l.rate, dailySteps[i])
      } else {
        for (const s of rateSteps[i]) if (ymToIndex(s.month) <= abs) rate = s.rate
        factor = rate / 12
      }
      const charge = (balance: number) => (daily ? Math.round(balance * factor) : balance * factor)
      let emi = l.emi
      for (const s of emiSteps[i]) if (ymToIndex(s.month) <= abs) emi = s.emi
      const planned = emi + (extraOn ? l.extraMonthly : 0)
      loanRes[i].rate[m] = rate
      // EMI-only baseline
      if (loanBalEmi[i] > 0.5) {
        const intE = charge(loanBalEmi[i])
        const payE = Math.min(emi, loanBalEmi[i] + intE)
        loanRes[i].interestEmiOnly += intE
        loanBalEmi[i] = Math.max(0, loanBalEmi[i] + intE - payE)
        if (loanBalEmi[i] <= 0.5) loanRes[i].closesAtEmiOnly = m
      }
      loanRes[i].balanceEmiOnly[m] = loanBalEmi[i]
      if (loanBal[i] > 0.5) {
        const interest = charge(loanBal[i])
        const lumpDue = l.lumpSum > 0 && month1to12 === l.lumpMonth && calYear >= (l.lumpFromYear ?? 0)
        const actual = ci?.loans?.[l.id]
        const due = Math.min(planned + (lumpDue ? l.lumpSum : 0), loanBal[i] + interest)
        loanRes[i].planned[m] = due
        const pay = actual != null ? Math.min(actual, loanBal[i] + interest) : due
        loanRes[i].paid[m] = pay
        loanRes[i].interestByMonth[m] = interest
        loanRes[i].interest += interest
        loanBal[i] = Math.max(0, loanBal[i] + interest - pay)
        fromSalary += planned
        openEmi += emi
        if (l.lumpSum > 0 && l.lumpSource === 'savings') fromSalary += l.lumpSum / 12
        if (loanBal[i] <= 0.5) loanRes[i].closesAt = m
      } else if (l.investFreed) {
        // keep paying yourself: the old loan payment goes to the long-term fund
        fromSalary += planned
        freedToLongTerm += planned
      }
      loanRes[i].balance[m] = loanBal[i]
    })
    loanPayments[m] = fromSalary - freedToLongTerm

    // property goals already bought: top-up = new EMI - rent
    let topUp = 0
    p.goals.forEach((g, i) => {
      if (g.kind !== 'property') return
      if (sincePurchase[i] > 0) sincePurchase[i] += 1
      else if (m > 0 && boughtAt[i] === m - 1) sincePurchase[i] = 1
      const k = sincePurchase[i]
      if (k > 0 && k <= g.loanYears * 12) {
        const priceAtPurchase = g.price * Math.pow(1 + g.growth, (m + 1 - k) / 12)
        const emi = pmt(g.loanRate / 12, g.loanYears * 12, priceAtPurchase * (1 - g.downPaymentPct))
        const rent = (g.price * Math.pow(1 + g.growth, (m + 1) / 12) * g.rentYield) / 12
        topUp += Math.max(0, emi - rent)
      }
    })
    propertyTopUp[m] = topUp

    const planned = Math.max(0, income[m] - living[m] - fromSalary - topUp) * p.saveShare
    savings[m] = planned

    // emergency fund first
    const efTarget = p.emergency.fullMonths * (openEmi + essentialLiving)
    emergencyTarget[m] = efTarget
    const efPlan = ef >= efTarget ? 0 : Math.min(planned * p.emergency.share, efTarget - ef)
    emergencyPlanned[m] = efPlan
    const efUsed = ci?.emergency ?? efPlan
    const rest = planned - efPlan

    // split the rest among unfinished goals and the long-term fund
    const active = p.goals.map((g, i) => {
      if (g.kind === 'property') return sincePurchase[i] === 0
      return goalRes[i].reachedAt == null
    })
    const totalW = p.goals.reduce((a, g, i) => a + (active[i] ? g.weight : 0), 0) + p.longTerm.weight
    p.goals.forEach((g, i) => {
      const plan = active[i] && totalW > 0 ? (rest * g.weight) / totalW : 0
      goalRes[i].planned[m] = plan
      const used = ci?.goals?.[g.id] ?? plan
      goalRes[i].contributed[m] = used
      if (g.kind === 'property' && sincePurchase[i] > 0) goalBal[i] = 0
      else goalBal[i] = goalBal[i] * (1 + g.returnRate / 12) + used
      goalRes[i].balance[m] = goalBal[i]
      const target = goalTarget(g, m)
      if (goalRes[i].reachedAt == null && goalBal[i] >= target - 0.005) {
        goalRes[i].reachedAt = m
        goalRes[i].targetWhenReached = target
        if (g.kind === 'property') boughtAt[i] = m
      }
    })
    const ltPlan = (totalW > 0 ? (rest * p.longTerm.weight) / totalW : 0) + freedToLongTerm
    longTermPlanned[m] = ltPlan
    const ltUsed = ci?.longTerm ?? ltPlan

    emergencyIn[m] = efUsed
    longTermIn[m] = ltUsed
    ef = ef * (1 + p.emergency.returnRate / 12) + efUsed
    lt = lt * (1 + p.longTerm.returnRate / 12) + ltUsed
    ra = ra * (1 + raMonthly) + st.retirementShare * salary
    emergency[m] = ef
    longTerm[m] = lt
    retirementAccount[m] = ra
    const minTarget = p.emergency.fullMonths > 0 ? (efTarget * p.emergency.minMonths) / p.emergency.fullMonths : 0
    if (efMinAt == null && ef >= minTarget - 0.005) efMinAt = m
    if (efFullAt == null && ef >= efTarget - 0.005) efFullAt = m

    netWorth[m] = ef + lt + ra + goalBal.reduce((a, b) => a + b, 0) - loanBal.reduce((a, b) => a + b, 0)
  }

  goalRes.forEach((r) => {
    r.monthsLate = r.reachedAt == null ? null : r.reachedAt - r.deadlineAt
  })

  // financial independence
  const bornIdx = ymToIndex(p.born)
  const ageAtStart = Math.floor((startIdx - bornIdx) / 12)
  const yearsToTarget = Math.max(0, p.longTerm.targetAge - ageAtStart)
  const targetIndex = Math.min(months - 1, Math.max(0, yearsToTarget * 12 - 1))
  const todayTarget = p.longTerm.monthlySpend * 12 * p.longTerm.multiple
  const corpus = (m: number) => longTerm[m] + (p.countRetirementAccount ? retirementAccount[m] : 0)
  let firstAge: number | null = null
  for (let y = 1; y * 12 <= months; y++) {
    if (corpus(y * 12 - 1) >= todayTarget * Math.pow(1 + p.inflation, y)) {
      firstAge = ageAtStart + y
      break
    }
  }
  const targetAtAge = todayTarget * Math.pow(1 + p.inflation, yearsToTarget)
  const corpusAtAge = corpus(targetIndex)

  return {
    months, ym, income, living, loanPayments, propertyTopUp, savings, emergency, emergencyTarget, emergencyPlanned, longTermPlanned, emergencyIn, longTermIn,
    emergencyMinAt: efMinAt, emergencyFullAt: efFullAt, longTerm, retirementAccount,
    goals: goalRes, loans: loanRes,
    fi: { targetAtAge, corpusAtAge, funded: targetAtAge > 0 ? corpusAtAge / targetAtAge : 1, firstAge, targetIndex },
    netWorth,
  }
}

/** Cash needed for a goal if bought in month m (0-based). */
export function goalTarget(g: Goal, m: number): number {
  if (g.kind === 'purchase') return g.amount * Math.pow(1 + g.growth, (m + 1) / 12)
  return g.price * Math.pow(1 + g.growth, (m + 1) / 12) * (g.downPaymentPct + g.costsPct)
}

/** In-hand pay needed from `month` so that `ok(projection)` holds. Returns null if even a very high pay fails. */
export function requiredInHand(p: Profile, month: YM, ok: (pr: Projection) => boolean): number | null {
  const withPay = (inHand: number): Profile => ({
    ...p,
    changes: [...p.changes.filter((c) => !(c.month === month && c.id === '__whatif')), { id: '__whatif', month, note: 'what-if', inHand }],
  })
  let lo = 0
  let hi = Math.max(p.inHand, 1) * 200
  if (!ok(project(withPay(hi)))) return null
  if (ok(project(p))) return null
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (ok(project(withPay(mid)))) hi = mid
    else lo = mid
  }
  return hi
}
