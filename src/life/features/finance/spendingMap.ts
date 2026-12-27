/**
 * The spending map: 18 categories, each with its labels.
 * Every thing bought has one home; no label repeats a category's words; food and alcohol
 * are separate. A spend is category → label → Avoidable? (no why, no with whom).
 *
 * `apart` categories are tracked apart from spending (never in "spent" totals or the
 * avoidable figure). `everyMonth` categories are the recurring costs shown under Every month.
 * `group` keeps the existing daily-line rule: "commitments" stays off the daily spend line.
 */
import type { CategoryGroup } from './types'

export interface MapCategory {
  name: string
  labels: string[]
  apart?: boolean
  everyMonth?: boolean
  group?: CategoryGroup
  /** The current category this one keeps the id (and plan) of, when it is a rename. */
  renamedFrom?: string
  color: string
}

export const SPENDING_MAP: MapCategory[] = [
  {
    name: 'Food',
    labels: ['Restaurants', 'Delivery', 'Office meals', 'Cafés & snacks'],
    renamedFrom: 'Food & Drinks',
    color: '#E0703A',
  },
  { name: 'Alcohol', labels: ['Bars & clubs', 'With a meal'], color: '#B5476B' },
  {
    name: 'Groceries & supplies',
    labels: ['Staples & fresh', 'Snacks', 'Household supplies', 'Errands'],
    renamedFrom: 'Groceries & Home',
    color: '#5E9C6B',
  },
  {
    name: 'House bills',
    labels: ['Electricity', 'Water & gas', 'Maintenance', 'Rent'],
    everyMonth: true,
    group: 'commitments',
    color: '#6B7FA8',
  },
  {
    name: 'Family',
    labels: ['Parents', 'Grandparents', 'Siblings', 'Relatives'],
    renamedFrom: 'Family',
    color: '#8B5CF6',
  },
  {
    name: 'Gifts & occasions',
    labels: ['Gifts', 'Festivals', 'Weddings & functions'],
    color: '#D4A62A',
  },
  {
    name: 'Transport',
    labels: ['Fuel', 'Cabs & autos', 'Vehicle upkeep'],
    renamedFrom: 'Transport',
    color: '#8FA39A',
  },
  {
    name: 'Subscriptions & memberships',
    labels: ['Streaming & sports passes', 'Apps & software', 'Gym'],
    renamedFrom: 'Subscriptions',
    everyMonth: true,
    group: 'commitments',
    color: '#9A988F',
  },
  {
    name: 'Self-care',
    labels: ['Grooming', 'Healthy food & supplements', 'Medicine'],
    renamedFrom: 'Health & Fitness',
    color: '#3FA7A0',
  },
  {
    name: 'Clothes & shoes',
    labels: ['Clothes', 'Shoes'],
    renamedFrom: 'Shopping',
    color: '#C46FB0',
  },
  { name: 'Gadgets', labels: ['Devices & accessories'], color: '#5B8DEF' },
  {
    name: 'Trips',
    labels: ['Stays', 'Tickets', 'On the road'],
    renamedFrom: 'Trips',
    color: '#2F9ED8',
  },
  {
    name: 'Hobbies & sports',
    labels: ['Gaming', 'Sports'],
    renamedFrom: 'Hobbies & Sports',
    color: '#7BB241',
  },
  {
    name: 'Entertainment',
    labels: ['Movies', 'Parties & events'],
    renamedFrom: 'Going out',
    color: '#D9468F',
  },
  { name: 'Not logged', labels: ['Tally gap'], renamedFrom: 'Untracked', color: '#87A797' },
  {
    name: 'Loan EMI',
    labels: ['Repayment'],
    renamedFrom: 'Commitments',
    apart: true,
    everyMonth: true,
    group: 'commitments',
    color: '#66877A',
  },
  {
    name: 'Investments',
    labels: ['SIPs & funds'],
    apart: true,
    group: 'commitments',
    color: '#4C9F70',
  },
  {
    name: 'Money lent',
    labels: ['Friend'],
    renamedFrom: 'Money lent',
    apart: true,
    color: '#A08C6A',
  },
]

/**
 * Where each current (category, label) moves. "" = no label. Labels other than the
 * Unnecessary (Avoidable) marker are replaced; the marker is kept.
 */
