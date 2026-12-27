/**
 * Shared TypeScript types for the Finance module
 * ----------------------------------------------
 * Money is stored as integer paise (₹1 = 100 paise). Screens convert for forms.
 */
import type { DayOff } from '../../data/dayOff'
import type { SpendWhy, WithWhom } from './spendWhy'

/**
 * Supported money account kinds. "receivable" is shown to users as "Owed to me":
 * a person who owes the owner money (its balance is what they owe).
 */
export type AccountType = 'cash' | 'bank' | 'credit_card' | 'receivable'

/** How a category's spending is grouped on Overview, Insights and the daily line. */
export type CategoryGroup = 'essentials' | 'family' | 'lifestyle' | 'regret' | 'commitments'

/** Ordered groups with their display labels. */
export const CATEGORY_GROUPS: { id: CategoryGroup; label: string }[] = [
  { id: 'essentials', label: 'Essentials' },
  { id: 'family', label: 'Family' },
  { id: 'lifestyle', label: 'Lifestyle' },
  { id: 'regret', label: 'Regret' },
  { id: 'commitments', label: 'Commitments' },
]

/**
 * One place your money lives: wallet cash, a bank account, or a credit card.
 * Credit cards also store limit and due date so we can warn about bills.
 */
export interface Account {
  id?: string
  name: string
  type: AccountType
  /**
   * Starting figure in paise, before any logged activity.
   * Cash/bank: what you had. Card: what you already owed.
   */
  openingBalance: number
  /**
   * Display-only derived figure (opening + postings). Not written to synced rows.
   */
  balance: number
  archivedAt?: string
  sample?: boolean
  /** Credit limit in paise (credit_card only). */
  creditLimit: number | null
  /** Day of the month when the card bill is typically due (1–28). */
  dueDayOfMonth: number | null
  /** Day of the month the card's statement is generated, closing a billing cycle (1–31; credit_card only). */
  statementDayOfMonth?: number | null
  /** When the person is due to pay back (ISO date; receivable only). */
  dueBack?: string | null
  notes: string
  createdAt: string
}

/**
 * A spending bucket such as Groceries or Rent.
 * monthlyBudget is the default plan (paise) copied into months that have no row yet.
 */
export interface Category {
  id?: string
  name: string
  monthlyBudget: number
  color: string
  createdAt: string
  sample?: boolean
  /** Missing = expense. */
  kind?: 'expense' | 'income'
  /** Missing = "lifestyle". */
  group?: CategoryGroup
  /** Missing = month. For "year", monthlyBudget holds the YEARLY amount. */
  period?: 'month' | 'year'
  /** Unspent plan from last month carries into this one (month period only). */
  rollover?: boolean
  /** Income categories only: counts as earnings. Missing = true. */
  earnings?: boolean
  /** Tracked apart from spending (Loan EMI, Investments, Money lent): never in spent totals or the avoidable figure. */
  apart?: boolean
  /** A recurring cost shown under Every month (subscriptions, house bills, EMI). */
  everyMonth?: boolean
}

/** Explicit plan for one category in one calendar month (amounts in paise). */
export interface BudgetMonth {
  id?: string
  categoryId: string
  year: number
  monthIndex: number
  amount: number
  sample?: boolean
}

/**
 * A single money movement. Payments are two-sided:
 * accountId = cash/bank the money left, counterpartAccountId = card that was paid.
 */
export interface Transaction {
  id?: string
  date: string
  /** Positive amount in paise. Direction comes from `kind`. */
  amount: number
  kind: 'expense' | 'income' | 'payment' | 'transfer' | 'refund'
  /**
   * expense/income/refund: the account touched. payment/transfer: the source
   * (money left it). A refund ("Money back") may land on any account incl. a card.
   */
  accountId: string
  /**
   * payment: the credit card whose outstanding should fall.
   * transfer: the destination (never a card). Null otherwise.
   */
  counterpartAccountId: string | null
  categoryId: string | null
  note: string
  recurring?: boolean
  /** Label names, case-preserved, deduped case-insensitively. */
  labels?: string[]
  /**
   * A "balance fix": moves the balance like a normal expense/income but is
   * excluded from every spend/income/insight total. Expense or income only.
   */
  adjustment?: boolean
  /** Set when the entry came from a bank alert in the capture inbox: that alert's id. */
  captureId?: string
  /**
   * Spends only: why the money was spent (see spendWhy.ts). Required for every new spend
   * from 6 Dec 2026 and always picked by the owner; entries saved before have none.
   */
  why?: SpendWhy
  /** Spends only, optional: who it was spent with. */
  withWhom?: WithWhom
  /** Set by the spending map update: where this entry was before it moved, for undo. */
  preMap?: { categoryId: string | null; labels?: string[] }
  createdAt: string
  updatedAt?: string
  sample?: boolean
}

