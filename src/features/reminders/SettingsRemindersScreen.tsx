import { useEffect, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { btn, card } from '../../components/ui'
import { Toggle } from '../money/moneyUi'
import { disablePush, enablePush, pushStatus, sendTestPush, type PushStatus } from './push'
import { forgetSentSchedule, requestReminderSync } from './sync'

const STATUS_LINE: Record<PushStatus, string> = {
  enabled: 'On for this device.',
  off: 'Off for this device.',
  blocked: 'Blocked. Allow notifications for Delta in the browser’s or phone’s settings.',
  unsupported: 'This browser can’t show reminders.',
}

/** Settings › Reminders: review reminders by push, turned on per device. */
export function SettingsRemindersScreen() {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void pushStatus().then((s) => live && setStatus(s))
    return () => {
      live = false
    }
  }, [])

  const toggle = async (on: boolean) => {
    setBusy(true)
    setNote(null)
    const r = on ? await enablePush() : await disablePush()
    if (r.ok && on) {
      forgetSentSchedule()
      requestReminderSync()
    }
    setStatus(await pushStatus())
    setBusy(false)
    if (!r.ok) setNote(r.error)
  }

  const test = async () => {
    setBusy(true)
    setNote(null)
    const r = await sendTestPush()
    setBusy(false)
    setNote(r.ok ? 'Sent. It should arrive in a few seconds.' : r.error)
  }

  const on = status === 'enabled'

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Reminders" backTo="/settings" />

      <section className={`${card} flex flex-col gap-2.5`} aria-label="Review reminders">
        <h2 className="eyebrow">Review reminders</h2>
        <p className="text-[13px] text-muted">
          At 20:00 when your review opens, at 22:30 if something is still left, and on the night a
          day closes.
        </p>
        <Toggle
          label="On this device"
          on={on}
          onChange={(next) => {
            if (!busy && status !== 'unsupported') void toggle(next)
          }}
        />
        <p className="text-[13px]" data-testid="reminders-status">
          {status ? STATUS_LINE[status] : 'Checking…'}
        </p>
        <button className={btn.secondary} disabled={busy || !on} onClick={() => void test()}>
          Send a test
        </button>
        {note && (
          <p className="text-[13px]" role="status">
            {note}
          </p>
        )}
        <p className="text-[13px] text-muted">
          On iPhone, add Delta to the Home Screen first (Share › Add to Home Screen).
        </p>
      </section>
    </div>
  )
}
