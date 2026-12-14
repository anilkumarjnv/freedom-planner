import { useRef, useState } from 'react'
import { project } from '../engine/engine'
import { blankProfile, sampleProfile } from '../engine/sample'
import type { Profile } from '../engine/types'
import { ICON } from '../icons'
import { money } from '../format'
import { milestones } from '../milestones'
import { useStore } from '../store'
import { Bubble, Chip, Icon } from '../ui'
import { BasicsEditor, CategoriesEditor, ExpensesEditor, GoalsEditor, IncomeEditor, LoansEditor, LongTermEditor, TrackerBasicsEditor, defaultCategories } from './editors'
import { readPlanFile } from './Settings'

const STEPS = [
  { title: 'About you', sub: 'Just enough to place your plan in time.', El: BasicsEditor },
  { title: 'What comes in', sub: 'Your pay after tax, each month.', El: IncomeEditor },
  { title: 'What goes out', sub: 'Your regular monthly costs, not counting loans. These are also your spending categories.', El: ExpensesEditor },
  { title: 'Loans', sub: 'Anything you are repaying. Skip if none.', El: LoansEditor },
  { title: 'Goals', sub: 'What you are saving for, and by when.', El: GoalsEditor },
  { title: 'The long game', sub: 'When you would like work to be optional.', El: LongTermEditor },
]
const WELCOME = -1
const TRACKER = -2

/** First-run setup. With `from`, it adds goal and loan planning to an existing spending tracker. */
export function Onboarding({ from, onDone }: { from?: Profile; onDone?: () => void }) {
  const { setProfile } = useStore()
  const [step, setStep] = useState(from ? 0 : WELCOME)
  const [draft, setDraft] = useState<Profile>(() => (from ? { ...from, planning: true } : blankProfile()))
  const [err, setErr] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const update = (fn: (p: Profile) => Profile) => setDraft(fn)
  const finish = (p: Profile) => {
    setProfile(p)
    onDone?.()
  }

  if (step === WELCOME)
    return (
      <main className="welcome">
        <div className="logo" aria-hidden="true" />
        <h1>Freedom Planner</h1>
        <p className="lead">Track what your household spends every day. Add goals and loans whenever you are ready.</p>
        <div className="choices">
          <button className="choice" onClick={() => { setDraft({ ...blankProfile(), name: 'My spending', planning: false, expenses: defaultCategories() }); setStep(TRACKER) }}>
            <Bubble icon={ICON.wallet} />
            <span className="grow"><strong>Track my spending</strong><small>Log daily expenses and see where the money goes. Ready in a minute.</small></span>
            <Icon d={ICON.chevron} size={18} />
          </button>
          <button className="choice" onClick={() => { setDraft({ ...blankProfile(), planning: true }); setStep(0) }}>
            <Bubble icon={ICON.target} tone="violet" />
            <span className="grow"><strong>Spending, plus goals and loans</strong><small>Also plan an emergency fund, loan payoff, savings goals and financial independence. About five minutes.</small></span>
            <Icon d={ICON.chevron} size={18} />
          </button>
        </div>
        <div className="actions center">
          <button className="ghost" onClick={() => setProfile(sampleProfile())}>See an example</button>
          <button className="ghost" onClick={() => file.current?.click()}>Load a backup</button>
          <input
            ref={file} type="file" accept="application/json,.json" hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setProfile(await readPlanFile(f))
              } catch (x) {
                setErr(x instanceof Error ? x.message : 'That file could not be read.')
              }
            }}
          />
        </div>
        {err && <p className="warn" role="alert">{err}</p>}
        <p className="note center">Your numbers stay in this browser and are never uploaded. You can switch goal and loan planning on or off later in Settings.</p>
      </main>
    )

  if (step === TRACKER)
    return (
      <main className="wizard">
        <h1>Set up your tracker</h1>
        <p className="lead">Add your income and the categories you spend on. You can change them any time.</p>
        <div className="card"><TrackerBasicsEditor profile={draft} update={update} /></div>
        <div className="card"><CategoriesEditor profile={draft} update={update} /></div>
        <div className="actions">
          <button className="ghost" onClick={() => setStep(WELCOME)}>Back</button>
          <button className="primary" onClick={() => finish({ ...draft, planning: false })}>Start tracking</button>
        </div>
      </main>
    )

  if (step === STEPS.length) {
    const pr = project(draft)
    const ms = milestones(draft, pr)
    return (
      <main className="wizard">
        <h1>Here is your plan</h1>
        <p className="lead">You can save about <strong>{money(pr.savings[0], draft)}</strong> a month to begin with.</p>
        <div className="card">
          <ol className="timeline">
            {ms.map((m) => (
              <li key={m.key} className={`tl tl-${m.tone}`}>
                <span className="tl-dot"><Icon d={m.key.startsWith('ef') ? ICON.shield : m.key.startsWith('loan') ? ICON.bank : m.key === 'fi' ? ICON.sun : ICON.flag} size={18} /></span>
                <div className="tl-body"><div className="tl-label">{m.label}</div><div className="tl-amount">{m.when}{m.amount ? ` · ${m.amount}` : ''}</div></div>
                <Chip tone={m.tone}>{m.status}</Chip>
              </li>
            ))}
          </ol>
        </div>
        <div className="actions">
          <button className="ghost" onClick={() => setStep(step - 1)}>Back</button>
          <button className="primary" onClick={() => finish({ ...draft, planning: true, planSetup: true })}>Open my plan</button>
        </div>
      </main>
    )
  }

  const { title, sub, El } = STEPS[step]
  const blocked = step === 1 && draft.inHand <= 0
  return (
    <main className="wizard">
      <div className="progress" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}
      </div>
      <h1>{title}</h1>
      <p className="lead">{sub}</p>
      <div className="card"><El profile={draft} update={update} /></div>
      <div className="actions">
        <button className="ghost" onClick={() => (step === 0 ? (from ? onDone?.() : setStep(WELCOME)) : setStep(step - 1))}>{step === 0 && from ? 'Cancel' : 'Back'}</button>
        <button className="primary" disabled={blocked} onClick={() => setStep(step + 1)}>{step === STEPS.length - 1 ? 'See my plan' : 'Next'}</button>
      </div>
      {blocked && <p className="note">Enter your take-home pay to continue.</p>}
    </main>
  )
}
