import { Link } from 'react-router'
import { EmptyArt, type ArtName } from './emptyArt'
import { btn } from './ui'
import './emptyState.css'

export type EmptyAction = { label: string } & (
  { onClick: () => void } | { to: string; state?: unknown }
)

/** A screen with nothing on it yet: a drawing, a short headline, one plain line and, at most, one button. */
export function EmptyState({
  art,
  title,
  line,
  action,
}: {
  art: ArtName
  title: string
  line: string
  action?: EmptyAction
}) {
  return (
    <div className="es flex min-h-[min(420px,52svh)] flex-col items-center justify-center py-6 text-center">
      <EmptyArt name={art} />
      <h2 className="serif mt-5 text-[22px] leading-tight text-balance">{title}</h2>
      <p className="mt-2 max-w-[30ch] text-[15px] text-balance text-muted">{line}</p>
      {action && (
        <div className="mt-6">
          {'to' in action ? (
            <Link
              to={action.to}
              state={action.state}
              className={`${btn.primary} inline-flex items-center justify-center`}
            >
              {action.label}
            </Link>
          ) : (
            <button type="button" className={btn.primary} onClick={action.onClick}>
              {action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
