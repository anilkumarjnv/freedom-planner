import { useState } from 'react'
import { usePlan } from '../store'
import { Card } from '../ui'
import { AssumptionsEditor, BasicsEditor, ExpensesEditor, GoalsEditor, IncomeEditor, LoansEditor, LongTermEditor } from './editors'

const SECTIONS = [
  ['income', 'Income'], ['expenses', 'Expenses'], ['loans', 'Loans'], ['goals', 'Goals'],
  ['long', 'Independence'], ['assume', 'Assumptions'], ['basics', 'Basics'],
] as const

export function Plan() {
  const { profile, update } = usePlan()
  const [tab, setTab] = useState<(typeof SECTIONS)[number][0]>('income')
  const props = { profile, update }
  return (
    <>
      <div className="tabs" role="tablist">
        {SECTIONS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      <Card>
        {tab === 'income' && <IncomeEditor {...props} />}
        {tab === 'expenses' && <ExpensesEditor {...props} />}
        {tab === 'loans' && <LoansEditor {...props} />}
        {tab === 'goals' && <GoalsEditor {...props} />}
        {tab === 'long' && <LongTermEditor {...props} />}
        {tab === 'assume' && <AssumptionsEditor {...props} />}
        {tab === 'basics' && <BasicsEditor {...props} />}
      </Card>
      <p className="note center">Changes save automatically and update every screen.</p>
    </>
  )
}
