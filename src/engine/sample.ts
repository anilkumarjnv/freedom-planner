import type { Profile } from './types'
import { indexToYm } from './engine'

export function thisMonth(): string {
  const d = new Date()
  return indexToYm(d.getFullYear() * 12 + d.getMonth())
}

let seq = 0
export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}_${(seq++).toString(36)}`

/** An empty plan with sensible default assumptions. */
export function blankProfile(start = thisMonth()): Profile {
  const y = Number(start.slice(0, 4))
  return {
    version: 1, name: 'My plan', currency: 'INR', locale: 'en-IN',
    start, born: `${y - 28}-01`,
    inHand: 0, otherIncome: 0, raise: 0.08,
    retirementContribution: 0, retirementBalance: 0, retirementReturn: 0.08, countRetirementAccount: true,
    expenses: [], inflation: 0.06, saveShare: 1,
    loans: [],
    emergency: { saved: 0, minMonths: 3, fullMonths: 6, returnRate: 0.065, share: 1 },
    goals: [],
    longTerm: { monthlySpend: 50000, multiple: 30, targetAge: 55, saved: 0, returnRate: 0.11, weight: 0.4 },
    changes: [], checkins: [], netWorth: [],
  }
}

/** A made-up example so a new visitor can see the app working. Not anyone's real data. */
export function sampleProfile(): Profile {
  return {
    ...blankProfile('2026-11'),
    name: 'Example plan', born: '1997-05',
    inHand: 85000, retirementContribution: 7200, retirementBalance: 120000,
    expenses: [
      { id: 'e1', name: 'Rent', amount: 18000, essential: true },
      { id: 'e2', name: 'Food and groceries', amount: 9000, essential: true },
      { id: 'e3', name: 'Support to parents', amount: 8000, essential: true },
      { id: 'e4', name: 'Insurance', amount: 2500, essential: true },
      { id: 'e5', name: 'Transport, phone, fun', amount: 9000, essential: false },
    ],
    loans: [
      { id: 'l1', name: 'Education loan', balance: 600000, rate: 0.095, emi: 12500, extraMonthly: 2500, lumpSum: 0, lumpMonth: 4, lumpSource: 'other', investFreed: true },
    ],
    emergency: { saved: 40000, minMonths: 3, fullMonths: 6, returnRate: 0.065, share: 0.7 },
    goals: [
      { kind: 'purchase', id: 'g1', name: 'Wedding fund', amount: 800000, growth: 0.06, deadline: '2029-12', saved: 50000, returnRate: 0.07, weight: 0.35 },
      { kind: 'property', id: 'g2', name: 'Own flat', price: 6000000, growth: 0.05, downPaymentPct: 0.2, costsPct: 0.07, loanRate: 0.085, loanYears: 20, rentYield: 0, deadline: '2033-06', saved: 0, returnRate: 0.08, weight: 0.3 },
    ],
    longTerm: { monthlySpend: 60000, multiple: 30, targetAge: 55, saved: 150000, returnRate: 0.11, weight: 0.35 },
  }
}
