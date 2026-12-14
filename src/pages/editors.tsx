import type { Expense, Goal, Loan, Profile } from '../engine/types'
import { addMonths, emiForTenure, monthsBetween } from '../engine/engine'
import { duration } from '../format'
import { uid } from '../engine/sample'
import { Empty, Field, MonthInput, Num, Pct, Toggle } from '../ui'

export interface EditorProps {
  profile: Profile
  update: (fn: (p: Profile) => Profile) => void
}

const CURRENCIES: [string, string, string][] = [
  ['INR', 'en-IN', '₹ Indian rupee'],
  ['USD', 'en-US', '$ US dollar'],
  ['EUR', 'en-IE', '€ Euro'],
  ['GBP', 'en-GB', '£ British pound'],
  ['AED', 'en-AE', 'AED UAE dirham'],
  ['SGD', 'en-SG', 'S$ Singapore dollar'],
  ['AUD', 'en-AU', 'A$ Australian dollar'],
  ['CAD', 'en-CA', 'C$ Canadian dollar'],
]

export function symbol(p: Profile): string {
  try {
    return new Intl.NumberFormat(p.locale, { style: 'currency', currency: p.currency, maximumFractionDigits: 0 }).formatToParts(0).find((x) => x.type === 'currency')?.value ?? ''
  } catch {
    return ''
  }
}

function CurrencySelect({ profile: p, update }: EditorProps) {
  return (
    <select
      value={p.currency}
      onChange={(e) => {
        const c = CURRENCIES.find((x) => x[0] === e.target.value)!
        update((x) => ({ ...x, currency: c[0], locale: c[1] }))
      }}
    >
      {CURRENCIES.map((c) => (
        <option key={c[0]} value={c[0]}>{c[2]}</option>
      ))}
    </select>
  )
}

const CATEGORY_PRESETS = ['Groceries', 'Rent', 'Bills and utilities', 'Transport', 'Eating out', 'Health', 'Shopping', 'Education', 'Household help', 'Entertainment', 'Travel']

/** Starter categories for someone who only wants to track spending. */
export function defaultCategories(): Expense[] {
  return ['Groceries', 'Rent', 'Bills and utilities', 'Transport', 'Eating out', 'Health', 'Shopping'].map((name) => ({ id: uid('e'), name, amount: 0, essential: true }))
}

/** Name, currency and income: the basics a spending tracker needs. */
export function TrackerBasicsEditor({ profile: p, update }: EditorProps) {
  return (
    <div className="grid">
      <Field label="Name" hint="For example your household or your own name.">
        <input value={p.name} maxLength={40} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} />
      </Field>
      <Field label="Currency">
        <CurrencySelect profile={p} update={update} />
      </Field>
      <Field label="Income per month" hint="Optional. Take-home pay of everyone in the household, after tax. Used to show how much is left.">
        <Num optional value={p.inHand > 0 ? p.inHand : undefined} prefix={symbol(p)} placeholder="Not set" onChange={(n) => update((x) => ({ ...x, inHand: n ?? 0 }))} />
      </Field>
      <Field label="Other income per month" hint="Optional. Rent received, freelance work and similar.">
        <Num optional value={p.otherIncome > 0 ? p.otherIncome : undefined} prefix={symbol(p)} placeholder="None" onChange={(n) => update((x) => ({ ...x, otherIncome: n ?? 0 }))} />
      </Field>
    </div>
  )
}

