import { Link } from 'react-router'
import { Sheet } from '../../components/Sheet'
import { btn } from '../../components/ui'
import type { Gym } from '../../db/types'

/** The gyms you can pick: live, not archived, in their order. */
export const activeGyms = (gyms: Gym[] | undefined): Gym[] => (gyms ?? []).filter((g) => !g.archived)

/**
 * "Where are you training?": one choice per gym. Used when starting a workout without a routine
 * and from the gym chip in a live workout. `note` explains what picking does in that context.
 */
export function GymPickerSheet({
  open,
  gyms,
  value,
  onPick,
  onClose,
  note,
}: {
  open: boolean
  gyms: Gym[]
  value: string | null
  onPick: (gymId: string) => void
  onClose: () => void
  note?: string
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Where are you training?">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Gym">
        {gyms.map((g) => {
          const on = g.id === value
          return (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(g.id)}
              className={`press flex min-h-[60px] items-center gap-3 rounded-xl px-3.5 text-left ${on ? 'border-2 border-accent bg-accent/10' : 'border border-line bg-surface'}`}
            >
              <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-accent' : 'border-line'}`}>
                {on && <span className="size-2.5 rounded-full bg-accent" />}
              </span>
              <span className={`min-w-0 flex-1 text-[17px] ${on ? 'font-bold' : 'font-semibold'}`}>{g.name}</span>
            </button>
          )
        })}
      </div>
      {note && <p className="mt-3 text-[13px] leading-snug text-muted">{note}</p>}
      <Link to="/settings/gyms" className={`${btn.ghost} mt-1 inline-flex min-h-11 items-center`}>
        Manage gyms in Settings
      </Link>
    </Sheet>
  )
}
