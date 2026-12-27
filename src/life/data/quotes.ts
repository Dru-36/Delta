/**
 * Mentor quotes — pure data and a picker, no database.
 * Every line has a findable source; misattributed "quotes" are left out.
 */

export type QuoteMood = 'plan' | 'comeback' | 'won' | 'lost' | 'grind'

export interface Quote {
  text: string
  who: string
  source: string
  moods: QuoteMood[]
}

export const QUOTES: Quote[] = [
  {
    text: "What's there to be happy about? Job's not finished.",
    who: 'Kobe Bryant',
    source: '2009 NBA Finals, up 2–0',
    moods: ['won'],
  },
  {
    text: 'Rest at the end, not in the middle.',
    who: 'Kobe Bryant',
    source: 'A line from his high school teacher he said he lived by',
    moods: ['plan', 'grind'],
  },
  {
    text: "I've failed over and over and over again in my life. And that is why I succeed.",
    who: 'Michael Jordan',
    source: 'Nike, “Failure”, 1997',
    moods: ['lost', 'comeback'],
  },
  {
    text: 'Never say never, because limits, like fears, are often just an illusion.',
    who: 'Michael Jordan',
    source: 'Hall of Fame speech, 2009',
    moods: ['plan', 'grind'],
  },
  {
    text: "I didn't see one flaw. I saw about 10.",
    who: 'Tiger Woods',
    source: 'How I Play Golf, on his 12-shot 1997 Masters win',
    moods: ['won', 'grind'],
  },
  {
    text: 'If you want to be consistent, you need to be boring with your training, your food and your batting habits.',
    who: 'Virat Kohli',
    source: 'IPL, May 2016',
    moods: ['plan', 'grind'],
  },
  {
    text: 'Eat, sleep, train, repeat.',
    who: 'Virat Kohli',
    source: 'IPL, May 2016',
    moods: ['grind', 'won'],
  },
  {
    text: 'You always want to become better.',
    who: 'Max Verstappen',
    source: 'Formula 1, looking back on 2020',
    moods: ['won', 'grind'],
  },
  {
    text: 'Experience at the end of the day makes you a better driver.',
    who: 'Max Verstappen',
    source: 'Formula 1, looking back on 2020',
    moods: ['grind'],
  },
  {
    text: "From that loss, I became a completely different fighter. I'm smarter now.",
    who: 'Islam Makhachev',
    source: 'On his only loss, to Adriano Martins in 2015',
    moods: ['lost', 'comeback'],
  },
  {
    text: 'Maybe, if I did not lose, I would not have become a champion.',
    who: 'Islam Makhachev',
    source: 'On his only loss, to Adriano Martins in 2015',
    moods: ['lost'],
  },
  {
    text: "I can't leave some doubt for the judges. I have to be excellent.",
    who: 'Dmitry Bivol',
    source: 'Before beating Beterbiev in their 2025 rematch',
    moods: ['comeback', 'plan'],
  },
  {
    text: 'Why do we fall, sir? So that we can learn to pick ourselves up.',
    who: 'Alfred Pennyworth',
    source: 'Batman Begins, 2005',
    moods: ['lost', 'comeback'],
  },
  {
    text: "It's not who I am underneath, but what I do that defines me.",
    who: 'Batman',
    source: 'Batman Begins, 2005',
    moods: ['plan', 'won'],
  },
  {
    text: 'The training is nothing! The will is everything! The will to act!',
    who: 'Henri Ducard',
    source: 'Batman Begins, 2005',
    moods: ['plan', 'grind'],
  },
  {
    text: 'To do this, I must become someone else. I must become something else.',
    who: 'Oliver Queen',
    source: 'Arrow, season 1',
    moods: ['plan'],
  },
  {
    text: 'Get up and fight back.',
    who: 'Oliver Queen',
    source: 'Arrow, season 2',
    moods: ['lost', 'comeback'],
  },
  {
    text: "I'm trying to be better.",
    who: 'Oliver Queen',
    source: 'Arrow, season 2',
    moods: ['grind'],
  },
  {
    text: "What's done is done when we say it's done.",
    who: 'Ethan Hunt',
    source: 'Mission: Impossible – Fallout, 2018',
    moods: ['comeback', 'lost'],
  },
]

const MOOD_OFFSET: Record<QuoteMood, number> = { plan: 0, comeback: 1, won: 2, lost: 3, grind: 4 }

/**
 * One quote for a mood on a date. The same date always gives the same quote,
 * and consecutive days walk the pool in order, so nothing repeats until the
 * mood's whole pool has been seen.
 */
export function pickQuote(
  mood: QuoteMood,
  date: string,
  pool: Quote[] = QUOTES,
): Quote | undefined {
  const matching = pool.filter((quote) => quote.moods.includes(mood))
  if (matching.length === 0) return undefined
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000)
  return matching[
    (((day + MOOD_OFFSET[mood]) % matching.length) + matching.length) % matching.length
  ]
}
