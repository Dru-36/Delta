import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { signOut } from '../../auth/useAuth'
import { supabase } from '../../auth/supabase'
import { Icon, IconTile, type IconName } from '../../components/Icon'
import { LookEmblem } from '../../components/LookEmblem'
import { ChevronRight } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import { btn, card, chip } from '../../components/ui'
import { useRejectedChanges } from '../../db/queries'
import { retryRejectedChanges } from '../../sync'
import { HealthSyncLine } from '../health/HealthSyncLine'
import { GymSection, ProfileSection } from './ProfileSettings'
import { useThemePref, setThemePref, type ThemePref } from '../../app/theme'
import { setLook, useLook } from '../../themes/look'
import type { Look } from '../../themes/types'
import { exportCsvZip, exportJson } from './exportData'
import { getAskKey } from '../ask/gemini'
import { useGyms } from '../workout/queries'
import { useProfile } from '../body/queries'

export function SettingsScreen() {
  const rejected = useRejectedChanges()

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Settings" backTo="/" />
      {rejected.length > 0 && (
        <section className={`${card} flex flex-col gap-2`} role="alert">
          <span className="font-semibold text-danger">
            {rejected.length === 1 ? '1 change' : `${rejected.length} changes`} not synced
          </span>
          <p className="text-[13px] text-muted">
            The cloud refused {rejected.length === 1 ? 'this change' : 'these changes'}, so{' '}
            {rejected.length === 1 ? 'it is' : 'they are'} only on this phone. Everything else keeps
            syncing. Last error: {rejected[0]!.error}
          </p>
          <button className={btn.secondary} onClick={() => void retryRejectedChanges()}>
            Try again
          </button>
        </section>
      )}
      <AppearanceSection />
      <section className={`${card} flex flex-col gap-2`} aria-label="Your data">
        <h2 className="eyebrow flex items-center gap-2">
          <Icon name="export" size={18} />
          Export your data
        </h2>
        <p className="text-[13px] text-muted">
          A full copy of everything on this phone. Keep one somewhere safe now and then: the free
          cloud plan has no backups.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button className={btn.secondary} onClick={() => void exportJson()}>
            JSON
          </button>
          <button className={btn.secondary} onClick={() => void exportCsvZip()}>
            CSV (zip)
          </button>
        </div>
      </section>

      <section className={`${card} py-1.5`}>
        <SettingsRow
          to="/settings/arc-import"
          icon="import"
          title="Import from Arc"
          sub="Bring in an Arc backup file"
        />
      </section>

      <section className={`${card} py-1.5`}>
        <SettingsRow to="/settings/ask" icon="ask" title="Ask" sub={askKeyLine()} />
      </section>

      <section className={`${card} py-1.5`}>
        <SettingsRow
          to="/settings/reminders"
          icon="reminders"
          title="Reminders"
          sub="Review reminders on this device"
        />
      </section>

      <ProfileSection />
      <GymsRow />
      <GoalsRow />

      {supabase && <GoogleHealthSection />}

      <section className={`${card} py-1.5`}>
        <SettingsRow to="/settings/deleted" icon="deleted" title="Recently deleted" />
      </section>
      {supabase && (
        <button
          className="press min-h-11 self-center px-4 text-[15px] font-semibold text-fg"
          onClick={() => void signOut()}
        >
          Sign out
        </button>
      )}
      {!supabase && (
        <p className="text-[13px] text-muted">
          Running in local-only mode. Add the Supabase keys to <code>.env</code> to enable sign-in
          and sync.
        </p>
      )}
    </div>
  )
}