/** Spending categories with an optional monthly budget each. */
export function CategoriesEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const set = (id: string, patch: Partial<Expense>) =>
    update((x) => ({ ...x, expenses: x.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
  const add = (name: string) => update((x) => ({ ...x, expenses: [...x.expenses, { id: uid('e'), name, amount: 0, essential: true }] }))
  const unused = CATEGORY_PRESETS.filter((n) => !p.expenses.some((e) => e.name === n))
  return (
    <div>
      <p className="note">The categories you pick from when adding an expense. A monthly budget is optional. "Other" is always available.</p>
      {p.expenses.length === 0 && <Empty>No categories yet. Add some below.</Empty>}
      {p.expenses.map((e) => (
        <div className="row" key={e.id}>
          <input className="grow" value={e.name} maxLength={40} aria-label="Category name" onChange={(ev) => set(e.id, { name: ev.target.value })} />
          <Num optional value={e.amount > 0 ? e.amount : undefined} prefix={s} placeholder="No budget" onChange={(n) => set(e.id, { amount: n ?? 0 })} />
          <button className="icon" aria-label={`Remove ${e.name}`} onClick={() => update((x) => ({ ...x, expenses: x.expenses.filter((y) => y.id !== e.id) }))}>×</button>
        </div>
      ))}
      <div className="presets">
        {unused.map((n) => <button key={n} className="ghost small" onClick={() => add(n)}>+ {n}</button>)}
        <button className="ghost small" onClick={() => add('New category')}>+ Your own</button>
      </div>
    </div>
  )
}

export function BasicsEditor({ profile: p, update }: EditorProps) {
  return (
    <div className="grid">
      <Field label="Plan name">
        <input value={p.name} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} />
      </Field>
      <Field label="Currency">
        <CurrencySelect profile={p} update={update} />
      </Field>
      <Field label="Month and year you were born" hint="Used only to show your age on the timeline.">
        <MonthInput value={p.born} onChange={(v) => update((x) => ({ ...x, born: v }))} />
      </Field>
      <Field label="First month of your plan" hint="Usually this month. Balances below are as of this month.">
        <MonthInput value={p.start} onChange={(v) => update((x) => ({ ...x, start: v }))} />
      </Field>
    </div>
  )
}

export function IncomeEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  return (
    <div className="grid">
      <Field label="Take-home pay per month" hint="After tax and deductions, at the start of the plan. Log later hikes under Changes.">
        <Num value={p.inHand} prefix={s} onChange={(n) => update((x) => ({ ...x, inHand: n ?? 0 }))} />
      </Field>
      <Field label="Other income per month" hint="Rent, freelance, a partner's contribution. Leave 0 if none.">
        <Num value={p.otherIncome} prefix={s} onChange={(n) => update((x) => ({ ...x, otherIncome: n ?? 0 }))} />
      </Field>
      <Field label="Retirement account contribution per month" hint="EPF, NPS, 401(k) and similar: your share plus your employer's.">
        <Num value={p.retirementContribution} prefix={s} onChange={(n) => update((x) => ({ ...x, retirementContribution: n ?? 0 }))} />
      </Field>
      <Field label="Retirement account balance today">
        <Num value={p.retirementBalance} prefix={s} onChange={(n) => update((x) => ({ ...x, retirementBalance: n ?? 0 }))} />
      </Field>
    </div>
  )
}

const EXPENSE_PRESETS: [string, boolean][] = [
  ['Rent', true], ['Food and groceries', true], ['Support to family', true], ['Insurance', true],
  ['Utilities and phone', true], ['Transport', true], ['Children / school', true], ['Fun and shopping', false], ['Other', false],
]

