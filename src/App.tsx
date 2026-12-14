import { useEffect, useState } from 'react'
import { ICON } from './icons'
import { StoreProvider, useStore } from './store'
import { Icon } from './ui'
import { Categories } from './pages/Categories'
import { Changes } from './pages/Changes'
import { Checkin } from './pages/Checkin'
import { Goals } from './pages/Goals'
import { Home } from './pages/Home'
import { Loans } from './pages/Loans'
import { NetWorth } from './pages/NetWorth'
import { Onboarding } from './pages/Onboarding'
import { Plan } from './pages/Plan'
import { Settings } from './pages/Settings'
import { Spending } from './pages/Spending'
import { WhatIf } from './pages/WhatIf'

export type Page = 'home' | 'spend' | 'budget' | 'loans' | 'goals' | 'plan' | 'changes' | 'whatif' | 'checkin' | 'networth' | 'settings' | 'more'

interface NavItem { id: Page; label: string; icon: string; primary?: boolean }

/** Everything: spending plus goal and loan planning. */
const NAV_PLANNING: NavItem[] = [
  { id: 'spend', label: 'Spend', icon: ICON.wallet, primary: true },
  { id: 'home', label: 'Timeline', icon: ICON.home, primary: true },
  { id: 'loans', label: 'Loans', icon: ICON.bank, primary: true },
  { id: 'goals', label: 'Goals', icon: ICON.target, primary: true },
  { id: 'checkin', label: 'Check in', icon: ICON.check },
  { id: 'changes', label: 'Changes', icon: ICON.trend },
  { id: 'whatif', label: 'What if', icon: ICON.question },
  { id: 'plan', label: 'Plan', icon: ICON.doc },
  { id: 'networth', label: 'Net worth', icon: ICON.bars },
  { id: 'settings', label: 'Settings', icon: ICON.gear },
]
/** Spending tracker only. */
const NAV_TRACKER: NavItem[] = [
  { id: 'spend', label: 'Spend', icon: ICON.wallet, primary: true },
  { id: 'budget', label: 'Categories', icon: ICON.tag, primary: true },
  { id: 'settings', label: 'Settings', icon: ICON.gear, primary: true },
]

const TITLES: Record<Page, string> = {
  home: 'Timeline', spend: 'Spending', budget: 'Categories', loans: 'Loan tracker', goals: 'Goal tracker', more: 'More', plan: 'Your plan',
  changes: 'Changes', whatif: 'What if', checkin: 'Monthly check-in', networth: 'Net worth', settings: 'Settings',
}

function Shell() {
  const { profile } = useStore()
  const [page, setPage] = useState<Page>(() => location.hash.slice(1) as Page)
  const [adding, setAdding] = useState(false)
  const tracker = profile?.planning === false
  const nav = tracker ? NAV_TRACKER : NAV_PLANNING
  const hasMore = nav.some((n) => !n.primary)
  const current: Page = nav.some((n) => n.id === page) || (page === 'more' && hasMore) ? page : 'spend'
  useEffect(() => {
    if (profile) history.replaceState(null, '', `#${current}`)
    window.scrollTo(0, 0)
  }, [current, profile])
  useEffect(() => {
    if (!profile) setPage('spend')
  }, [profile])

  if (!profile) return <Onboarding />
  if (adding) return <Onboarding from={profile} onDone={() => { setAdding(false); setPage('home') }} />
  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="brand"><span className="logo small" aria-hidden="true" />Freedom Planner</div>
        {nav.map((n) => (
          <button key={n.id} className={`${current === n.id ? 'on' : ''} ${n.primary ? '' : 'secondary'}`} aria-current={current === n.id ? 'page' : undefined} onClick={() => setPage(n.id)}>
            <Icon d={n.icon} />
            <span>{n.label}</span>
          </button>
        ))}
        {hasMore && (
          <button className={`moreitem ${current === 'more' || nav.some((n) => !n.primary && n.id === current) ? 'on' : ''}`} onClick={() => setPage('more')}>
            <Icon d={ICON.more} />
            <span>More</span>
          </button>
        )}
        <div className="navnote"><Icon d={ICON.lock} size={16} /><span>Your data stays on this device.</span></div>
      </nav>
      <main className="main">
        <header className="top">
          <h1>{TITLES[current]}</h1>
          <button className="planname" onClick={() => setPage('settings')} title="Settings"><span className="avatar" aria-hidden="true">{(profile.name.trim()[0] ?? 'P').toUpperCase()}</span><span>{profile.name}</span></button>
        </header>
        {current === 'spend' && <Spending go={setPage} onAddPlanning={() => setAdding(true)} />}
        {current === 'budget' && <Categories />}
        {current === 'home' && <Home go={setPage} />}
        {current === 'loans' && <Loans go={setPage} />}
        {current === 'goals' && <Goals go={setPage} />}
        {current === 'more' && (
          <div className="morelist">
            {nav.filter((n) => !n.primary).map((n) => (
              <button key={n.id} className="ghost" onClick={() => setPage(n.id)}>
                <span className="bubble bubble-accent"><Icon d={n.icon} size={20} /></span>
                <span className="grow">{n.label}</span>
                <Icon d={ICON.chevron} size={18} />
              </button>
            ))}
          </div>
        )}
        {current === 'plan' && <Plan />}
        {current === 'changes' && <Changes />}
        {current === 'whatif' && <WhatIf />}
        {current === 'checkin' && <Checkin go={setPage} />}
        {current === 'networth' && <NetWorth />}
        {current === 'settings' && <Settings onAddPlanning={() => setAdding(true)} />}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
