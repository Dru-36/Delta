/**
 * Which icon a habit shows. The one chosen in the habit editor wins; without one it is worked out from
 * the name (then from what ticks it), and is never saved. Older rows may hold an emoji or a drawing's
 * name from an Arc backup: those are read as the nearest icon here.
 */
import { isIconName, type IconName } from '../../components/Icon'
import type { Habit } from '../../life/features/habits/types'

/** The icons the picker offers, with the names screen readers hear. */
export const HABIT_ICONS = [
  ['gym', 'Gym'],
  ['walk', 'Walk'],
  ['run', 'Run'],
  ['cycle', 'Cycle'],
  ['swim', 'Swim'],
  ['stretch', 'Stretch'],
  ['water', 'Water'],
  ['food', 'Food'],
  ['protein', 'Protein'],
  ['salad', 'Salad'],
  ['fruit', 'Fruit'],
  ['coffee', 'Coffee'],
  ['sleep', 'Sleep'],
  ['wake', 'Wake up'],
  ['shower', 'Shower'],
  ['medicine', 'Medicine'],
  ['meditate', 'Meditate'],
  ['breathe', 'Breathe'],
  ['read', 'Read'],
  ['write', 'Write'],
  ['study', 'Study'],
  ['language', 'Language'],
  ['code', 'Code'],
  ['work', 'Work'],
  ['music', 'Music'],
  ['art', 'Art'],
  ['phone', 'Phone'],
  ['save', 'Save money'],
  ['home', 'Home'],
  ['plant', 'Plant'],
  ['pet', 'Pet'],
  ['people', 'People'],
  ['call', 'Call'],
  ['gratitude', 'Gratitude'],
  ['heart', 'Heart'],
  ['no-sugar', 'No sugar'],
  ['no-alcohol', 'No alcohol'],
  ['no-smoking', 'No smoking'],
  ['habit', 'Repeat'],
] as const satisfies readonly (readonly [IconName, string])[]