export const ENTRY_MOVES: Record<string, [category: string, label: string]> = {
  'Food & Drinks|Eating out': ['Food', 'Restaurants'],
  'Food & Drinks|Dinner out': ['Food', 'Restaurants'],
  'Food & Drinks|': ['Food', 'Restaurants'],
  'Food & Drinks|Office lunch': ['Food', 'Office meals'],
  'Food & Drinks|Ordered in': ['Food', 'Delivery'],
  'Food & Drinks|Desserts & coffee': ['Food', 'Cafés & snacks'],
  'Food & Drinks|Café & desserts': ['Food', 'Cafés & snacks'],
  'Food & Drinks|Street food': ['Food', 'Cafés & snacks'],
  'Food & Drinks|Healthy meals': ['Self-care', 'Healthy food & supplements'],
  'Food & Drinks|Drinks': ['Alcohol', 'With a meal'],
  'Going out|Bars & pubs': ['Alcohol', 'Bars & clubs'],
  'Going out|Movies': ['Entertainment', 'Movies'],
  'Going out|Parties & farewells': ['Entertainment', 'Parties & events'],
  'Going out|Commute': ['Transport', 'Cabs & autos'],
  'Going out|': ['Entertainment', ''],
  'Groceries & Home|Quick commerce': ['Groceries & supplies', 'Staples & fresh'],
  'Groceries & Home|Local store': ['Groceries & supplies', 'Staples & fresh'],
  'Groceries & Home|Staples & fresh': ['Groceries & supplies', 'Staples & fresh'],
  'Groceries & Home|Snacks & treats': ['Groceries & supplies', 'Snacks'],
  'Groceries & Home|Household': ['Groceries & supplies', 'Household supplies'],
  'Groceries & Home|Courier & errands': ['Groceries & supplies', 'Errands'],
  'Groceries & Home|': ['Groceries & supplies', ''],
  'Shopping|Clothes': ['Clothes & shoes', 'Clothes'],
  'Shopping|Gadgets': ['Gadgets', 'Devices & accessories'],
  'Shopping|Jewellery & gifts': ['Gifts & occasions', 'Gifts'],
  'Shopping|': ['Clothes & shoes', ''],
  'Health & Fitness|Gym': ['Subscriptions & memberships', 'Gym'],
  'Health & Fitness|Pharmacy': ['Self-care', 'Medicine'],
  'Health & Fitness|': ['Self-care', ''],
  'Subscriptions|Apps': ['Subscriptions & memberships', 'Apps & software'],
  'Subscriptions|Sports & streaming': ['Subscriptions & memberships', 'Streaming & sports passes'],
  'Subscriptions|': ['Subscriptions & memberships', ''],
  'Transport|Auto & cab': ['Transport', 'Cabs & autos'],
  'Transport|Shuttle': ['Transport', 'Cabs & autos'],
  'Transport|Fuel': ['Transport', 'Fuel'],
  'Transport|': ['Transport', ''],
  'Commitments|Loan EMI': ['Loan EMI', 'Repayment'],
  'Commitments|Investment': ['Investments', 'SIPs & funds'],
  'Commitments|': ['Loan EMI', ''],
  'Untracked|Reconciliation': ['Not logged', 'Tally gap'],
  'Untracked|Unaccounted': ['Not logged', 'Tally gap'],
  'Untracked|': ['Not logged', 'Tally gap'],
  'Hobbies & Sports|Gaming': ['Hobbies & sports', 'Gaming'],
  'Hobbies & Sports|Sports': ['Hobbies & sports', 'Sports'],
  'Hobbies & Sports|': ['Hobbies & sports', 'Sports'],
  'Trips|On the road': ['Trips', 'On the road'],
  'Trips|Stays': ['Trips', 'Stays'],
  'Trips|': ['Trips', ''],
  'Family|Parents': ['Family', 'Parents'],
  'Family|Grandparents': ['Family', 'Grandparents'],
  'Family|Siblings': ['Family', 'Siblings'],
  'Family|Relatives': ['Family', 'Relatives'],
  'Family|': ['Family', ''],
  'Money lent|Friend': ['Money lent', 'Friend'],
  'Money lent|': ['Money lent', ''],
}

