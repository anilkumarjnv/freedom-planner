import { useRef, useState } from 'react'
import { sampleProfile } from '../engine/sample'
import { useStore, validateProfile } from '../store'
import { Card, Toggle } from '../ui'

export async function readPlanFile(file: File) {
  return validateProfile(JSON.parse(await file.text()))
}

export function Settings({ onAddPlanning }: { onAddPlanning: () => void }) {
  const { profile, setProfile, update } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [confirm, setConfirm] = useState<'reset' | 'sample' | null>(null)
  if (!profile) return null

  const download = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${profile.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'plan'}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    setMsg('Backup downloaded.')
  }

  return (
    <>
      <Card title="What you track">
        <p className="note">Daily spending is always on. Goal and loan planning adds the timeline, loan and goal trackers, what-if and monthly check-in.</p>
        <Toggle
          label="Plan goals and loans"
          checked={profile.planning !== false}
          onChange={(on) => {
            if (!on) update((x) => ({ ...x, planning: false, planSetup: true }))
            else if (profile.planSetup) update((x) => ({ ...x, planning: true }))
            else onAddPlanning()
          }}
        />
        {profile.planning === false && profile.planSetup && <p className="note" style={{ marginTop: 10 }}>Your earlier plan is kept and comes back when you switch this on.</p>}
      </Card>

      <Card title="Your data">
        <p className="note">Your plan is stored only in this browser on this device. Nothing is sent anywhere. Download a backup now and then, and use it to move your plan to another device.</p>
        <div className="actions">
          <button className="primary" onClick={download}>Download backup</button>
          <button className="ghost" onClick={() => file.current?.click()}>Load a backup</button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setProfile(await readPlanFile(f))
                setMsg('Backup loaded.')
              } catch (err) {
                setMsg(err instanceof Error ? err.message : 'That file could not be read.')
              }
            }}
          />
        </div>
        {msg && <p className="note" role="status">{msg}</p>}
      </Card>

      <Card title="Start again">
        <p className="note">Both of these replace the plan in this browser. Download a backup first if you want to keep it.</p>
        <div className="actions">
          {confirm === 'sample' ? (
            <>
              <button className="danger" onClick={() => { setProfile(sampleProfile()); setConfirm(null) }}>Yes, replace with the example</button>
              <button className="ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </>
          ) : confirm === 'reset' ? (
            <>
              <button className="danger" onClick={() => { setProfile(null); setConfirm(null) }}>Yes, delete my plan</button>
              <button className="ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </>
          ) : (
            <>
              <button className="ghost" onClick={() => setConfirm('sample')}>Load the example plan</button>
              <button className="ghost" onClick={() => setConfirm('reset')}>Delete my plan and start over</button>
            </>
          )}
        </div>
      </Card>

      <Card title="About">
        <p className="note">This is a planning calculator, not financial advice. Returns, inflation and pay rises are estimates you control under Plan, and real results will differ.</p>
      </Card>
    </>
  )
}
