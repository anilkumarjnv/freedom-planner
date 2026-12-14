import { useState } from 'react'
import { ymToIndex } from '../engine/engine'
import { thisMonth, uid } from '../engine/sample'
import type { Spend } from '../engine/types'
import { ICON } from '../icons'
import { monthLabel, money, pct } from '../format'
import { OTHER, daysIn, monthSpending, shiftMonth, today } from '../spending'
import { usePlan } from '../store'
import { Bar, Bubble, Card, Chip, Field, Icon, Stat } from '../ui'
import type { Page } from '../App'
import { symbol } from './editors'
import { SpendHistory } from './SpendHistory'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const AMOUNT = /^\d*\.?\d{0,2}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

function dayLabel(date: string): string {
  if (date === today()) return 'Today'
  const [y, m, d] = date.split('-').map(Number)
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${d}`
}

/** Inline form for changing one logged expense. */
function EntryEditor({ entry, categories, prefix, onSave, onCancel, onDelete }: {
  entry: Spend
  categories: { id: string; name: string }[]
  prefix: string
  onSave: (e: Spend) => void
  onCancel: () => void
  onDelete: () => void
}) {
  const [amount, setAmount] = useState(String(entry.amount))
  const [category, setCategory] = useState(categories.some((c) => c.id === entry.category) ? entry.category : OTHER)
  const [note, setNote] = useState(entry.note ?? '')
  const [date, setDate] = useState(entry.date)
  const value = Number(amount)
  const ok = amount !== '' && Number.isFinite(value) && value > 0 && DATE.test(date)
  return (
    <form className="spend-edit" onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ ...entry, amount: value, category, note: note.trim() || undefined, date }) }}>
      <div className="grid">
        <Field label="Amount">
          <span className="num">
            <span className="affix">{prefix}</span>
            <input autoFocus inputMode="decimal" value={amount} onChange={(e) => { const t = e.target.value.replace(/,/g, ''); if (AMOUNT.test(t)) setAmount(t) }} />
          </span>
        </Field>
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Note"><input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label="Date"><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <div className="actions">
        <button type="submit" className="primary" disabled={!ok}>Save changes</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button type="button" className="ghost" onClick={onDelete}>Delete</button>
      </div>
    </form>
  )
}

export function Spending({ go, onAddPlanning }: { go: (p: Page) => void; onAddPlanning: () => void }) {
  const { profile: p, projection: pr, update } = usePlan()
  const s = symbol(p)
  const tracker = p.planning === false
  const [month, setMonth] = useState(thisMonth())
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(p.expenses[0]?.id ?? OTHER)
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today())
  const [editing, setEditing] = useState<string | null>(null)
  const [view, setView] = useState<'month' | 'history'>('month')

  const categories = [...p.expenses.map((e) => ({ id: e.id, name: e.name })), { id: OTHER, name: 'Other' }]
  const picked = categories.some((c) => c.id === category) ? category : OTHER
  const mi = Math.max(0, Math.min(479, ymToIndex(month) - ymToIndex(p.start)))
  // tracker only: the budgets as typed; with planning: the plan's living costs, which rise with inflation
  const budget = tracker ? p.expenses.reduce((a, e) => a + e.amount, 0) : pr.living[mi]
  const ms = monthSpending(p, month, budget)
  const isCurrent = month === thisMonth()
  const dayNow = isCurrent ? Number(today().slice(8, 10)) : daysIn(month)
  const daysLeft = isCurrent ? daysIn(month) - dayNow + 1 : 0
  const left = budget - ms.total
  const maxDay = Math.max(1, ...ms.byDay)
  const catName = (id: string) => p.expenses.find((e) => e.id === id)?.name ?? 'Other'
  const income = tracker ? p.inHand + p.otherIncome : 0
  const kept = income - ms.total
  const perDay = money(ms.total / Math.max(1, dayNow), p)

  const value = Number(amount)
  const canAdd = amount !== '' && Number.isFinite(value) && value > 0 && DATE.test(date)
  const add = () => {
    if (!canAdd) return
    update((x) => ({ ...x, spends: [...(x.spends ?? []), { id: uid('sp'), date, amount: value, category: picked, note: note.trim() || undefined }] }))
    setMonth(date.slice(0, 7))
    setAmount('')
    setNote('')
  }
  const remove = (id: string) => update((x) => ({ ...x, spends: (x.spends ?? []).filter((e) => e.id !== id) }))
  const save = (e: Spend) => {
    update((x) => ({ ...x, spends: (x.spends ?? []).map((y) => (y.id === e.id ? e : y)) }))
    setEditing(null)
    setMonth(e.date.slice(0, 7))
  }

  const groups = new Map<string, Spend[]>()
  for (const it of ms.items) groups.set(it.date, [...(groups.get(it.date) ?? []), it])

  const viewTabs = (
    <div className="tabs" role="tablist" aria-label="View">
      <button role="tab" aria-selected={view === 'month'} className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
      <button role="tab" aria-selected={view === 'history'} className={view === 'history' ? 'on' : ''} onClick={() => setView('history')}>History</button>
    </div>
  )
  if (view === 'history')
    return (
      <>
        {viewTabs}
        <SpendHistory open={(ym) => { setMonth(ym); setView('month') }} />
      </>
    )

  return (
    <>
      {viewTabs}
      <Card title="Add an expense">
        <form className="quickadd" onSubmit={(e) => { e.preventDefault(); add() }}>
          <label className="amount-big">
            <span>{s}</span>
            <input aria-label="Amount" inputMode="decimal" placeholder="0" value={amount}
              onChange={(e) => { const t = e.target.value.replace(/,/g, ''); if (AMOUNT.test(t)) setAmount(t) }} />
          </label>
          <div className="catpick" role="group" aria-label="Category">
            {categories.map((c) => (
              <button type="button" key={c.id} aria-pressed={picked === c.id} className={picked === c.id ? 'on' : ''} onClick={() => setCategory(c.id)}>{c.name}</button>
            ))}
          </div>
          <div className="grid">
            <Field label="Note" hint="Optional. What was it for?"><input value={note} maxLength={80} placeholder="Lunch, petrol, groceries" onChange={(e) => setNote(e.target.value)} /></Field>
            <Field label="Date"><input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
          <div className="actions">
            <button type="submit" className="primary" disabled={!canAdd}>Add expense</button>
            <button type="button" className="link" onClick={() => go(tracker ? 'budget' : 'plan')}>Edit categories</button>
          </div>
        </form>
      </Card>

      <div className="monthnav">
        <button className="back" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><Icon d={ICON.chevron} size={18} /></button>
        <strong>{monthLabel(month)}</strong>
        <button aria-label="Next month" disabled={isCurrent} onClick={() => setMonth(shiftMonth(month, 1))}><Icon d={ICON.chevron} size={18} /></button>
      </div>

      {tracker && income > 0 && (
        <Card>
          <div className="incomecard">
            <div className="incomecard-head">
              <span><span className="stat-label">Income</span><strong>{money(income, p)}</strong></span>
              <span><span className="stat-label">Spent</span><strong>{money(ms.total, p)}</strong></span>
              <span><span className="stat-label">{kept < 0 ? 'Overspent' : 'Left to save'}</span><strong className={kept < 0 ? 'neg' : 'pos'}>{money(Math.abs(kept), p)}</strong></span>
            </div>
            <Bar value={ms.total / income} tone={kept < 0 ? 'bad' : 'accent'} />
            <p className="note" style={{ margin: 0 }}>
              {kept < 0
                ? `Spending is ${pct(ms.total / income - 1)} above income for ${monthLabel(month)}.`
                : `${pct(ms.total / income)} of income spent${isCurrent ? ' so far' : ''}; ${pct(kept / income)} left.`}
            </p>
          </div>
        </Card>
      )}
      {tracker && income <= 0 && (
        <p className="note center">Add your monthly income under <button className="link" onClick={() => go('budget')}>Categories</button> to see how much is left each month.</p>
      )}

      {budget > 0 ? (
        <div className="stats">
          <Stat icon={ICON.wallet} tone={left < 0 ? 'bad' : 'accent'} label="Spent" value={money(ms.total, p)} sub={`${pct(ms.total / budget)} of budget`} />
          <Stat icon={ICON.target} tone="violet" label="Budget for the month" value={money(budget, p)} sub={tracker ? 'from your categories' : 'living costs in your plan'} />
          <Stat icon={ICON.stack} tone={left < 0 ? 'bad' : 'good'} label={left < 0 ? 'Over by' : 'Left'} value={money(Math.abs(left), p)}
            sub={isCurrent && left > 0 ? `${money(left / daysLeft, p)} a day for ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : `${perDay} a day so far`} />
        </div>
      ) : (
        <div className="stats">
          <Stat icon={ICON.wallet} label="Spent" value={money(ms.total, p)} sub={`${ms.items.length} entr${ms.items.length === 1 ? 'y' : 'ies'}`} />
          <Stat icon={ICON.bars} tone="violet" label="Average per day" value={perDay} sub={isCurrent ? 'so far this month' : 'over the month'} />
          <Stat icon={ICON.target} tone="plain" label="Budget" value="Not set" sub="add one under Categories" />
        </div>
      )}

      <Card title="Day by day">
        <div className="daybars" role="img" aria-label={`Spending on each day of ${monthLabel(month)}`}>
          {ms.byDay.map((v, i) => (
            <i key={i} title={`${i + 1}: ${money(v, p)}`} className={`${v === 0 ? 'zero' : ''} ${isCurrent && i + 1 === dayNow ? 'today' : ''}`} style={{ height: `${v === 0 ? 3 : Math.max(6, (v / maxDay) * 100)}%` }} />
          ))}
        </div>
        <div className="dayaxis"><span>1</span><span>{Math.ceil(daysIn(month) / 2)}</span><span>{daysIn(month)}</span></div>
      </Card>

      <Card title="By category">
        {ms.categories.map((c) => (
          <div className="catrow" key={c.id}>
            <div className="catrow-head">
              <strong>{c.name}</strong>
              <span>{money(c.spent, p)}{c.budget > 0 ? ` of ${money(c.budget, p)}` : ''}</span>
            </div>
            <Bar value={c.budget > 0 ? c.spent / c.budget : ms.total > 0 ? c.spent / ms.total : 0} tone={c.budget > 0 && c.spent > c.budget ? 'bad' : c.budget > 0 ? 'accent' : 'violet'} />
          </div>
        ))}
        <p className="note" style={{ marginTop: 10 }}>
          {tracker
            ? 'A category with a budget fills towards that budget. One without shows its share of the month’s spending.'
            : 'Each category’s amount is its line in your plan, raised with inflation. Fixed costs you do not log here, such as rent, will show as unspent.'}
        </p>
      </Card>

      <Card title="Entries" action={ms.items.length > 0 ? <Chip tone="plain">{ms.items.length}</Chip> : undefined}>
        {ms.items.length === 0 && <p className="empty">Nothing logged for {monthLabel(month)} yet.</p>}
        {[...groups.entries()].map(([d, list]) => (
          <div className="daygroup" key={d}>
            <div className="daygroup-head"><span>{dayLabel(d)}</span><span>{money(list.reduce((a, e) => a + e.amount, 0), p)}</span></div>
            {list.map((e) =>
              editing === e.id ? (
                <EntryEditor key={e.id} entry={e} categories={categories} prefix={s} onSave={save} onCancel={() => setEditing(null)} onDelete={() => { remove(e.id); setEditing(null) }} />
              ) : (
                <div className="spend" key={e.id}>
                  <Bubble icon={ICON.out} tone="plain" />
                  <div className="spend-body">
                    <div className="spend-name">{e.note || catName(e.category)}</div>
                    {e.note && <div className="spend-cat">{catName(e.category)}</div>}
                  </div>
                  <div className="spend-amt">{money(e.amount, p)}</div>
                  <button className="icon edit" aria-label={`Edit ${e.note || catName(e.category)}`} onClick={() => setEditing(e.id)}><Icon d={ICON.pencil} size={16} /></button>
                  <button className="icon" aria-label={`Delete ${e.note || catName(e.category)}`} onClick={() => remove(e.id)}>×</button>
                </div>
              ),
            )}
          </div>
        ))}
        {!tracker && ms.items.length > 0 && (
          <p className="note" style={{ marginTop: 12 }}>This month's total feeds your <button className="link" onClick={() => go('checkin')}>monthly check-in</button> automatically.</p>
        )}
      </Card>

      {tracker && (
        <Card>
          <div className="upsell">
            <Bubble icon={ICON.target} tone="violet" />
            <span className="grow"><strong>Saving for something, or paying off a loan?</strong><br /><span className="note">Add goal and loan planning to see when each one happens. It is optional and takes about five minutes.</span></span>
            <button className="ghost" onClick={onAddPlanning}>Set it up</button>
          </div>
        </Card>
      )}
    </>
  )
}
