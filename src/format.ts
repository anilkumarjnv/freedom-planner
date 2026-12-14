import type { YM } from './engine/types'

export interface Fmt {
  currency: string
  locale: string
}

export function money(n: number, f: Fmt): string {
  if (!Number.isFinite(n)) return '-'
  return new Intl.NumberFormat(f.locale, { style: 'currency', currency: f.currency, maximumFractionDigits: 0 }).format(Math.round(n))
}

/** Short form for big numbers. Indian rupees use lakh and crore. */
export function short(n: number, f: Fmt): string {
  if (!Number.isFinite(n)) return '-'
  const a = Math.abs(n)
  if (f.currency === 'INR') {
    const sign = n < 0 ? '-' : ''
    if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`
    if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)} L`
    return money(n, f)
  }
  if (a >= 1e5) return new Intl.NumberFormat(f.locale, { style: 'currency', currency: f.currency, notation: 'compact', maximumFractionDigits: 2 }).format(n)
  return money(n, f)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function monthLabel(ym: YM): string {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`

export function duration(months: number): string {
  const m = Math.abs(months)
  if (m < 12) return `${m} month${m === 1 ? '' : 's'}`
  const y = Math.floor(m / 12)
  const r = m % 12
  return r === 0 ? `${y} yr` : `${y} yr ${r} mo`
}
