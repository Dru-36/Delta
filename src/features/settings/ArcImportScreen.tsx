import { useState, type ChangeEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { btn, card, well } from '../../components/ui'
import { db } from '../../db/db'
import {
  IMPORT_TABLES,
  previewArcImport,
  runArcImport,
  verifyArcImport,
  TABLE_LABEL,
  type ArcImportPlan,
  type ImportTable,
  type VerifyResult,
} from '../../life/services/arcImport'

type Step =
  | { kind: 'pick' }
  | { kind: 'reading' }
  | { kind: 'errors'; errors: string[] }
  | { kind: 'preview'; plan: ArcImportPlan }
  | { kind: 'importing'; plan: ArcImportPlan; done: number; total: number }
  | { kind: 'done'; plan: ArcImportPlan; written: number; result: VerifyResult }
  | { kind: 'failed'; message: string }

/** The areas shown in the preview, in order. Settings are one row and shown on their own. */
const AREAS: ImportTable[] = [
  'account',
  'money_category',
  'money_transaction',
  'budget_month',
  'habit',
  'habit_log',
  'life_day',
  'goal',
  'plan_block',
  'life_review',
]

const MAX_CONFLICTS = 20

/** When local reads hang: which tables answer within 3 seconds, so the cause can be pinned down. */
async function probeLocalData(): Promise<string> {
  const within = <T,>(p: Promise<T>) =>
    Promise.race([
      p.then(
        (v) => `ok ${String(v)}`,
        (e: unknown) => `error ${e instanceof Error ? e.name : String(e)}`,
      ),
      new Promise<string>((r) => setTimeout(() => r('no answer'), 3000)),
    ])
  const tables = ['meta', 'outbox', 'workout_session', ...IMPORT_TABLES]
  const results = await Promise.all(
    tables.map(async (t) => `${t}: ${await within(db.table(t).count())}`),
  )
  const browser = /Edg\//.test(navigator.userAgent)
    ? 'Edge'
    : /Chrome\//.test(navigator.userAgent)
      ? 'Chrome'
      : /Safari\//.test(navigator.userAgent)
        ? 'Safari'
        : 'other'
  return `Details: open ${String(db.isOpen())}, version ${String(db.verno)}, ${browser}; ${results.join('; ')}.`
}

/** Settings › Import from Arc: pick Arc's backup file, see what changes, import, check it. */
export function ArcImportScreen() {
  const [step, setStep] = useState<Step>({ kind: 'pick' })

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStep({ kind: 'reading' })
    let json: unknown
    try {
      json = JSON.parse(await file.text())
    } catch {
      setStep({ kind: 'errors', errors: ['That file is not valid JSON.'] })
      return
    }
    try {
      const preview = await Promise.race([
        previewArcImport(json),
        new Promise<never>((_, reject) =>
          setTimeout(() => {
            void probeLocalData().then((report) =>
              setStep({
                kind: 'failed',
                message: `Delta’s local data didn’t answer within 20 seconds. ${report}`,
              }),
            )
            reject(new Error('timeout'))
          }, 20_000),
        ),
      ])
      setStep(
        preview.ok
          ? { kind: 'preview', plan: preview.plan }
          : { kind: 'errors', errors: preview.errors },
      )
    } catch (err) {
      console.error('Arc import preview failed', err)
      if (err instanceof Error && err.message === 'timeout') return
      setStep({
        kind: 'failed',
        message: `Couldn’t read this backup: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`,
      })
    }
  }

  const start = async (plan: ArcImportPlan) => {
    setStep({ kind: 'importing', plan, done: 0, total: plan.writes })
    try {
      const { written } = await runArcImport(plan, (done, total) =>
        setStep({ kind: 'importing', plan, done, total }),
      )
      const result = await verifyArcImport(plan.backup)
      setStep({ kind: 'done', plan, written, result })
    } catch (err) {
      setStep({ kind: 'failed', message: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Import from Arc" backTo="/settings" />

      {(step.kind === 'pick' || step.kind === 'errors' || step.kind === 'failed') && (
        <section className={`${card} flex flex-col gap-3`} aria-label="Pick a backup">
          <p className="text-[15px]">
            Brings in your money, habits, days, goals, plan and reviews from an Arc backup file.
          </p>
          <p className="text-[13px] text-muted">
            In Arc, open Settings › Export backup on the device with your latest data. Rows already
            in Delta that the file doesn’t have are left alone.
          </p>
          <label className={`${btn.primary} grid cursor-pointer place-items-center`}>
            Choose backup file
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Arc backup file"
              className="sr-only"
              onChange={(e) => void pick(e)}
            />
          </label>
        </section>
      )}

      {step.kind === 'reading' && (
        <p className="text-[13px] text-muted" role="status">
          Reading the file…
        </p>
      )}

      {step.kind === 'errors' && (
        <section className={`${card} flex flex-col gap-2`} role="alert" aria-label="Problems">
          <h2 className="font-semibold text-danger">This file can’t be imported</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
            {step.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </section>
      )}

      {step.kind === 'failed' && (
        <section className={`${card} flex flex-col gap-2`} role="alert">
          <h2 className="font-semibold text-danger">The import stopped</h2>
          <p className="text-[13px]">{step.message}</p>
          <p className="text-[13px] text-muted">Pick the file again: rows already written are kept.</p>
        </section>
      )}

      {step.kind === 'preview' && (
        <Preview
          plan={step.plan}
          onImport={() => void start(step.plan)}
          onCancel={() => setStep({ kind: 'pick' })}
        />
      )}

      {step.kind === 'importing' && (
        <section className={`${card} flex flex-col gap-2`} aria-label="Importing">
          <p className="text-[15px] font-semibold" role="status">
            Importing… {step.done.toLocaleString('en-GB')} of {step.total.toLocaleString('en-GB')}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full origin-left bg-accent motion-safe:transition-transform"
              style={{ transform: `scaleX(${step.total ? step.done / step.total : 1})` }}
            />
          </div>
        </section>
      )}

      {step.kind === 'done' && <Done written={step.written} result={step.result} />}
    </div>
  )
}

function Preview({
  plan,
  onImport,
  onCancel,
}: {
  plan: ArcImportPlan
  onImport: () => void
  onCancel: () => void
}) {
  const { backup, counts, conflicts } = plan
  const exported = backup.exportedAt
    ? new Date(backup.exportedAt).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'unknown'
  return (
    <>
      <section className={`${card} flex flex-col gap-2`} aria-label="Preview">
        <h2 className="eyebrow">In this file</h2>
        <p className="text-[13px] text-muted">Exported {exported}</p>
        <table className="w-full text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-muted">
              <th className="py-1 font-medium">Area</th>
              <th className="py-1 text-right font-medium">Rows</th>
              <th className="py-1 text-right font-medium">New</th>
              <th className="py-1 text-right font-medium">Changes</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {AREAS.map((t) => (
              <tr key={t} className="border-t border-line">
                <td className="py-1.5">{TABLE_LABEL[t]}</td>
                <td className="py-1.5 text-right">{counts[t].total.toLocaleString('en-GB')}</td>
                <td className="py-1.5 text-right">
                  {(counts[t].new + counts[t].restore).toLocaleString('en-GB')}
                </td>
                <td className="py-1.5 text-right">{counts[t].update.toLocaleString('en-GB')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {counts.life_settings.total > 0 && (
          <p className="text-[13px] text-muted">
            Settings: Arc’s values replace Delta’s; settings only Delta has are kept.
          </p>
        )}
        {backup.notes.map((n) => (
          <p key={n} className="text-[13px] text-muted">
            {n}
          </p>
        ))}
      </section>

      {conflicts.length > 0 && (
        <section className={`${card} flex flex-col gap-2`} aria-label="Conflicts">
          <h2 className="eyebrow">
            Arc will replace {conflicts.length === 1 ? '1 row' : `${conflicts.length} rows`} in
            Delta
          </h2>
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {conflicts.slice(0, MAX_CONFLICTS).map((c) => (
              <li key={`${c.table}-${c.targetId}`}>
                <span className="font-semibold">{c.label}</span>
                <span className="text-muted"> · {c.fields.join(', ')}</span>
                {c.deltaNewer && (
                  <span className="text-warn"> · changed in Delta after the export</span>
                )}
              </li>
            ))}
          </ul>
          {conflicts.length > MAX_CONFLICTS && (
            <p className="text-[13px] text-muted">And {conflicts.length - MAX_CONFLICTS} more.</p>
          )}
        </section>
      )}

      {plan.writes === 0 ? (
        <p className={`${well} text-[13px]`} role="status">
          Everything in this file is already in Delta. Nothing to import.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          <button className={btn.primary} onClick={onImport}>
            Import
          </button>
        </div>
      )}
    </>
  )
}

function Done({ written, result }: { written: number; result: VerifyResult }) {
  const failed = result.lines.filter((l) => !l.ok).length
  const notes = result.lines.filter((l) => l.ok && l.warn).length
  return (
    <>
      <section className={`${card} flex flex-col gap-1`} aria-label="Result" aria-live="polite">
        <h2 className={`font-semibold ${result.ok ? 'text-beat' : 'text-danger'}`}>
          {result.ok
            ? 'Imported. Every check matches Arc.'
            : `Imported, but ${failed === 1 ? '1 check doesn’t' : `${failed} checks don’t`} match.`}
        </h2>
        <p className="text-[13px] text-muted">
          {written.toLocaleString('en-GB')} rows written. Sync uploads them the next time you’re
          online.
        </p>
      </section>
      <details className={`${card} group`} aria-label="Checks" role="region" open={failed > 0}>
        <summary className="press -my-1 flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[15px] [&::-webkit-details-marker]:hidden">
          <span>
            {failed > 0
              ? `${failed} of ${result.lines.length} checks don’t match`
              : `${result.lines.length} checks match`}
            {notes > 0 && (
              <span className="text-muted"> · {notes === 1 ? '1 note' : `${notes} notes`}</span>
            )}
          </span>
          <span className="text-[13px] font-semibold text-accent">
            <span className="group-open:hidden">Show</span>
            <span className="hidden group-open:inline">Hide</span>
          </span>
        </summary>
        <ul className="mt-1 flex flex-col">
          {result.lines.map((l, i) => (
            <li
              key={i}
              className="flex flex-col gap-0.5 border-t border-line py-2 first:border-t-0"
            >
              <span className="flex items-start justify-between gap-3 text-[15px]">
                <span className="min-w-0">{l.label}</span>
                <span
                  className={`shrink-0 font-semibold ${!l.ok ? 'text-danger' : l.warn ? 'text-warn' : 'text-beat'}`}
                >
                  {!l.ok ? 'No match' : l.warn ? 'Match · note' : 'Match'}
                </span>
              </span>
              <span className="tabular text-[13px] text-muted">
                {l.ok ? l.got : `Arc ${l.expected} · Delta ${l.got}`}
              </span>
              {l.note && <span className="text-[13px] text-muted">{l.note}</span>}
            </li>
          ))}
        </ul>
      </details>
    </>
  )
}
