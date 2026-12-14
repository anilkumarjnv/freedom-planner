import type { Profile, Spend, YM } from './engine/types'

export const OTHER = 'other'

/** Today's date in local time, "YYYY-MM-DD". */
export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function daysIn(ym: YM): number {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function shiftMonth(ym: YM, by: number): YM {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Total and number of entries logged for a month. */
export function loggedSpend(p: Profile, ym: YM): { total: number; count: number } {
  let total = 0
  let count = 0
  for (const s of p.spends ?? []) {
    if (s.date.slice(0, 7) === ym) {
      total += s.amount
      count++
    }
  }
  return { total, count }
}

/**
 * Share `available` between savings pots in proportion to `planned`, in whole units.
 * Rounding leftovers go to the last pot. With nothing planned, everything goes to the last pot.
 */
export function splitLikePlan(available: number, planned: number[]): number[] {
  const amount = Math.max(0, Math.round(available))
  const sum = planned.reduce((a, b) => a + Math.max(0, b), 0)
  const out = planned.map((v) => (sum > 0 ? Math.floor((amount * Math.max(0, v)) / sum) : 0))
  if (out.length > 0) out[out.length - 1] += amount - out.reduce((a, b) => a + b, 0)
  return out
}

export interface CategoryRow { id: string; name: string; spent: number; budget: number }

export interface MonthSpending {
  items: Spend[]
  total: number
  /** Spent on each day of the month, index 0 = the 1st. */
  byDay: number[]
  categories: CategoryRow[]
}

/**
 * One month of the spending log. `budget` is the plan's living costs for that month;
 * it is shared between categories in proportion to the plan's expense lines.
 */
export function monthSpending(p: Profile, ym: YM, budget: number): MonthSpending {
  const items = (p.spends ?? []).filter((s) => s.date.slice(0, 7) === ym).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const byDay = Array.from({ length: daysIn(ym) }, () => 0)
  const planned = p.expenses.reduce((a, e) => a + e.amount, 0)
  const scale = planned > 0 ? budget / planned : 0
  const rows = new Map<string, CategoryRow>(p.expenses.map((e) => [e.id, { id: e.id, name: e.name, spent: 0, budget: e.amount * scale }]))
  const other: CategoryRow = { id: OTHER, name: 'Other', spent: 0, budget: 0 }
  let total = 0
  for (const s of items) {
    total += s.amount
    const day = Number(s.date.slice(8, 10))
    if (day >= 1 && day <= byDay.length) byDay[day - 1] += s.amount
    ;(rows.get(s.category) ?? other).spent += s.amount
  }
  const categories = [...rows.values()]
  if (other.spent > 0 || categories.length === 0) categories.push(other)
  return { items, total, byDay, categories }
}

export interface HistoryMonth {
  ym: YM
  total: number
  count: number
  /** Spent per category id; entries in a removed category are under "other". */
  byCategory: Record<string, number>
}

/** The first month with a logged expense, or null when the log is empty. */
export function firstLoggedMonth(p: Profile): YM | null {
  let first: YM | null = null
  for (const s of p.spends ?? []) {
    const ym = s.date.slice(0, 7)
    if (first == null || ym < first) first = ym
  }
  return first
}

/** One row per month from `from` to `to` inclusive, oldest first, including months with nothing logged. */
export function spendingHistory(p: Profile, from: YM, to: YM): HistoryMonth[] {
  const rows = new Map<YM, HistoryMonth>()
  for (let ym = from; ym <= to && rows.size < 600; ym = shiftMonth(ym, 1)) rows.set(ym, { ym, total: 0, count: 0, byCategory: {} })
  const known = new Set(p.expenses.map((e) => e.id))
  for (const s of p.spends ?? []) {
    const row = rows.get(s.date.slice(0, 7))
    if (!row) continue
    const cat = known.has(s.category) ? s.category : OTHER
    row.total += s.amount
    row.count++
    row.byCategory[cat] = (row.byCategory[cat] ?? 0) + s.amount
  }
  return [...rows.values()]
}
