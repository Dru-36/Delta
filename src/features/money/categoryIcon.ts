/**
 * The icon a money category shows, worked out from its name (categories keep no icon of their own).
 * A name nothing here knows gets the plain tag, so a new category is never wrong, only plain.
 */
import type { IconName } from '../../components/Icon'
import type { Transaction } from '../../life/features/finance/types'

/** First match wins, so the narrower word comes first ("coffee" before "food"). */
const BY_NAME: readonly (readonly [RegExp, IconName])[] = [
  [/\b(coffee|caf[eé]s?|tea)(?!\w)/, 'coffee'],
  [/\b(supplements?|protein)\b/, 'gym'],
  [/\b(grocer(y|ies)|supermarket|kirana|vegetables?|milk)\b/, 'groceries'],
  [
    /\b(food|eating|eat|dining|restaurants?|meals?|lunch|dinner|takeaways?|snacks?|swiggy|zomato)\b/,
    'food',
  ],
  [
    /\b(subscriptions?|movies?|fun|entertainment|cinema|streaming|games?|gaming|going out|night out|party|leisure|hobb(y|ies))\b/,
    'fun',
  ],
  [/\b(insurance|premium)\b/, 'insurance'],
  [/\b(fuel|petrol|diesel|gas station)\b/, 'fuel'],
  [/\b(flights?|travel|trips?|holidays?|vacations?|hotels?)\b/, 'travel'],
  [
    /\b(transport|commut\w*|cabs?|taxis?|uber|ola|metro|bus|trains?|car|auto|parking|bike)\b/,
    'transport',
  ],
  [/\b(internet|wi-?fi|broadband)\b/, 'internet'],
  [/\b(phone|mobile|recharge)\b/, 'phone'],
  [/\b(rent|home|house|housing|mortgage|household|maintenance|furniture)\b/, 'home'],
  [/\b(bills?|utilit(y|ies)|electricity|water|gas|power)\b/, 'bills'],
  [/\b(gym|fitness|sports?|training|protein|supplements?)\b/, 'gym'],
  [/\b(medicines?|pharmacy)\b/, 'medicine'],
  [/\b(health|medical|doctors?|dentist|hospital|therapy)\b/, 'health'],
  [/\b(clothes|clothing|fashion|shoes)\b/, 'clothes'],
  [/\b(shopping|amazon|flipkart|gadgets?|electronics)\b/, 'shopping'],
  [/\b(education|courses?|learning|school|college|tuition|fees)\b/, 'study'],
  [/\bbooks?\b/, 'read'],
  [/\b(gifts?|donations?|charity|giving)\b/, 'gift'],
  [/\b(pets?|dog|cat)\b/, 'pet'],
  [/\b(family|kids?|children|parents|friends?)\b/, 'people'],
  [/\b(haircut|salon|grooming|personal( care)?|beauty|self[- ]care)\b/, 'care'],
  [/\b(sip|invest\w*|stocks?|mutual funds?|shares)\b/, 'invest'],
  [/\b(savings?|emergency fund)\b/, 'save'],
  [/\b(tax(es)?|loans?|emi|bank|interest|debt)\b/, 'bank'],
  [/\b(work|office|business)\b/, 'work'],
  [/\b(salary|income|wages|bonus|freelance|pay)\b/, 'income'],
]

export function categoryIcon(name: string | null | undefined): IconName {
  const text = (name ?? '').toLowerCase()
  for (const [pattern, icon] of BY_NAME) if (pattern.test(text)) return icon
  return 'category'
}

/** An entry's icon: its category's, or what kind of move it is when it has none. */
export function entryIcon(kind: Transaction['kind'], category: string | undefined): IconName {
  if (kind === 'payment' || kind === 'transfer') return 'transfer'
  if (category) return categoryIcon(category)
  return kind === 'income' ? 'income' : kind === 'refund' ? 'refund' : 'category'
}
