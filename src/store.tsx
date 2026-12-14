import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { project } from './engine/engine'
import type { Profile, Projection } from './engine/types'

const KEY = 'freedom-planner:v1'

function load(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Profile
    return p && p.version === 1 ? p : null
  } catch {
    return null
  }
}

/** Accept a parsed JSON file and make sure it has the fields the app relies on. */
export function validateProfile(x: unknown): Profile {
  const p = x as Partial<Profile>
  const need: (keyof Profile)[] = ['start', 'born', 'inHand', 'expenses', 'loans', 'emergency', 'goals', 'longTerm']
  if (!p || typeof p !== 'object' || p.version !== 1) throw new Error('This file is not a Freedom Planner plan.')
  for (const k of need) if (p[k] == null) throw new Error(`The plan file is missing "${k}".`)
  return {
    ...(p as Profile),
    changes: p.changes ?? [],
    checkins: p.checkins ?? [],
    netWorth: p.netWorth ?? [],
  }
}

interface Store {
  profile: Profile | null
  setProfile: (p: Profile | null) => void
  update: (fn: (p: Profile) => Profile) => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [profile, setState] = useState<Profile | null>(load)
  useEffect(() => {
    try {
      if (profile) localStorage.setItem(KEY, JSON.stringify(profile))
      else localStorage.removeItem(KEY)
    } catch {
      /* storage unavailable: the plan still works for this session */
    }
  }, [profile])
  const setProfile = useCallback((p: Profile | null) => setState(p), [])
  const update = useCallback((fn: (p: Profile) => Profile) => setState((p) => (p ? fn(p) : p)), [])
  const value = useMemo(() => ({ profile, setProfile, update }), [profile, setProfile, update])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}

/** For screens that only render once a plan exists. */
export function usePlan(): { profile: Profile; projection: Projection; update: Store['update'] } {
  const { profile, update } = useStore()
  if (!profile) throw new Error('No plan loaded')
  const projection = useMemo(() => project(profile), [profile])
  return { profile, projection, update }
}