/** A row that opens another Settings screen: its icon, its name and a quiet line. */
function SettingsRow({
  to,
  icon,
  title,
  sub,
}: {
  to: string
  icon: IconName
  title: string
  sub?: string
}) {
  return (
    <Link to={to} className="press flex min-h-14 w-full items-center gap-3 text-[15px]">
      <IconTile name={icon} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block">{title}</span>
        {sub && <span className="block truncate text-[13px] text-muted">{sub}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}

const THEMES: { id: ThemePref; label: string; hint: string }[] = [
  { id: 'system', label: 'System', hint: 'Automatic' },
  { id: 'light', label: 'Light', hint: 'Clinical' },
  { id: 'dark', label: 'Dark', hint: 'Lab Night' },
]

const LOOK_CHOICES: { id: Look; label: string; hint: string }[] = [
  { id: 'lab', label: 'Lab', hint: 'Delta’s own' },
  { id: 'body', label: 'Your body', hint: 'Orange' },
  { id: 'number', label: 'One number', hint: 'Colour' },
  { id: 'roadwork', label: 'Roadwork', hint: 'Dojo · light' },
  { id: 'chase', label: 'The Chase', hint: 'Cricket · dark' },
]

/** Why the light and dark choice is set aside in a look drawn in one scheme. */
const ONE_SCHEME: Record<Exclude<Look, 'lab'>, string> = {
  body: 'Your body is ink on orange, so it stays the same day and night.',
  number: 'One number uses flat colour, so it stays the same day and night.',
  roadwork: 'Roadwork is ink on paper, so it is always light.',
  chase: 'The Chase is a painted scoreboard, so it is always dark.',
}

/** The look (synced), then in Lab System, Clinical (light) or Lab Night (dark). */
function AppearanceSection() {
  const pref = useThemePref()
  const look = useLook()
  return (
    <section className={`${card} flex flex-col gap-3`} aria-label="Appearance">
      <h2 className="eyebrow flex items-center gap-2">
        <Icon name="appearance" size={18} />
        Appearance
      </h2>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Look">
        {LOOK_CHOICES.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={look === t.id}
            className={`press flex min-w-0 flex-col items-center rounded-[14px] border-2 p-1.5 pb-2 text-fg ${look === t.id ? 'border-accent' : 'border-line'}`}
            onClick={() => void setLook(t.id)}
          >
            <LookEmblem look={t.id} className="mb-1.5 h-[74px] w-full rounded-[9px]" />
            <span className="text-[13px] font-semibold whitespace-nowrap">{t.label}</span>
            <span className="text-[11px] font-medium whitespace-nowrap text-muted">{t.hint}</span>
          </button>
        ))}
      </div>
      {look !== 'lab' ? (
        <p className="text-[13px] text-muted">
          {ONE_SCHEME[look]} Lab keeps your light or dark choice.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={pref === t.id}
              className={`${chip(pref === t.id)} flex min-h-14 flex-col items-center justify-center py-1.5`}
              onClick={() => setThemePref(t.id)}
            >
              <span>{t.label}</span>
              <span className="text-[11px] font-medium opacity-75">{t.hint}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

/** `food`: the grant covers the Fitbit food log; a Worker from before phase 2 doesn't send it. */
type HealthStatus =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | { state: 'ready'; connected: boolean; connectedAt?: string; food?: boolean }

const RETURN_MESSAGES: Record<string, string> = {
  connected: 'Google Health connected.',
  denied: 'Google Health wasn’t connected: access was declined.',
  state: 'That sign-in link expired. Try Connect again.',
  no_refresh: 'Google didn’t grant lasting access. Try Connect again.',
}

/** Calls a /api/health endpoint with the Supabase session token, which the Worker checks. */
async function healthApi<T>(path: string, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  if (!token) throw new Error('Not signed in')
  const res = await fetch(`/api/health/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

/** Google Health (Fitbit): connect, see whether it's connected, disconnect. The token stays in the Worker. */
function GoogleHealthSection() {
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState<HealthStatus>({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  // Coming back from Google's consent screen: show the result once, then tidy the URL.
  const [note, setNote] = useState<string | null>(() => {
    const result = params.get('health')
    if (!result) return null
    if (result === 'connected') return RETURN_MESSAGES.connected!
    return (
      RETURN_MESSAGES[params.get('reason') ?? ''] ?? 'Couldn’t connect Google Health. Try again.'
    )
  })
  useEffect(() => {
    if (params.has('health')) setParams({}, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    let live = true
    healthApi<{ connected: boolean; connectedAt?: string; food?: boolean }>('status')
      .then((s) => live && setStatus({ state: 'ready', ...s }))
      .catch(() => live && setStatus({ state: 'unavailable' }))
    return () => {
      live = false
    }
  }, [])

  const connect = async () => {
    setBusy(true)
    try {
      const { url } = await healthApi<{ url: string }>('connect', 'POST')
      window.location.assign(url)
    } catch {
      setNote('Couldn’t reach the server. Try again when online.')
      setBusy(false)
    }
  }

  const disconnect = async () => {
    setBusy(true)
    try {
      setStatus({
        state: 'ready',
        ...(await healthApi<{ connected: boolean }>('disconnect', 'POST')),
      })
      setNote('Google Health disconnected.')
    } catch {
      setNote('Couldn’t disconnect. Try again when online.')
    } finally {
      setBusy(false)
    }
  }

  const connected = status.state === 'ready' && status.connected
  const since =
    status.state === 'ready' && status.connectedAt
      ? new Date(status.connectedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : null
  return (
    <section className={`${card} flex flex-col gap-2`} aria-label="Google Health">
      <h2 className="eyebrow flex items-center gap-2">
        <Icon name="watch" size={18} />
        Google Health
      </h2>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`size-2.5 shrink-0 rounded-full ${connected ? 'bg-beat' : 'bg-ghost'}`}
        />
        <span className="text-[15px] font-semibold">
          {status.state === 'loading'
            ? '…'
            : status.state === 'unavailable'
              ? 'Unavailable'
              : connected
                ? `Connected${since ? ` · ${since}` : ''}`
                : 'Not connected'}
        </span>
      </div>
      <p className="text-[13px] text-muted">
        Sleep, recovery and activity from your Fitbit, read-only.
      </p>
      {connected && <HealthSyncLine />}
      {note && (
        <p className="text-[13px]" role="status">
          {note}
        </p>
      )}
      {connected && status.state === 'ready' && status.food === false && (
        <div className="flex flex-col gap-2.5 py-1">
          <p className="text-[15px] leading-snug">
            Delta can now read your <b>Fitbit food log</b>, to show calories eaten against burned.
            Google needs you to allow it once.
          </p>
          <button className={btn.primary} disabled={busy} onClick={() => void connect()}>
            Allow food log
          </button>
          <p className="text-[13px] text-muted">
            Opens Google’s consent screen with one extra permission, read-only. Nothing else
            changes.
          </p>
        </div>
      )}
      {status.state === 'ready' &&
        (connected ? (
          <button className={btn.danger} disabled={busy} onClick={() => void disconnect()}>
            Disconnect
          </button>
        ) : (
          <button className={btn.secondary} disabled={busy} onClick={() => void connect()}>
            Connect
          </button>
        ))}
    </section>
  )
}

/**
 * The gyms you train at, linking to Settings › Gyms. Until there is a gym, the bar and plates below
 * it are the ones every workout uses, as before gyms existed.
 */
function GymsRow() {
  const gyms = useGyms()
  if (gyms === undefined) return null
  const active = gyms.filter((g) => !g.archived)
  return (
    <>
      <section className={`${card} py-1.5`}>
        <SettingsRow
          to="/settings/gyms"
          icon="gyms"
          title="Gyms"
          sub={
            active.length ? active.map((g) => g.name).join(', ') : 'Set up the gyms you train at'
          }
        />
      </section>
      {active.length === 0 && <GymSection />}
    </>
  )
}

/** Daily food goals, linking to Settings › Daily goals. */
function GoalsRow() {
  const profile = useProfile()
  if (profile === undefined) return null
  const kcal = profile?.goal_kcal
  const protein = profile?.goal_protein_g
  const parts = [
    kcal != null && `${kcal.toLocaleString('en-GB')} kcal`,
    protein != null && `${protein.toLocaleString('en-GB')} g protein`,
  ].filter(Boolean)
  return (
    <section className={`${card} py-1.5`}>
      <SettingsRow
        to="/settings/goals"
        icon="goals"
        title="Daily goals"
        sub={parts.length ? parts.join(' · ') : 'Not set'}
      />
    </section>
  )
}

/** Settings › Ask's line: whether a Gemini key is on this device. */
function askKeyLine(): string {
  return getAskKey() ? 'Gemini key on this device' : 'No key: answered on this device only'
}
