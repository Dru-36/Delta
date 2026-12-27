import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { btn, card, chip, input } from '../../components/ui'
import {
  MODEL_CHOICES,
  removeAskKey,
  saveAskKey,
  setAskModel,
  testAskKey,
  usageToday,
  useAskKey,
} from '../ask/gemini'

/** Settings › Ask: the owner's own free Gemini key, kept on this device only. */
export function AskSettingsScreen() {
  const { masked, model, hasKey } = useAskKey()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)

  const save = async () => {
    setBusy(true)
    setNote(null)
    const r = await saveAskKey(draft, model)
    setBusy(false)
    if (r.ok) {
      setDraft('')
      setNote('Key saved on this device. Ask can now read harder questions.')
    } else setNote(r.error)
  }
  const test = async () => {
    setBusy(true)
    setNote(null)
    const r = await testAskKey()
    setBusy(false)
    setNote(r.ok ? 'The key works.' : r.error)
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader title="Ask" backTo="/settings" />

      <section className={`${card} flex flex-col gap-2.5`} aria-label="Gemini key">
        <h2 className="eyebrow">Gemini key</h2>
        <p className="text-[13px] text-muted">
          Ask counts every figure on this device and answers most questions with no AI at all. A
          free key from Google AI Studio lets it read questions it can’t, and think an answer
          through when you ask.
        </p>
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`size-2.5 shrink-0 rounded-full ${hasKey ? 'bg-beat' : 'bg-ghost'}`}
          />
          <span className="text-[15px] font-semibold" data-testid="ask-key-status">
            {hasKey ? `Saved · ${masked}` : 'No key · answered on this device only'}
          </span>
        </div>
        <label className="text-[13px] text-muted" htmlFor="ask-key">
          {hasKey ? 'Replace key' : 'Paste your key'}
        </label>
        <input
          id="ask-key"
          className={input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="AQ.… or AIza…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            className={btn.primary}
            disabled={busy || !draft.trim()}
            onClick={() => void save()}
          >
            {busy ? 'Checking…' : 'Save key'}
          </button>
          <button className={btn.secondary} disabled={busy || !hasKey} onClick={() => void test()}>
            Test key
          </button>
        </div>
        {note && (
          <p className="text-[13px]" role="status">
            {note}
          </p>
        )}
        {hasKey &&
          (confirm ? (
            <div className="flex flex-col gap-2">
              <p className="text-[13px]">
                Remove the key from this device? Ask then answers on this device only.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={btn.danger}
                  onClick={() => {
                    removeAskKey()
                    setConfirm(false)
                    setNote('Key removed from this device.')
                  }}
                >
                  Remove
                </button>
                <button className={btn.secondary} onClick={() => setConfirm(false)}>
                  Keep
                </button>
              </div>
            </div>
          ) : (
            <button className={btn.danger} onClick={() => setConfirm(true)}>
              Remove key
            </button>
          ))}
        <p className="text-[13px] text-muted">
          Get one free at aistudio.google.com/apikey. Keep the Google project with no billing
          account, so it can never be charged; when the free allowance runs out, Google refuses
          requests until the next day. The key stays on this device only: it is not synced, not in
          exports and not on your other devices.
        </p>
      </section>

      <section className={`${card} flex flex-col gap-2.5`} aria-label="Model">
        <h2 className="eyebrow">Model</h2>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Gemini model">
          {MODEL_CHOICES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={model === m.id}
              className={`${chip(model === m.id)} flex min-h-14 flex-col items-center justify-center py-1.5`}
              onClick={() => setAskModel(m.id)}
            >
              <span className="text-[15px]">{m.label}</span>
              <span className="text-[11px] font-medium opacity-75">{m.hint}</span>
            </button>
          ))}
        </div>
        <p className="text-[13px] text-muted">
          All on Google’s free tier. {usageToday()} {usageToday() === 1 ? 'call' : 'calls'} from
          this device today.
        </p>
      </section>

      <section className={`${card} flex flex-col gap-2`} aria-label="What is sent to Google">
        <h2 className="eyebrow">What is sent to Google</h2>
        <p className="text-[13px]">
          <b>Nothing, for most questions.</b> When Ask can read a question itself it answers with no
          network at all and says “Answered on this device”.
        </p>
        <p className="text-[13px]">
          <b>Reading a question it can’t:</b> your question, today’s date and your names (money
          categories and labels, habit names, goal names, gym names) and the fixed list of miss
          reasons. No amounts, no entries, no notes.
        </p>
        <p className="text-[13px]">
          <b>Think it through, only when you press it:</b> your question, today’s date and the
          totals on that answer (for example spent, days won, average sleep). Never single entries,
          notes, merchants, account or card names, balances, a goal’s amounts, or your key.
        </p>
        <p className="text-[13px]">
          <b>Private habits</b> never leave this device: a question that names one is answered here,
          and totals sent for other questions are counted without them.
        </p>
      </section>
    </div>
  )
}
