/** All money is per month unless a field says otherwise. Rates are fractions per year (0.08 = 8%). */

/** "YYYY-MM" */
export type YM = string

export interface Expense {
  id: string
  name: string
  amount: number
  /** Essentials count toward the emergency fund target. */
  essential: boolean
}

export interface Loan {
  id: string
  name: string
  /** Outstanding balance at plan start. */
  balance: number
  rate: number
  emi: number
  /** Voluntary extra paid every month, from `extraFrom` (default: plan start). */
  extraMonthly: number
  extraFrom?: YM
  /** Optional yearly lump-sum prepayment. */
  lumpSum: number
  /** 1-12 */
  lumpMonth: number
  lumpFromYear?: number
  /** Where the lump sum comes from. "savings" takes one-twelfth out of monthly savings. */
  lumpSource: 'other' | 'savings'
  /** After the loan closes, send the freed payment to the long-term fund. */
  investFreed: boolean
  /**
   * How the lender charges interest. "monthly": balance x rate / 12. "daily": balance x rate x days / 365,
   * counted between one due date and the next and rounded to a whole unit, as most home loans do.
   */
  interestMethod?: 'monthly' | 'daily'
  /** Day of the month the EMI is due (1-28). Only matters for daily interest. Default 1. */
  dueDay?: number
  /**
   * Floating-rate changes: the new yearly rate from that month (and day, for daily interest; default the 1st).
   * With daily interest a change may fall inside the first period, before the plan's first due date.
   */
  rateChanges?: { month: YM; day?: number; rate: number }[]
  /** EMI revisions by the lender: the new EMI from that month. */
  emiChanges?: { month: YM; emi: number }[]
  /** Month of the last EMI under the lender's tenure. Optional; used to compare the plan with the tenure and to work out an EMI. */
  tenureEnd?: YM
  /** Amount originally borrowed, for "share repaid". Optional. */
  originalAmount?: number
}

export interface PurchaseGoal {
  kind: 'purchase'
  id: string
  name: string
  /** Amount needed, in today's money. */
  amount: number
  /** Yearly price growth applied to the amount until bought (0 = fixed). */
  growth: number
  deadline: YM
  saved: number
  returnRate: number
  /** Share of post-emergency savings, relative to the other goals. */
  weight: number
}

export interface PropertyGoal {
  kind: 'property'
  id: string
  name: string
  /** Price today. */
  price: number
  growth: number
  downPaymentPct: number
  costsPct: number
  loanRate: number
  loanYears: number
  /** Gross yearly rent as a share of the price (0 for a home you live in). */
  rentYield: number
  deadline: YM
  saved: number
  returnRate: number
  weight: number
}

export type Goal = PurchaseGoal | PropertyGoal

export interface Change {
  id: string
  month: YM
  note: string
  inHand?: number
  retirementContribution?: number
  livingCosts?: number
}

export interface Checkin {
  month: YM
  /** Actual amounts put in this month. Missing = the plan is assumed. */
  emergency?: number
  goals?: Record<string, number>
  longTerm?: number
  loans?: Record<string, number>
  /** Spending that month (excl. loans). Taken from the daily spending log when that month has entries. */
  spent?: number
  /** Income actually received that month. For the month's summary only; it does not change the projection. */
  income?: number
}

/** One entry in the daily spending log. */
export interface Spend {
  id: string
  /** "YYYY-MM-DD" */
  date: string
  amount: number
  /** An expense id from the plan, or "other". */
  category: string
  note?: string
}

export interface NetWorthEntry {
  month: YM
  assets: Record<string, number>
  otherDebts: number
}

export interface Profile {
  version: 1
  name: string
  currency: string
  locale: string
  start: YM
  /** Year of birth month, "YYYY-MM". */
  born: YM
  inHand: number
  otherIncome: number
  raise: number
  /** Monthly retirement-account contribution (EPF/401k), both sides. */
  retirementContribution: number
  retirementBalance: number
  retirementReturn: number
  countRetirementAccount: boolean
  expenses: Expense[]
  inflation: number
  /** Share of the monthly surplus actually saved. */
  saveShare: number
  loans: Loan[]
  emergency: {
    saved: number
    minMonths: number
    fullMonths: number
    returnRate: number
    /** Share of savings sent here until full. */
    share: number
  }
  goals: Goal[]
  longTerm: {
    /** Monthly spending wanted when financially independent, today's money. */
    monthlySpend: number
    multiple: number
    targetAge: number
    saved: number
    returnRate: number
    weight: number
  }
  changes: Change[]
  checkins: Checkin[]
  netWorth: NetWorthEntry[]
  /** false = spending tracker only; goals, loans and the timeline are hidden. Missing means on. */
  planning?: boolean
  /** True once the goals-and-loans setup has been completed, so planning can be switched back on without repeating it. */
  planSetup?: boolean
  /** Daily spending log. Does not change the projection; it is compared against the plan's living costs. */
  spends?: Spend[]
}

export interface GoalResult {
  id: string
  name: string
  kind: Goal['kind']
  /** Month index (0-based) when reached, or null if not within the horizon. */
  reachedAt: number | null
  deadlineAt: number
  /** Positive = late. */
  monthsLate: number | null
  targetAtDeadline: number
  targetWhenReached: number | null
  balance: number[]
  /** Planned contribution each month. */
  planned: number[]
  /** What actually went in: the check-in amount where recorded, else the plan. */
  contributed: number[]
}

export interface LoanResult {
  id: string
  name: string
  closesAt: number | null
  closesAtEmiOnly: number | null
  interest: number
  interestEmiOnly: number
  balance: number[]
  /** Planned payment each month (EMI + extra + lump sum). */
  planned: number[]
  /** Payment used each month: the recorded amount where there is one, else the plan. */
  paid: number[]
  /** Interest charged each month. */
  interestByMonth: number[]
  /** Yearly rate in force each month. */
  rate: number[]
  /** Balance if only the EMI were ever paid. */
  balanceEmiOnly: number[]
}

export interface Projection {
  months: number
  /** First-of-month labels, "YYYY-MM". */
  ym: YM[]
  income: number[]
  living: number[]
  loanPayments: number[]
  propertyTopUp: number[]
  savings: number[]
  emergency: number[]
  emergencyTarget: number[]
  /** Planned contributions each month. */
  emergencyPlanned: number[]
  longTermPlanned: number[]
  /** What actually went in (check-in amount where recorded, else the plan). */
  emergencyIn: number[]
  longTermIn: number[]
  emergencyMinAt: number | null
  emergencyFullAt: number | null
  longTerm: number[]
  retirementAccount: number[]
  goals: GoalResult[]
  loans: LoanResult[]
  fi: {
    targetAtAge: number
    corpusAtAge: number
    funded: number
    /** First age at which corpus covers the inflated target; null if never in horizon. */
    firstAge: number | null
    targetIndex: number
  }
  /** Projected net worth (financial assets minus loans), month by month. */
  netWorth: number[]
}