/**
 * Everyday words Ask Arc maps to the map's categories and labels, checked after category names
 * and before label names. Keys are lowercase words or phrases.
 */
export const EVERYDAY_WORDS: Record<string, { category: string; label?: string }> = {
  alcohol: { category: 'Alcohol' },
  booze: { category: 'Alcohol' },
  beer: { category: 'Alcohol' },
  beers: { category: 'Alcohol' },
  drinks: { category: 'Alcohol' },
  drinking: { category: 'Alcohol' },
  bar: { category: 'Alcohol', label: 'Bars & clubs' },
  bars: { category: 'Alcohol', label: 'Bars & clubs' },
  pub: { category: 'Alcohol', label: 'Bars & clubs' },
  pubs: { category: 'Alcohol', label: 'Bars & clubs' },
  'eating out': { category: 'Food' },
  'dining out': { category: 'Food', label: 'Restaurants' },
  restaurant: { category: 'Food', label: 'Restaurants' },
  restaurants: { category: 'Food', label: 'Restaurants' },
  'food delivery': { category: 'Food', label: 'Delivery' },
  swiggy: { category: 'Food', label: 'Delivery' },
  zomato: { category: 'Food', label: 'Delivery' },
  'ordering in': { category: 'Food', label: 'Delivery' },
  lunch: { category: 'Food' },
  coffee: { category: 'Food', label: 'Cafés & snacks' },
  cafe: { category: 'Food', label: 'Cafés & snacks' },
  café: { category: 'Food', label: 'Cafés & snacks' },
  groceries: { category: 'Groceries & supplies' },
  grocery: { category: 'Groceries & supplies' },
  instamart: { category: 'Groceries & supplies' },
  blinkit: { category: 'Groceries & supplies' },
  zepto: { category: 'Groceries & supplies' },
  electricity: { category: 'House bills', label: 'Electricity' },
  rent: { category: 'House bills', label: 'Rent' },
  petrol: { category: 'Transport', label: 'Fuel' },
  fuel: { category: 'Transport', label: 'Fuel' },
  uber: { category: 'Transport', label: 'Cabs & autos' },
  ola: { category: 'Transport', label: 'Cabs & autos' },
  rapido: { category: 'Transport', label: 'Cabs & autos' },
  cab: { category: 'Transport', label: 'Cabs & autos' },
  cabs: { category: 'Transport', label: 'Cabs & autos' },
  auto: { category: 'Transport', label: 'Cabs & autos' },
  netflix: { category: 'Subscriptions & memberships', label: 'Streaming & sports passes' },
  prime: { category: 'Subscriptions & memberships', label: 'Streaming & sports passes' },
  hotstar: { category: 'Subscriptions & memberships', label: 'Streaming & sports passes' },
  streaming: { category: 'Subscriptions & memberships', label: 'Streaming & sports passes' },
  chatgpt: { category: 'Subscriptions & memberships', label: 'Apps & software' },
  subscriptions: { category: 'Subscriptions & memberships' },
  gym: { category: 'Subscriptions & memberships', label: 'Gym' },
  haircut: { category: 'Self-care', label: 'Grooming' },
  salon: { category: 'Self-care', label: 'Grooming' },
  medicine: { category: 'Self-care', label: 'Medicine' },
  medicines: { category: 'Self-care', label: 'Medicine' },
  clothes: { category: 'Clothes & shoes' },
  shopping: { category: 'Clothes & shoes' },
  movies: { category: 'Entertainment', label: 'Movies' },
  emi: { category: 'Loan EMI' },
  sip: { category: 'Investments' },
  sips: { category: 'Investments' },
}

const norm = (s: string) => s.trim().toLowerCase()

export function mapCategory(name: string): MapCategory | undefined {
  return SPENDING_MAP.find((c) => norm(c.name) === norm(name))
}

/** Names of categories tracked apart from spending. */
export const APART_CATEGORIES = SPENDING_MAP.filter((c) => c.apart).map((c) => c.name)

/** Where an entry with this (category name, label) moves; undefined = leave it alone. */
export function moveFor(
  categoryName: string,
  label: string | null | undefined,
): [string, string] | undefined {
  return ENTRY_MOVES[`${categoryName}|${label ?? ''}`]
}
