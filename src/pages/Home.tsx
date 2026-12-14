import { goalTarget, ymToIndex } from '../engine/engine'
import { thisMonth } from '../engine/sample'
import { ICON } from '../icons'
import { monthLabel, money, pct, short } from '../format'
import { ageAt, milestones, nowIndex } from '../milestones'
import { monthSpending } from '../spending'
import type { Milestone } from '../milestones'
import { usePlan } from '../store'
import { Bar, Bubble, Card, Chip, Icon, LineChart, Ring, Stat } from '../ui'
import type { Tone } from '../ui'
import type { Page } from '../App'

const iconFor = (key: string) =>
  key.startsWith('ef') ? ICON.shield : key.startsWith('loan') ? ICON.bank : key === 'fi' ? ICON.sun : ICON.flag

export function Home({ go }: { go: (p: Page) => void }) {
  const { profile: p, projection: pr } = usePlan()
  const now = nowIndex(p)
  const out = pr.living[now] + pr.loanPayments[now] + pr.propertyTopUp[now]
  const ms = milestones(p, pr)
  const byKey = new Map(ms.map((m) => [m.key, m]))

  const nudges: { text: string; to: Page; cta: string; icon: string; tone: Tone }[] = []
  const cur = thisMonth()
  if (ymToIndex(cur) >= ymToIndex(p.start) && !p.checkins.some((c) => c.month === cur))
    nudges.push({ text: `You have not checked in for ${monthLabel(cur)} yet.`, to: 'checkin', cta: 'Check in', icon: ICON.check, tone: 'accent' })
  const lastPay = [...p.changes].filter((c) => c.inHand != null).sort((a, b) => ymToIndex(b.month) - ymToIndex(a.month))[0]
  const paySince = lastPay ? lastPay.month : p.start
  if (ymToIndex(cur) - ymToIndex(paySince) >= 12)
    nudges.push({ text: 'Your pay was last updated over a year ago, so the plan is assuming a raise.', to: 'changes', cta: 'Update pay', icon: ICON.trend, tone: 'violet' })
  if (ms.some((m) => m.tone === 'bad' && m.key.startsWith('goal')))
    nudges.push({ text: 'Some goals are running late. See what it would take to hit them.', to: 'whatif', cta: 'Try what-if', icon: ICON.question, tone: 'warn' })
  if (pr.savings[now] <= 0)
    nudges.push({ text: 'Your costs use up all of your income, so nothing is being saved.', to: 'plan', cta: 'Review plan', icon: ICON.bell, tone: 'bad' })

  const lastAt = Math.max(pr.fi.targetIndex, ...ms.map((m) => m.at ?? 0))
  const years = Math.min(40, Math.ceil((lastAt + 1) / 12) + 2)
  const idx = Array.from({ length: years + 1 }, (_, y) => Math.min(479, y === 0 ? 0 : y * 12 - 1))
  const labels = idx.map((m) => `Age ${ageAt(p, m)}`)

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const hasFi = p.longTerm.monthlySpend > 0
  const spentNow = monthSpending(p, cur, pr.living[now])
  const saveRate = pr.income[now] > 0 ? pr.savings[now] / pr.income[now] : 0

  // progress cards
  const cards: { key: string; name: string; value: number; detail: string; m?: Milestone; to: Page; icon: string }[] = []
  if (p.emergency.fullMonths > 0)
    cards.push({ key: 'ef-full', name: 'Emergency fund', value: pr.emergency[now] / Math.max(1, pr.emergencyTarget[now]), detail: `${short(pr.emergency[now], p)} of ${short(pr.emergencyTarget[now], p)}`, m: byKey.get('ef-full'), to: 'goals', icon: ICON.shield })
  p.goals.forEach((g, i) => {
    const t = goalTarget(g, now)
    const bought = pr.goals[i].reachedAt != null && pr.goals[i].reachedAt! <= now
    cards.push({ key: `goal-${g.id}`, name: g.name, value: bought ? 1 : pr.goals[i].balance[now] / Math.max(1, t), detail: bought ? 'Done' : `${short(pr.goals[i].balance[now], p)} of ${short(t, p)}`, m: byKey.get(`goal-${g.id}`), to: 'goals', icon: ICON.flag })
  })
  p.loans.forEach((l, i) => {
    const base = l.originalAmount && l.originalAmount > 0 ? l.originalAmount : l.balance
    cards.push({ key: `loan-${l.id}`, name: l.name, value: 1 - pr.loans[i].balance[now] / Math.max(1, base), detail: `${short(pr.loans[i].balance[now], p)} left`, m: byKey.get(`loan-${l.id}`), to: 'loans', icon: ICON.bank })
  })

  return (
    <>
      <section className="hero">
        <div className="hero-main">
          <div className="hero-eyebrow">{greeting} · {monthLabel(cur)}</div>
          <div className="hero-label">Net worth on plan</div>
          <div className="hero-value">{money(pr.netWorth[now], p)}</div>
          <div className="hero-sub">savings and investments minus loans</div>
          {hasFi && (
            <div className="hero-progress">
              <div className="hero-progress-head">
                <span>Financial independence</span>
                <span>{pr.fi.firstAge == null ? 'not within 40 years' : `at age ${pr.fi.firstAge}`}</span>
              </div>
              <Bar value={pr.fi.funded} />
            </div>
          )}
        </div>
        {hasFi && (
          <div className="hero-side">
            <Ring value={pr.fi.funded} size={132} stroke={12}>
              <strong>{Math.round(pr.fi.funded * 100)}%</strong>
              <small>funded at {p.longTerm.targetAge}</small>
            </Ring>
          </div>
        )}
      </section>

      <div className="stats">
        <Stat icon={ICON.wallet} label="Take-home" value={money(pr.income[now], p)} sub="per month" />
        <Stat icon={ICON.out} tone="warn" label="Going out" value={money(out, p)} sub="living + loans" />
        <Stat icon={ICON.stack} tone="violet" label="Saving" value={money(pr.savings[now], p)} sub={`${pct(saveRate)} of pay`} />
      </div>

      <button className="spendcard" onClick={() => go('spend')}>
        <Bubble icon={ICON.wallet} tone={spentNow.total > pr.living[now] ? 'bad' : 'accent'} />
        <span className="grow">
          <span className="spendcard-head"><strong>Spent in {monthLabel(cur)}</strong><span>{money(spentNow.total, p)} of {money(pr.living[now], p)}</span></span>
          <Bar value={pr.living[now] > 0 ? spentNow.total / pr.living[now] : 0} tone={spentNow.total > pr.living[now] ? 'bad' : 'accent'} />
        </span>
        <span className="chip chip-plain">+ Add</span>
      </button>

      {nudges.length > 0 && (
        <ul className="nudges">
          {nudges.map((n) => (
            <li key={n.text} className={`nudge nudge-${n.tone}`}>
              <Bubble icon={n.icon} tone={n.tone} />
              <span className="grow">{n.text}</span>
              <button className="ghost small" onClick={() => go(n.to)}>{n.cta}</button>
            </li>
          ))}
        </ul>
      )}

      {cards.length > 0 && (
        <section>
          <h3 className="section">Your progress</h3>
          <div className="gcards">
            {cards.map((c) => (
              <button key={c.key} className="gcard" onClick={() => go(c.to)}>
                <Ring value={c.value} size={60} stroke={7} tone={c.m?.tone === 'bad' ? 'bad' : c.m?.tone === 'warn' ? 'warn' : 'accent'}>
                  <strong>{Math.round(Math.max(0, Math.min(1, c.value)) * 100)}%</strong>
                </Ring>
                <span className="gcard-body">
                  <span className="gcard-name">{c.name}</span>
                  <span className="gcard-detail">{c.detail}</span>
                  {c.m && <span className="gcard-when">{c.m.when} · {c.m.status}</span>}
                </span>
                <Icon d={ICON.chevron} size={18} />
              </button>
            ))}
          </div>
        </section>
      )}

      <Card title="Your timeline">
        <ol className="timeline">
          {ms.map((m) => (
            <li key={m.key} className={`tl tl-${m.tone}`}>
              <span className="tl-dot"><Icon d={iconFor(m.key)} size={18} /></span>
              <div className="tl-body">
                <div className="tl-label">{m.label}</div>
                <div className="tl-amount">{m.when}{m.amount ? ` · ${m.amount}` : ''}</div>
              </div>
              <Chip tone={m.tone}>{m.status}</Chip>
            </li>
          ))}
        </ol>
        {ms.length === 0 && <p className="empty">Add a goal or a loan under Plan to see your timeline.</p>}
      </Card>

      <Card title="Where the plan takes you">
        <LineChart
          labels={labels}
          format={(n) => short(n, p)}
          series={[
            { name: 'Net worth', values: idx.map((m) => pr.netWorth[m]), color: 'var(--accent)' },
            { name: 'Long-term fund', values: idx.map((m) => pr.longTerm[m] + (p.countRetirementAccount ? pr.retirementAccount[m] : 0)), color: 'var(--blue)' },
            { name: 'Independence target', values: idx.map((_, y) => p.longTerm.monthlySpend * 12 * p.longTerm.multiple * Math.pow(1 + p.inflation, y)), color: 'var(--muted)', dashed: true },
          ]}
        />
        <p className="note">Net worth here counts your savings and investments minus loans. It does not include the value of a home.</p>
      </Card>
    </>
  )
}
