import { useState } from 'react'
import { Icon, IconTile, type IconName } from '../../components/Icon'
import { ChevronRight } from '../../components/icons'
import { Sheet } from '../../components/Sheet'
import type { Habit } from '../../life/features/habits/types'
import { displayColor } from '../../life/shared/lib/palette'
import { defaultHabitIcon, HABIT_ICONS, savedHabitIcon } from './habitIcons'

/**
 * The habit editor's icon: a row with the icon the habit shows, and a sheet of choices. "Automatic"
 * (an empty value) follows the habit's name, and is shown but never saved.
 */
export function IconPicker({
  habit,
  value,
  color,
  onChange,
}: {
  /** What the automatic icon is worked out from. */
  habit: Pick<Habit, 'name' | 'auto'>
  /** The habit's saved icon; '' is automatic. */
  value: string
  color: string
  onChange: (icon: string) => void
}) {
  const [open, setOpen] = useState(false)
  const auto = defaultHabitIcon(habit)
  const saved = savedHabitIcon(value)
  const label = saved ? (HABIT_ICONS.find(([id]) => id === saved)?.[1] ?? 'Chosen') : 'Automatic'
  const pick = (icon: IconName | '') => {
    onChange(icon)
    setOpen(false)
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="eyebrow">Icon</p>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Icon: ${label}. Change`}
        onClick={() => setOpen(true)}
        className="press flex min-h-11 items-center gap-3 text-left"
      >
        <IconTile name={saved ?? auto} size={40} color={displayColor(color)} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium">{label}</span>
          {!saved && <span className="block text-[13px] text-muted">Follows the name</span>}
        </span>
        <ChevronRight className="size-5 text-muted" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Icon">
        <div className="flex flex-col gap-3 px-5 pt-1 pb-5">
          <button
            type="button"
            aria-pressed={!saved}
            onClick={() => pick('')}
            className={`press flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium ${saved ? 'text-fg' : 'bg-accent text-accent-fg'}`}
          >
            <Icon name={auto} size={24} />
            Automatic
          </button>
          <div role="group" aria-label="Icons" className="grid grid-cols-6 gap-1">
            {HABIT_ICONS.map(([id, title]) => (
              <button
                key={id}
                type="button"
                aria-label={title}
                title={title}
                aria-pressed={saved === id}
                onClick={() => pick(id)}
                className={`press grid min-h-12 place-items-center rounded-xl ${saved === id ? 'bg-accent text-accent-fg' : 'text-fg'}`}
              >
                <Icon name={id} size={24} />
              </button>
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  )
}