export interface AppSettings {
  id?: string
  currency: 'INR'
  hasSeededDemoData: boolean
  /** No longer read: every due habit always decides the day. Kept so old rows still type-check. */
  dayWinRequireHabits?: boolean
  reviewStartHour?: number
  morningReminderHour?: number
  eveningReminderHour?: number
  /** Planner timeline window, local hours (default 6 to 23). */
  dayStartHour?: number
  dayEndHour?: number
  /** Rest days, vacations and other days off, with the habits each one pauses (see dayOff.ts). */
  dayOffs?: DayOff[]
  /** One sentence the owner writes, stating their standard. */
  creed?: string
  /** The chosen look (a ThemeId from src/themes); synced, so every device matches. Unset = Livery. */
  theme?: string
  /** Delta's look, one of LOOKS in src/themes/types.ts ('lab' by default). Kept apart from Arc's `theme`. */
  look?: string
  /** Quote ids the owner starred (★ save) in the inspiration layer. */
  savedQuotes?: string[]
  /** Which day-verdict rule past days were last scored by (see VERDICT_RULE_VERSION). Unset = 1. */
  verdictRule?: number
  /** The owner's Apps Script capture inbox, as one link with its secret token (see public/arc-inbox.txt). */
  captureUrl?: string
  /** Alert ids the owner skipped in the capture inbox (newest kept). */
  captureDismissed?: string[]
  /** Learned from confirmations: "bank|card-or-account|last digits" → account id. */
  captureAccounts?: Record<string, string>
  /** The owner's label registry. A label with a categoryId belongs to that category; `group` is only on old rows. */
  moneyLabels?: MoneyLabel[]
  /** Tags that cut across categories: a trip, a wedding (tags.ts). */
  moneyTags?: MoneyTag[]
  /** Set when the one-time labels v2 update ran (oneTimeUpdates.ts). */
  labelsV2At?: string
  /** Set when the one-time habit reasons v1 update ran (oneTimeUpdates.ts). */
  habitReasonsV1At?: string
  /** Set when the one-time review misses v1 update ran (oneTimeUpdates.ts). */
  reviewMissesV1At?: string
  /** When the old exact-reason misses were moved to the bucket list (once, synced). */
  missBucketsV1At?: string
  /** Set when the one-time spending map v1 update ran (oneTimeUpdates.ts). */
  spendingMapV1At?: string
  /** Set when the owner undid the spending map: it does not run again. */
  spendingMapUndoneAt?: string
  /** What the spending map changed, so "Undo the new categories" can put it back. */
  spendingMapUndo?: SpendingMapUndo
  /** Loans the owner is paying off (see loans.ts). */
  loans?: Loan[]
  /** Gemini API key for Ask Arc. Private synced settings only; never exported or logged. */
  askKey?: string
  /** Model ids chosen when the key was saved. */
  askModels?: { lite: string; flash: string }
  /** Reasoning (Gemini Flash) on Ask answers. Unset = on. Sends totals only; off = no reasoner at all. */
  askReasoning?: boolean
  /** Last tally of each bank or cash account against the owner's bank app, by account id (see insights/balancesOverview.ts). */
  balanceTallies?: Record<string, BalanceTally>
}

/** One saved tally: what the bank app said, what Arc showed, and when. */
export interface BalanceTally {
  /** Paise. */
  bankPaise: number
  /** Paise. */
  arcPaise: number
  /** ISO time it was saved. */
  at: string
}

/** One registry label. */
/** The state the spending map update replaced, saved in settings for undo. */
export interface SpendingMapUndo {
  at: string
  /** Each existing category as it was, by id. */
  categories: Array<{
    id: string
    name: string
    color: string
    group?: CategoryGroup
    apart?: boolean
    everyMonth?: boolean
  }>
  moneyLabels: MoneyLabel[]
  /** Ids of the categories the update created. */
  created: string[]
}

export interface MoneyTag {
  name: string
  /** First and last ISO dates, both or neither: everyday payments in them carry the tag. */
  from?: string
  to?: string
  createdAt: string
}

export interface MoneyLabel {
  name: string
  categoryId?: string | null
  group?: CategoryGroup
  /** No longer offered when logging; entries that carry it keep it and still count. */
  retired?: boolean
}

/**
 * A loan: how much is left as of a date, reduced by later expense entries in
 * `categoryId` (and carrying `label`, if set).
 */
export interface Loan {
  id: string
  name: string
  /** Paise still owed on `asOf`. */
  leftPaise: number
  /** ISO date the amount was entered. */
  asOf: string
  emiPaise?: number | null
  categoryId: string
  label?: string | null
}
