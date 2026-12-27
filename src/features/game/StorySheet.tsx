import { Sheet } from '../../components/Sheet'
import type { LibraryStory } from '../../life/features/game/inspire'

/** A story from the look's library, as a one-minute read with its source. */
export function StorySheet({
  story,
  onClose,
}: {
  story: LibraryStory | null
  onClose: () => void
}) {
  return (
    <Sheet open={story !== null} onClose={onClose} title={story?.title}>
      {story && (
        <div className="flex flex-col gap-3 px-5 pb-6">
          <h2 className="serif text-[24px] leading-tight">{story.title}</h2>
          <p className="text-[15px] leading-relaxed">{story.summary}</p>
          <p className="text-[13px] text-muted">{story.source}</p>
        </div>
      )}
    </Sheet>
  )
}