export function ExpensesEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const set = (id: string, patch: Partial<Expense>) =>
    update((x) => ({ ...x, expenses: x.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
  const unused = EXPENSE_PRESETS.filter(([n]) => !p.expenses.some((e) => e.name === n))
  return (
    <div>
      <p className="note">Monthly living costs, not counting loan payments. Tick "essential" for costs you could not stop in an emergency: they set your emergency fund target.</p>
      {p.expenses.length === 0 && <Empty>No expenses yet. Add the main ones below.</Empty>}
      {p.expenses.map((e) => (
        <div className="row" key={e.id}>
          <input className="grow" value={e.name} aria-label="Expense name" onChange={(ev) => set(e.id, { name: ev.target.value })} />
          <Num value={e.amount} prefix={s} onChange={(n) => set(e.id, { amount: n ?? 0 })} />
          <Toggle checked={e.essential} onChange={(b) => set(e.id, { essential: b })} label="Essential" />
          <button className="icon" aria-label={`Remove ${e.name}`} onClick={() => update((x) => ({ ...x, expenses: x.expenses.filter((y) => y.id !== e.id) }))}>×</button>
        </div>
      ))}
      <div className="presets">
        {unused.map(([n, ess]) => (
          <button key={n} className="ghost small" onClick={() => update((x) => ({ ...x, expenses: [...x.expenses, { id: uid('e'), name: n, amount: 0, essential: ess }] }))}>
            + {n}
          </button>
        ))}
      </div>
    </div>
  )
}

const LOAN_TYPES = ['Home loan', 'Education loan', 'Vehicle loan', 'Personal loan', 'Credit card', 'Gold loan', 'Other loan']

export function LoansEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const set = (id: string, patch: Partial<Loan>) => update((x) => ({ ...x, loans: x.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
  const add = (name: string) =>
    update((x) => ({
      ...x,
      loans: [...x.loans, { id: uid('l'), name, balance: 0, rate: 0.09, emi: 0, extraMonthly: 0, lumpSum: 0, lumpMonth: 1, lumpSource: 'other', investFreed: true }],
    }))
  return (
    <div>
      {p.loans.length === 0 && <Empty>No loans. Skip this step if you have none.</Empty>}
      {p.loans.map((l) => (
        <div className="item" key={l.id}>
          <div className="row">
            <input className="grow strong" value={l.name} aria-label="Loan name" onChange={(e) => set(l.id, { name: e.target.value })} />
            <button className="icon" aria-label={`Remove ${l.name}`} onClick={() => update((x) => ({ ...x, loans: x.loans.filter((y) => y.id !== l.id) }))}>×</button>
          </div>
          <div className="grid">
            <Field label="Outstanding balance today" hint="The balance before this month's EMI."><Num value={l.balance} prefix={s} onChange={(n) => set(l.id, { balance: n ?? 0 })} /></Field>
            <Field label="Interest rate per year"><Pct value={l.rate} onChange={(n) => set(l.id, { rate: n })} /></Field>
            <Field label="Interest is charged" hint="Most home loans charge by the day. If your statement's interest changes with the length of the month, choose daily.">
              <select value={l.interestMethod ?? 'monthly'} onChange={(e) => set(l.id, { interestMethod: e.target.value as Loan['interestMethod'] })}>
                <option value="monthly">Monthly (rate ÷ 12)</option>
                <option value="daily">Daily (by the days between due dates)</option>
              </select>
            </Field>
            {l.interestMethod === 'daily' && (
              <Field label="EMI due day of the month" hint="For example 10 if it is debited on the 10th.">
                <Num value={l.dueDay ?? 1} min={1} onChange={(n) => set(l.id, { dueDay: Math.min(28, Math.max(1, Math.round(n ?? 1))) })} />
              </Field>
            )}
            <Field label="Tenure ends (month of the last EMI)" hint={l.tenureEnd && monthsBetween(p.start, l.tenureEnd) >= 0 ? `${duration(monthsBetween(p.start, l.tenureEnd) + 1)} of EMIs left. Optional.` : 'As per your lender. Optional: used to compare your plan with the tenure.'}>
              <MonthInput value={l.tenureEnd ?? ''} min={p.start} onChange={(v) => set(l.id, { tenureEnd: v })} />
            </Field>
            <Field label="Monthly payment (EMI)"><Num value={l.emi} prefix={s} onChange={(n) => set(l.id, { emi: n ?? 0 })} /></Field>
            <Field label="Extra you pay every month" hint="Voluntary prepayment on top of the EMI."><Num value={l.extraMonthly} prefix={s} onChange={(n) => set(l.id, { extraMonthly: n ?? 0 })} /></Field>
            <Field label="Yearly lump-sum prepayment" hint="A bonus or other money you put in once a year. 0 if none."><Num value={l.lumpSum} prefix={s} onChange={(n) => set(l.id, { lumpSum: n ?? 0 })} /></Field>
            {l.lumpSum > 0 && (
              <>
                <Field label="Lump-sum month">
                  <select value={l.lumpMonth} onChange={(e) => set(l.id, { lumpMonth: Number(e.target.value) })}>
                    {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Lump sum comes from" hint="Monthly savings: one-twelfth is set aside from your savings each month.">
                  <select value={l.lumpSource} onChange={(e) => set(l.id, { lumpSource: e.target.value as Loan['lumpSource'] })}>
                    <option value="other">Other sources (bonus, family)</option>
                    <option value="savings">My monthly savings</option>
                  </select>
                </Field>
              </>
            )}
          </div>
          {l.tenureEnd && l.balance > 0 && monthsBetween(p.start, l.tenureEnd) >= 0 && (() => {
            const emi = emiForTenure(l.balance, l.rate, monthsBetween(p.start, l.tenureEnd) + 1)
            return (
              <div className="actions" style={{ margin: '0 0 12px' }}>
                {l.emi === emi ? <span className="note" style={{ margin: 0 }}>This EMI finishes the loan exactly on the tenure.</span> : (
                  <>
                    <button className="ghost small" onClick={() => set(l.id, { emi })}>Use the EMI for this tenure: {s}{emi.toLocaleString(p.locale)}</button>
                    <button className="link" onClick={() => set(l.id, { tenureEnd: undefined })}>Clear tenure</button>
                  </>
                )}
              </div>
            )
          })()}
          <Toggle checked={l.investFreed} onChange={(b) => set(l.id, { investFreed: b })} label="After it closes, invest the freed payment for the long term" />
          {l.balance > 0 && l.emi > 0 && l.emi <= (l.balance * l.rate) / 12 && (
            <p className="warn">This payment does not cover the monthly interest, so the loan would never close. Check the EMI.</p>
          )}
        </div>
      ))}
      <div className="presets">
        {LOAN_TYPES.map((n) => (
          <button key={n} className="ghost small" onClick={() => add(n)}>+ {n}</button>
        ))}
      </div>
    </div>
  )
}

const GOAL_TEMPLATES: { name: string; kind: Goal['kind']; years: number; amount: number }[] = [
  { name: 'Bike / car', kind: 'purchase', years: 2, amount: 300000 },
  { name: 'Wedding', kind: 'purchase', years: 3, amount: 800000 },
  { name: 'Travel', kind: 'purchase', years: 1, amount: 100000 },
  { name: "Child's education", kind: 'purchase', years: 12, amount: 2000000 },
  { name: 'Own home', kind: 'property', years: 6, amount: 5000000 },
  { name: 'Rental property', kind: 'property', years: 6, amount: 4000000 },
  { name: 'Something else', kind: 'purchase', years: 3, amount: 200000 },
]

export function GoalsEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const set = (id: string, patch: Partial<Goal>) =>
    update((x) => ({ ...x, goals: x.goals.map((g) => (g.id === id ? ({ ...g, ...patch } as Goal) : g)) }))
  const add = (t: (typeof GOAL_TEMPLATES)[number]) =>
    update((x) => {
      const deadline = addMonths(x.start, t.years * 12)
      const g: Goal =
        t.kind === 'purchase'
          ? { kind: 'purchase', id: uid('g'), name: t.name, amount: t.amount, growth: 0, deadline, saved: 0, returnRate: 0.07, weight: 0.3 }
          : { kind: 'property', id: uid('g'), name: t.name, price: t.amount, growth: 0.05, downPaymentPct: 0.2, costsPct: 0.06, loanRate: 0.09, loanYears: 20, rentYield: t.name === 'Rental property' ? 0.03 : 0, deadline, saved: 0, returnRate: 0.08, weight: 0.3 }
      return { ...x, goals: [...x.goals, g] }
    })
  const totalW = p.goals.reduce((a, g) => a + g.weight, 0) + p.longTerm.weight
  return (
    <div>
      <p className="note">After your emergency fund is full, savings are shared between your goals and your long-term fund. A bigger share means that goal is reached sooner.</p>
      {p.goals.length === 0 && <Empty>No goals yet. Pick one below.</Empty>}
      {p.goals.map((g) => (
        <div className="item" key={g.id}>
          <div className="row">
            <input className="grow strong" value={g.name} aria-label="Goal name" onChange={(e) => set(g.id, { name: e.target.value })} />
            <button className="icon" aria-label={`Remove ${g.name}`} onClick={() => update((x) => ({ ...x, goals: x.goals.filter((y) => y.id !== g.id) }))}>×</button>
          </div>
          <div className="grid">
            {g.kind === 'purchase' ? (
              <>
                <Field label="Amount needed (today's prices)"><Num value={g.amount} prefix={s} onChange={(n) => set(g.id, { amount: n ?? 0 })} /></Field>
                <Field label="Price rise per year" hint="0 if the amount is fixed."><Pct value={g.growth} onChange={(n) => set(g.id, { growth: n })} /></Field>
              </>
            ) : (
              <>
                <Field label="Property price today"><Num value={g.price} prefix={s} onChange={(n) => set(g.id, { price: n ?? 0 })} /></Field>
                <Field label="Price rise per year"><Pct value={g.growth} onChange={(n) => set(g.id, { growth: n })} /></Field>
                <Field label="Down payment"><Pct value={g.downPaymentPct} onChange={(n) => set(g.id, { downPaymentPct: n })} /></Field>
                <Field label="Stamp duty and other costs"><Pct value={g.costsPct} onChange={(n) => set(g.id, { costsPct: n })} /></Field>
                <Field label="New loan interest rate"><Pct value={g.loanRate} onChange={(n) => set(g.id, { loanRate: n })} /></Field>
                <Field label="New loan length (years)"><Num value={g.loanYears} onChange={(n) => set(g.id, { loanYears: Math.max(1, Math.round(n ?? 1)) })} /></Field>
                <Field label="Rent you would earn per year" hint="As a share of the price. 0 if you will live in it."><Pct value={g.rentYield} onChange={(n) => set(g.id, { rentYield: n })} /></Field>
              </>
            )}
            <Field label="Wanted by"><MonthInput value={g.deadline} min={p.start} onChange={(v) => set(g.id, { deadline: v })} /></Field>
            <Field label="Already saved for it"><Num value={g.saved} prefix={s} onChange={(n) => set(g.id, { saved: n ?? 0 })} /></Field>
            <Field label="Return on this money per year"><Pct value={g.returnRate} onChange={(n) => set(g.id, { returnRate: n })} /></Field>
            <Field label="Share of savings" hint={totalW > 0 ? `Currently ${Math.round((g.weight / totalW) * 100)}% of what is left after the emergency fund.` : undefined}>
              <input type="range" min={0} max={100} step={5} value={Math.round(g.weight * 100)} onChange={(e) => set(g.id, { weight: Number(e.target.value) / 100 })} />
            </Field>
          </div>
        </div>
      ))}
      <div className="presets">
        {GOAL_TEMPLATES.map((t) => (
          <button key={t.name} className="ghost small" onClick={() => add(t)}>+ {t.name}</button>
        ))}
      </div>
    </div>
  )
}

export function LongTermEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const set = (patch: Partial<Profile['longTerm']>) => update((x) => ({ ...x, longTerm: { ...x.longTerm, ...patch } }))
  const totalW = p.goals.reduce((a, g) => a + g.weight, 0) + p.longTerm.weight
  return (
    <div>
      <p className="note">Financial independence means your investments can pay for your life. The usual rule of thumb is 25 to 30 times your yearly spending.</p>
      <div className="grid">
        <Field label="Monthly spending you want then" hint="In today's money. Inflation is added for you."><Num value={p.longTerm.monthlySpend} prefix={s} onChange={(n) => set({ monthlySpend: n ?? 0 })} /></Field>
        <Field label="Age you want to get there"><Num value={p.longTerm.targetAge} onChange={(n) => set({ targetAge: Math.round(n ?? 0) })} /></Field>
        <Field label="Times yearly spending needed"><Num value={p.longTerm.multiple} suffix="x" onChange={(n) => set({ multiple: n ?? 0 })} /></Field>
        <Field label="Long-term investments today" hint="Mutual funds, shares and similar."><Num value={p.longTerm.saved} prefix={s} onChange={(n) => set({ saved: n ?? 0 })} /></Field>
        <Field label="Share of savings" hint={totalW > 0 ? `Currently ${Math.round((p.longTerm.weight / totalW) * 100)}% of what is left after the emergency fund.` : undefined}>
          <input type="range" min={0} max={100} step={5} value={Math.round(p.longTerm.weight * 100)} onChange={(e) => set({ weight: Number(e.target.value) / 100 })} />
        </Field>
      </div>
      <Toggle checked={p.countRetirementAccount} onChange={(b) => update((x) => ({ ...x, countRetirementAccount: b }))} label="Count my retirement account toward this" />
    </div>
  )
}

export function AssumptionsEditor({ profile: p, update }: EditorProps) {
  const s = symbol(p)
  const ef = (patch: Partial<Profile['emergency']>) => update((x) => ({ ...x, emergency: { ...x.emergency, ...patch } }))
  return (
    <div>
      <p className="note">These are estimates, not guarantees. Change any of them and every date updates.</p>
      <h3>Growth</h3>
      <div className="grid">
        <Field label="Pay rise per year" hint="Applied 12 months after your latest logged pay."><Pct value={p.raise} onChange={(n) => update((x) => ({ ...x, raise: n }))} /></Field>
        <Field label="Inflation per year"><Pct value={p.inflation} onChange={(n) => update((x) => ({ ...x, inflation: n }))} /></Field>
        <Field label="Share of spare money you really save" hint="100% means every spare unit is saved."><Pct value={p.saveShare} onChange={(n) => update((x) => ({ ...x, saveShare: Math.min(1, n) }))} /></Field>
        <Field label="Long-term investment return"><Pct value={p.longTerm.returnRate} onChange={(n) => update((x) => ({ ...x, longTerm: { ...x.longTerm, returnRate: n } }))} /></Field>
        <Field label="Retirement account return"><Pct value={p.retirementReturn} onChange={(n) => update((x) => ({ ...x, retirementReturn: n }))} /></Field>
      </div>
      <h3>Emergency fund</h3>
      <div className="grid">
        <Field label="Saved today"><Num value={p.emergency.saved} prefix={s} onChange={(n) => ef({ saved: n ?? 0 })} /></Field>
        <Field label="Minimum target" hint="Months of essentials."><Num value={p.emergency.minMonths} suffix="months" onChange={(n) => ef({ minMonths: n ?? 0 })} /></Field>
        <Field label="Full target"><Num value={p.emergency.fullMonths} suffix="months" onChange={(n) => ef({ fullMonths: n ?? 0 })} /></Field>
        <Field label="Share of savings sent here until full" hint="100% fills it fastest; lower lets goals start earlier."><Pct value={p.emergency.share} onChange={(n) => ef({ share: Math.min(1, n) })} /></Field>
        <Field label="Return on this money"><Pct value={p.emergency.returnRate} onChange={(n) => ef({ returnRate: n })} /></Field>
      </div>
    </div>
  )
}
