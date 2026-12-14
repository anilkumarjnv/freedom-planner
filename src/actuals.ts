import type { Checkin, Profile, YM } from './engine/types'

/** Change one month's recorded actuals. Returning an empty record removes it, so the plan applies again. */
export function editCheckin(p: Profile, month: YM, fn: (c: Checkin) => Checkin): Profile {
  const cur = p.checkins.find((c) => c.month === month) ?? { month }
  const next = fn({ ...cur })
  const clean = (o?: Record<string, number>) => (o && Object.keys(o).length > 0 ? o : undefined)
  next.goals = clean(next.goals)
  next.loans = clean(next.loans)
  const empty = next.emergency == null && next.longTerm == null && next.goals == null && next.loans == null && next.spent == null && next.income == null
  const rest = p.checkins.filter((c) => c.month !== month)
  return { ...p, checkins: empty ? rest : [...rest, next] }
}

export function setMapValue(map: Record<string, number> | undefined, key: string, value: number | undefined) {
  const out = { ...(map ?? {}) }
  if (value == null) delete out[key]
  else out[key] = value
  return out
}
