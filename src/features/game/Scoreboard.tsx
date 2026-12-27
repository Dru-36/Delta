import { Link } from 'react-router'
import type { HealthScores } from '../../domain/health'
import type { LocalDate } from '../../domain/dates'
import { useWonRun } from '../../life/services/queries'
import { todayISODate } from '../../life/shared/lib/money'
import { CHASE_WORDS } from '../../themes/chase/copy'
import { ChevronRight } from '../../components/icons'
import { dialSubs, healthPath } from '../health/format'
import { readings } from '../health/readings'
import { Plates } from './Plates'

/** The top of Today in the Chase: the painted board under its tin roof, with the run at the crease. */
export function Scoreboard() {
  const run = useWonRun(todayISODate())
  if (!run) return null
  return (
    <div className="ch-hero">
      <span aria-hidden="true" className="ch-roof" />
      <div
        className="ch-board"
        role="img"
        aria-label={`Batting ${run.run} not out. Best ${run.best}.`}
      >
        <p className="ch-t mb-2 text-center text-[29px] tracking-[0.06em]">{CHASE_WORDS.sign}</p>
        <Row name={CHASE_WORDS.batting} text={String(run.run)} after="not out" />
        <Row name={CHASE_WORDS.best} text={String(run.best)} after={CHASE_WORDS.days(run.best)} />
      </div>
    </div>
  )
}

function Row({ name, text, after }: { name: string; text: string; after: string }) {
  return (
    <div className="ch-row">
      <span className="ch-t text-[21px]">{name}</span>
      <Plates text={text} />
      <span className="ch-t text-[21px] whitespace-nowrap">{after}</span>
    </div>
  )
}

/** Sleep, recovery and strain as plates on the board, each row opening its screen. Shown in place of the rings. */
export function HealthPlates({
  scores,
  date,
  isToday,
}: {
  scores: HealthScores
  date: LocalDate
  isToday: boolean
}) {
  const subs = dialSubs(scores, isToday)
  return (
    <div className="ch-board">
      {readings(scores).map((r) => (
        <Link
          key={r.key}
          to={healthPath(r.key, date)}
          aria-label={r.aria}
          className="press ch-row ch-row-link"
        >
          <span className="ch-t text-[21px]">{r.label}</span>
          <Plates text={`${r.text ?? '–'}${r.unit}`} />
          <span className="flex min-w-0 items-center justify-between gap-1 text-[13px] text-[var(--chalk-soft)]">
            {/* A range ("10–14") never breaks across lines. */}
            <span className="tabular">{subs[r.key]?.replace('–', '\u2060–\u2060')}</span>
            <ChevronRight className="size-4 shrink-0" />
          </span>
        </Link>
      ))}
    </div>
  )
}
