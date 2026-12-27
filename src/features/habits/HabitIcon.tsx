import { IconTile } from '../../components/Icon'
import type { Habit } from '../../life/features/habits/types'
import { displayColor } from '../../life/shared/lib/palette'
import { habitIcon } from './habitIcons'

/** A habit's icon on its quiet tile, in the habit's own colour (neutral when it has none). */
export function HabitIcon({
  habit,
  size = 36,
  className,
}: {
  habit: Pick<Habit, 'name' | 'icon' | 'auto' | 'color'>
  size?: 32 | 36 | 40
  className?: string
}) {
  return (
    <IconTile
      name={habitIcon(habit)}
      size={size}
      color={habit.color ? displayColor(habit.color) : undefined}
      className={className}
    />
  )
}
