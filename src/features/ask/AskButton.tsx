import { useHold } from '../../app/useHold'
import { Icon } from '../../components/Icon'
import { openAsk } from './askStore'

/**
 * Ask, a rounded square beside the tab bar, so it never covers the page. Like the tabs it shows its
 * name on press and hold, hover and focus. Each look restyles `.ask-btn`. On a computer "/" opens it too.
 */
export function AskButton() {
  const { held, bind } = useHold()
  return (
    <button
      type="button"
      onClick={openAsk}
      aria-label="Ask"
      aria-keyshortcuts="/"
      {...bind}
      className={`ask-btn dock-hint press grid size-[60px] shrink-0 place-items-center ${held ? 'dock-hold' : ''}`}
    >
      <Icon name="ask" size={23} />
      <span className="dock-tip" aria-hidden="true">
        Ask
        <kbd className="ml-1.5 hidden rounded border border-current/30 px-1 text-[11px] font-medium opacity-70 [@media(hover:hover)_and_(pointer:fine)]:inline">
          /
        </kbd>
      </span>
    </button>
  )
}
