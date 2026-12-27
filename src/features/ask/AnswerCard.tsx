import { useState } from 'react'
import { Link } from 'react-router'
import { formatShortDate } from '../../life/shared/lib/dates'
import { btn, card } from '../../components/ui'
import type { AskResult } from './ask'
import { closeAsk } from './askStore'

/** One answer: Delta's figures, where they came from, the honesty lines, and Gemini's reading if asked. */
export function AnswerCard({
  result,
  onThink,
  onFollowUp,
  thinking,
}: {
  result: AskResult
  onThink?: () => void
  onFollowUp: (q: string) => void
  thinking: boolean
}) {
  const { answer, reasoning } = result
  const [showDays, setShowDays] = useState(false)
  const via = result.privateHabit
    ? result.note
    : reasoning && !('error' in reasoning)
      ? 'Figures by Delta · reasoning by Gemini'
      : result.via === 'gemini'
        ? 'Question read by Gemini from your names only · figures counted on this device'
        : 'Answered on this device · no AI used'
  return (
    <article
      className={`${card} flex flex-col gap-2.5`}
      aria-label="Answer"
      data-testid="ask-answer"
    >
      <p className="eyebrow">{answer.tag}</p>
      <h3 className="text-[17px] leading-snug font-semibold">{answer.headline}</h3>
      {answer.rows.length > 0 && (
        <dl className="flex flex-col text-[15px]">
          {answer.rows.map((r, i) =>
            r.heading ? (
              <dt key={i} className="eyebrow mt-2">
                {r.label}
              </dt>
            ) : (
              <div
                key={i}
                className={`flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5 last:border-0 ${r.indent ? 'pl-3' : ''}`}
              >
                <dt className="min-w-0 text-muted">{r.label}</dt>
                <dd className="tabular shrink-0 text-right font-semibold">{r.value}</dd>
              </div>
            ),
          )}
        </dl>
      )}
      {answer.source && (
        <p className="text-[13px] text-muted" data-testid="ask-source">
          {answer.source}
        </p>
      )}
      {answer.notes.length > 0 && (
        <p className="text-[13px] text-muted">{answer.notes.join(' ')}</p>
      )}
      {answer.days && answer.days.length > 0 && (
        <div>
          <button
            className={btn.ghost}
            onClick={() => setShowDays((s) => !s)}
            aria-expanded={showDays}
          >
            {showDays ? 'Hide the days' : 'Show the days'}
          </button>
          {showDays && (
            <ul className="flex flex-col gap-1 text-[13px]">
              {answer.days.map((d, i) => (
                <li key={i}>
                  <span className="font-semibold">{formatShortDate(d.date)}</span> · {d.name} ·{' '}
                  {d.label}
                  {d.note && <span className="text-muted"> · “{d.note}”</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {answer.link && (
        <Link
          to={answer.link.to}
          onClick={closeAsk}
          className="text-[15px] font-semibold text-accent"
        >
          {answer.link.label} ›
        </Link>
      )}
      {reasoning && (
        <section
          className="flex flex-col gap-2 rounded-xl bg-surface-2 px-3 py-2.5"
          aria-label="Reasoning"
        >
          <p className="eyebrow">Reasoning</p>
          {'error' in reasoning ? (
            <p className="text-[15px]">{reasoning.error}</p>
          ) : (
            <>
              <p className="text-[15px] leading-snug">{reasoning.summary}</p>
              {reasoning.followUps.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {reasoning.followUps.map((q) => (
                    <button
                      key={q}
                      className="press min-h-9 rounded-lg border border-line bg-surface px-2.5 text-left text-[13px]"
                      onClick={() => onFollowUp(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[13px] text-muted">{reasoning.shared}</p>
            </>
          )}
        </section>
      )}
      {onThink && !reasoning && result.canReason && (
        <button className={`${btn.secondary} self-start`} disabled={thinking} onClick={onThink}>
          {thinking ? 'Thinking…' : 'Think it through'}
        </button>
      )}
      <p className="text-[13px] text-muted" data-testid="ask-via">
        {via}
        {result.note && !result.privateHabit ? ` · ${result.note}` : ''}
      </p>
    </article>
  )
}
