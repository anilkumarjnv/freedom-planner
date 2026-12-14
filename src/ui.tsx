import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { YM } from './engine/types'

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

/** Number input that lets you clear the box while typing. `scale` 100 shows a fraction as a percentage. */
export function Num({ value, onChange, prefix, suffix, scale = 1, min = 0, placeholder, optional }: {
  value: number | undefined
  onChange: (n: number | undefined) => void
  prefix?: string
  suffix?: string
  scale?: number
  min?: number
  placeholder?: string
  optional?: boolean
}) {
  const show = (v: number | undefined) => (v == null ? '' : String(Math.round(v * scale * 1000) / 1000))
  const [text, setText] = useState(show(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(show(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, scale])
  return (
    <span className="num">
      {prefix && <span className="affix">{prefix}</span>}
      <input
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        onFocus={() => (focused.current = true)}
        onBlur={() => {
          focused.current = false
          setText(show(value))
        }}
        onChange={(e) => {
          const t = e.target.value.replace(/,/g, '')
          if (!/^-?\d*\.?\d*$/.test(t)) return
          setText(t)
          if (t === '' || t === '-' || t === '.') onChange(optional ? undefined : 0)
          else onChange(Math.max(min, Number(t)) / scale)
        }}
      />
      {suffix && <span className="affix">{suffix}</span>}
    </span>
  )
}

export function Pct(props: { value: number; onChange: (n: number) => void }) {
  return <Num value={props.value} onChange={(n) => props.onChange(n ?? 0)} scale={100} suffix="%" />
}

export function MonthInput({ value, onChange, min }: { value: YM; onChange: (v: YM) => void; min?: YM }) {
  return (
    <input
      type="month"
      className="month"
      value={value}
      min={min}
      placeholder="YYYY-MM"
      pattern="\d{4}-\d{2}"
      onChange={(e) => {
        if (/^\d{4}-\d{2}$/.test(e.target.value)) onChange(e.target.value)
      }}
    />
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (b: boolean) => void; label: string }) {
  const id = useId()
  return (
    <span className="toggle">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>{label}</label>
    </span>
  )
}

export function Chip({ tone, children }: { tone: 'good' | 'bad' | 'warn' | 'plain'; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{children}</span>
}

export function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export type Tone = 'good' | 'bad' | 'warn' | 'plain' | 'accent' | 'violet'

export function Bubble({ icon, tone = 'accent' }: { icon: string; tone?: Tone }) {
  return <span className={`bubble bubble-${tone}`}><Icon d={icon} size={20} /></span>
}

export function Stat({ label, value, sub, icon, tone }: { label: string; value: string; sub?: string; icon?: string; tone?: Tone }) {
  return (
    <div className="stat">
      {icon && <Bubble icon={icon} tone={tone} />}
      <div className="stat-text">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  )
}

/** Progress ring. `value` is 0..1. */
export function Ring({ value, size = 56, stroke = 6, tone = 'accent', children }: { value: number; size?: number; stroke?: number; tone?: Tone; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return (
    <span className={`ring ring-${tone}`} style={{ width: size, height: size }} role="img" aria-label={`${Math.round(v * 100)}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {children != null && <span className="ring-label">{children}</span>}
    </span>
  )
}

export function Bar({ value, tone = 'accent' }: { value: number; tone?: Tone }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  return <span className={`bar bar-${tone}`} role="img" aria-label={`${Math.round(v * 100)}%`}><i style={{ width: `${v * 100}%` }} /></span>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

export interface Series {
  name: string
  values: (number | null)[]
  color: string
  dashed?: boolean
}

/** Small dependency-free line chart. `labels` has one entry per point. */
export function LineChart({ series, labels, format, height = 220 }: { series: Series[]; labels: string[]; format: (n: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const gid = useId()
  const W = 640
  const H = height
  const pad = { l: 8, r: 8, t: 12, b: 22 }
  const n = labels.length
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null))
  if (n < 2 || all.length === 0) return <Empty>Not enough data to draw yet.</Empty>
  const lo = Math.min(0, ...all)
  const hi = Math.max(...all, lo + 1)
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const path = (vals: (number | null)[]) => {
    let d = ''
    let pen = false
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false
        return
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }
  const ticks = [0, Math.floor((n - 1) / 3), Math.floor((2 * (n - 1)) / 3), n - 1]
  return (
    <div className="chart">
      <div className="legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
            {hover != null && s.values[hover] != null ? `: ${format(s.values[hover] as number)}` : ''}
          </span>
        ))}
        <span className="legend-x">{hover != null ? labels[hover] : `up to ${format(hi)}`}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={series.map((s) => s.name).join(', ')}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          setHover(Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1)))))
        }}
        onPointerLeave={() => setHover(null)}
      >
        {lo < 0 && <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} className="axis" />}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="axis" />
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: series[0].color, stopOpacity: 0.28 }} />
            <stop offset="1" style={{ stopColor: series[0].color, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} className="gridline" />
        ))}
        {series[0].values.every((v) => v != null) && (
          <path d={`${path(series[0].values)}L${x(n - 1).toFixed(1)},${y(lo).toFixed(1)}L${x(0).toFixed(1)},${y(lo).toFixed(1)}Z`} fill={`url(#${gid})`} stroke="none" />
        )}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.dashed ? 2 : 3} strokeDasharray={s.dashed ? '5 6' : undefined} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {hover != null && series.map((s) => s.values[hover] != null && (
          <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] as number)} r={5} fill={s.color} className="dot" />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="cursor" />}
        {ticks.map((i, k) => (
          <text key={k} x={x(i)} y={H - 6} textAnchor={k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'} className="tick">
            {labels[i]}
          </text>
        ))}
      </svg>
    </div>
  )
}
