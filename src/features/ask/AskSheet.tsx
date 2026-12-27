import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { SettingsIcon } from '../../components/icons'
import { Sheet } from '../../components/Sheet'
import { btn, input } from '../../components/ui'
import { todayISODate } from '../../life/shared/lib/money'
import { askQuestion, NEEDS_KEY, thinkItThrough, type Generate } from './ask'
import { useAskData } from './askData'
import {
  closeAsk,
  pushResult,
  replaceResult,
  useAskHistory,
  useAskOpen,
  useAskShortcut,
} from './askStore'
import { AnswerCard } from './AnswerCard'
import { generate, getAskKey, getAskModel, useAskKey } from './gemini'

/** Starter questions, grouped; the group for the screen Ask was opened from comes first. */
const SUGGESTIONS: { group: string; path: string; questions: string[] }[] = [
  {
    group: 'Week',
    path: '/',
    questions: ['How was my week?', 'Review my month', 'How does sleep affect my won days?'],
  },
  {
    group: 'Money',
    path: '/money',
    questions: [
      'How much was avoidable this month?',
      'What made this month expensive?',
      'Do weekends cost me more?',
      'What did biryani cost me this month?',
      'What do nights out cost me?',
      'Do I spend more on days I don’t train?',
    ],
  },
  {
    group: 'Habits',
    path: '/habits',
    questions: [
      'Which habit did I miss most this month?',
      'Why did I miss my habits this month?',
      'How many days did I win this month?',
    ],
  },
  {
    group: 'Training',
    path: '/workout',
    questions: ['How did training go this month?', 'Which days do I skip training?'],
  },
  {
    group: 'Health and body',
    path: '/record',
    questions: [
      'How did I sleep this week?',
      'Am I hitting my protein this week?',
      'How is my weight trending?',
      'How are my goals going?',
    ],
  },
]

/** Gemini with the key on this device, or undefined when there is none. */
function geminiFromDevice(): Generate | undefined {
  const key = getAskKey()
  if (!key) return undefined
  return (payload, temperature) => generate(payload, key, getAskModel(), temperature)
}

export function AskHost() {
  useAskShortcut()
  const open = useAskOpen()
  return (
    <Sheet open={open} onClose={closeAsk} title="Ask">
      {open && <AskBody />}
    </Sheet>
  )
}

function AskBody() {
  const data = useAskData(true)
  const history = useAskHistory()
  const { hasKey } = useAskKey()
  const { pathname } = useLocation()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [thinking, setThinking] = useState<number | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    field.current?.focus()
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [history.length])

  const ask = async (question: string) => {
    const q = question.trim()
    if (!q || !data || busy) return
    setBusy(true)
    setText('')
    try {
      pushResult(await askQuestion(q, data, todayISODate(), geminiFromDevice()))
    } finally {
      setBusy(false)
    }
  }
  const think = async (id: number) => {
    const r = history.find((x) => x.id === id)
    const g = geminiFromDevice()
    if (!r || !data || !g) return
    setThinking(id)
    try {
      replaceResult(await thinkItThrough(r, data, todayISODate(), g))
    } finally {
      setThinking(null)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void ask(text)
  }
  const groups = [...SUGGESTIONS].sort(
    (a, b) =>
      Number(pathname.startsWith(b.path) && b.path !== '/') -
      Number(pathname.startsWith(a.path) && a.path !== '/'),
  )

  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-muted">
          Every figure is counted on this device.{' '}
          {hasKey
            ? 'Gemini only reads questions it can’t, and reasons when you ask.'
            : 'No Gemini key: answered on this device only.'}
        </p>
        <Link
          to="/settings/ask"
          onClick={closeAsk}
          className={`${btn.icon} shrink-0`}
          aria-label="Ask settings"
        >
          <SettingsIcon className="size-5" />
        </Link>
      </div>

      {history.length === 0 && (
        <div className="flex flex-col gap-3" aria-label="Suggested questions">
          {groups.map((g) => (
            <div key={g.group} className="flex flex-col gap-1.5">
              <p className="eyebrow">{g.group}</p>
              <div className="flex flex-wrap gap-1.5">
                {g.questions.map((q) => (
                  <button
                    key={q}
                    disabled={!data || busy}
                    onClick={() => void ask(q)}
                    className="press min-h-10 rounded-lg border border-line bg-surface px-3 text-left text-[13px] disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {history.map((r) => (
        <div key={r.id} className="flex flex-col gap-2">
          <p className="self-end rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-[15px] text-accent-fg">
            {r.question}
          </p>
          <AnswerCard
            result={r}
            thinking={thinking === r.id}
            onThink={hasKey ? () => void think(r.id) : undefined}
            onFollowUp={(q) => void ask(q)}
          />
          {r.answer.headline === NEEDS_KEY && (
            <Link
              to="/settings/ask"
              onClick={closeAsk}
              className="text-[15px] font-semibold text-accent"
            >
              Add a Gemini key ›
            </Link>
          )}
        </div>
      ))}
      <div ref={end} />

      <form onSubmit={submit} className="sticky bottom-0 flex gap-2 bg-surface pt-1 pb-1">
        <label className="sr-only" htmlFor="ask-field">
          Your question
        </label>
        <input
          id="ask-field"
          ref={field}
          className={input}
          placeholder={data ? 'Ask about money, habits, training, sleep…' : 'Reading your data…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          enterKeyHint="send"
          autoComplete="off"
        />
        <button
          className={`${btn.primary} shrink-0`}
          disabled={!data || busy || !text.trim()}
          type="submit"
        >
          {busy ? '…' : 'Ask'}
        </button>
      </form>
    </div>
  )
}