/** First match wins, so what a habit avoids comes before what it is about. */
const BY_NAME: readonly (readonly [RegExp, IconName])[] = [
  [
    /\b(no|skip|quit|less|without)\b.*\b(sugar|sweets?|dessert|chocolate|cand(y|ies))\b/,
    'no-sugar',
  ],
  [
    /\b(no|skip|quit|less|without)\b.*\b(alcohol|drink(s|ing)?|wine|beer|booze)\b|\bsober\b/,
    'no-alcohol',
  ],
  [/\b(no|quit|stop|less|without)\b.*\b(smok\w*|cigarettes?|nicotine|vap\w*)\b/, 'no-smoking'],
  [
    /\b(no|less|without|off)\b.*\b(spend(ing)?|shopping|buying|takeaways?)\b|\bsav(e|ing|ings)\b|\bbudget\b/,
    'save',
  ],
  [/\b(phone|screens?|social media|scroll\w*|instagram|youtube|reels|digital)\b/, 'phone'],
  [/\b(call|ring)\b/, 'call'],
  [/\bjunk\b|\bsalad\b|\bveg(gies|etables?)?\b|\bgreens\b/, 'salad'],
  [/\bprotein\b|\beggs?\b/, 'protein'],
  [/\bfruits?\b/, 'fruit'],
  [/\b(water|hydrat\w*)\b/, 'water'],
  [/\b(coffee|caffeine|tea)\b/, 'coffee'],
  [
    /\b(vitamins?|supplements?|creatine|medicines?|meds|medication|pills?|tablets?|omega)\b/,
    'medicine',
  ],
  [/\bmake (the |my )?bed\b/, 'home'],
  [/\b(sleep|bed|bedtime|asleep|nap|lights out)\b/, 'sleep'],
  [/\b(wake|up by|early|alarm|get up)\b/, 'wake'],
  [/\b(shower|bath|skincare|floss|brush|teeth)\b/, 'shower'],
  [/\b(stretch\w*|mobility|yoga|pilates|posture)\b/, 'stretch'],
  [/\b(cycl\w*|bik(e|ing)|ride)\b/, 'cycle'],
  [/\bswim\w*\b/, 'swim'],
  [/\b(run|running|jog\w*|sprints?|5k|10k run)\b/, 'run'],
  [/\b(steps?|walk\w*|hik\w*)\b/, 'walk'],
  [
    /\b(gym|workouts?|work out|train(ing)?|lift\w*|weights?|exercise|push-?ups?|pull-?ups?|squats?|core|cardio|sport)\b/,
    'gym',
  ],
  [/\b(breath\w*|pranayama)\b/, 'breathe'],
  [/\b(meditat\w*|mindful\w*|calm|quiet|pray\w*|prayers?)\b/, 'meditate'],
  [/\b(grateful|gratitude|thank\w*|kind\w*)\b/, 'gratitude'],
  [/\b(journal\w*|writ(e|ing)|diary|blog|notes?|plan (the )?(day|tomorrow))\b/, 'write'],
  [/\b(languages?|spanish|french|german|japanese|hindi|duolingo|vocab\w*)\b/, 'language'],
  [/\b(cod(e|ing)|program\w*|leetcode|github)\b/, 'code'],
  [/\b(stud(y|ying)|learn\w*|course|revis\w*|homework|exam)\b/, 'study'],
  [/\b(read\w*|books?|pages?|chapters?)\b/, 'read'],
  [/\b(guitar|piano|sing\w*|music|practi[cs]e)\b/, 'music'],
  [/\b(draw\w*|paint\w*|sketch\w*|art)\b/, 'art'],
  [/\b(eat|meals?|breakfast|lunch|dinner|cook\w*|calories|food|diet|fast(ing)?)\b/, 'food'],
  [/\b(clean\w*|tidy\w*|dishes|laundry|chores?|home)\b/, 'home'],
  [/\b(plants?|garden\w*)\b/, 'plant'],
  [/\b(dog|cat|pets?)\b/, 'pet'],
  [/\b(family|friends?|kids?|partner|parents|people)\b/, 'people'],
  [/\b(deep work|work|focus|inbox|email)\b/, 'work'],
  [/\b(health|heart|blood pressure)\b/, 'heart'],
]

const BY_SOURCE: Record<string, IconName> = {
  workout: 'gym',
  sleep: 'sleep',
  steps: 'walk',
  protein: 'protein',
  phone_times: 'today',
  no_spend: 'save',
}

/** Emoji and drawing names saved by Arc, or by Delta's own templates, as icons here. */
const SAVED_AS: Record<string, IconName> = {
  '💧': 'water',
  '🏃': 'run',
  '📖': 'read',
  '📚': 'read',
  '🧘': 'meditate',
  '🥗': 'salad',
  '🍽': 'food',
  '✍': 'write',
  '💪': 'gym',
  '🏋': 'gym',
  '🚶': 'walk',
  '😴': 'sleep',
  '🌙': 'sleep',
  '💊': 'medicine',
  '💰': 'save',
  dumbbell: 'gym',
  footprints: 'walk',
  'book-open': 'read',
  book: 'read',
  utensils: 'food',
  moon: 'sleep',
  droplet: 'water',
  droplets: 'water',
}

/** The icon a habit's name (then its source) suggests, or the plain one. Shown, never saved. */
export function defaultHabitIcon(habit: Pick<Habit, 'name' | 'auto'>): IconName {
  const name = habit.name.toLowerCase()
  for (const [pattern, icon] of BY_NAME) if (pattern.test(name)) return icon
  return (habit.auto && BY_SOURCE[habit.auto.source]) || 'habit'
}

/** What a saved `icon` value means, or null when there is none we can draw. */
export function savedHabitIcon(icon: string | null | undefined): IconName | null {
  if (!icon) return null
  if (isIconName(icon)) return icon
  // Emoji may carry a variation selector.
  return SAVED_AS[icon.replace(/\uFE0F/g, '')] ?? null
}

export const habitIcon = (habit: Pick<Habit, 'name' | 'icon' | 'auto'>): IconName =>
  savedHabitIcon(habit.icon) ?? defaultHabitIcon(habit)
