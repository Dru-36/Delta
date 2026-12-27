/**
 * Ask: question → intent → answer, all counted on this device.
 *
 * 1. The device reads the question (parse.ts). Most questions stop here: no network, no AI.
 * 2. Only when it can't, and there is a key, Gemini reads the question from the owner's names
 *    (never amounts) into an intent, which is checked before use. A question that names a private
 *    habit never goes to Gemini.
 * 3. The device counts the answer (run.ts).
 * 4. "Think it through", on request only: Gemini gets the answer's facts (totals, counted without
 *    private habits) and explains them; any sentence with a number the device didn't compute is cut.
 */
import type { AskData } from './askData'
import type { Answer, Intent } from './askTypes'
import { namesFromData } from './names'
import { parseQuestion } from './parse'
import {
  buildPlanPayload,
  buildReasonPayload,
  cleanIntent,
  cleanReasoning,
  sharedLine,
  type Payload,
  type Reasoning,
} from './payload'
import {
  deviceNote,
  intentPrivateHabit,
  leaksPrivate,
  privateMention,
  privateNames,
  withoutPrivate,
} from './privacy'
import { runIntent } from './run'

/** Sends one payload to the model; Gemini in the app, a fake in tests. */
export type Generate = (payload: Payload, temperature?: number) => Promise<unknown>

export type Via = 'device' | 'gemini'

export interface AskResult {
  id: number
  question: string
  intent: Intent
  answer: Answer
  /** Who read the question: the device, or Gemini (from names only). */
  via: Via
  /** Why Gemini wasn't used, or the private-habit line. */
  note?: string
  privateHabit?: string
  /** A key exists and there are facts to reason about. */
  canReason: boolean
  reasoning?: (Reasoning & { shared: string }) | { error: string }
}

export const NEEDS_KEY =
  'I couldn’t work that out on this device. Questions like this need your free Gemini key (Settings › Ask), which only reads the question, never your figures.'
export const HELP =
  'Try naming a category, habit or area with a period, like “Food last month”, “How was my week?” or “Sleep this week”.'

let nextId = 1

export async function askQuestion(
  question: string,
  data: AskData,
  today: string,
  generate?: Generate,
): Promise<AskResult> {
  const hidden = privateNames(data)
  const mention = privateMention(question, hidden)
  let intent = parseQuestion(question, namesFromData(data, true), today)
  let via: Via = 'device'
  let note: string | undefined

  if (!intent) {
    if (mention)
      intent = { kind: 'unknown', reason: `I couldn’t work that out on this device. ${HELP}` }
    else if (!generate) intent = { kind: 'unknown', reason: NEEDS_KEY }
    else {
      const payload = buildPlanPayload(question, today, namesFromData(data, false))
      if (leaksPrivate(payload, hidden)) intent = { kind: 'unknown', reason: HELP }
      else
        try {
          intent = cleanIntent(await generate(payload, 0), namesFromData(data, false), today)
          via = 'gemini'
        } catch (e) {
          note = e instanceof Error ? e.message : String(e)
          intent = { kind: 'unknown', reason: `I couldn’t work that out on this device. ${HELP}` }
        }
    }
  }

  let answer: Answer
  try {
    answer = runIntent(intent, data, today)
  } catch {
    intent = { kind: 'unknown', reason: 'Something went wrong while counting that.' }
    answer = runIntent(intent, data, today)
  }
  const privateHabit = mention ?? intentPrivateHabit(intent, hidden) ?? undefined
  if (privateHabit) note = deviceNote(privateHabit)
  return {
    id: nextId++,
    question,
    intent,
    answer,
    via,
    ...(note ? { note } : {}),
    ...(privateHabit ? { privateHabit } : {}),
    canReason:
      Boolean(generate) && !privateHabit && answer.kind !== 'unknown' && answer.facts.length > 0,
  }
}

/** The facts that may be sent for an answer: counted again with private habits left out. */
export function reasoningFacts(result: AskResult, data: AskData, today: string) {
  const hidden = privateNames(data)
  const clean = hidden.length
    ? runIntent(result.intent, withoutPrivate(data), today)
    : result.answer
  return { answer: clean, leftOut: hidden.length > 0 && clean !== result.answer }
}

/** "Think it through": Gemini explains the facts. Returns the result with `reasoning` set. */
export async function thinkItThrough(
  result: AskResult,
  data: AskData,
  today: string,
  generate: Generate,
): Promise<AskResult> {
  if (result.privateHabit)
    return {
      ...result,
      canReason: false,
      reasoning: { error: 'Nothing about a private habit leaves this device.' },
    }
  const { answer, leftOut } = reasoningFacts(result, data, today)
  const payload = buildReasonPayload(result.question, today, answer)
  if (leaksPrivate(payload, privateNames(data)))
    return { ...result, reasoning: { error: 'Nothing about a private habit leaves this device.' } }
  try {
    const clean = cleanReasoning(await generate(payload, 0.3), answer.facts)
    if (!clean)
      return { ...result, reasoning: { error: 'Gemini’s reasoning could not be used. Try again.' } }
    return { ...result, reasoning: { ...clean, shared: sharedLine(answer, leftOut) } }
  } catch (e) {
    return { ...result, reasoning: { error: e instanceof Error ? e.message : String(e) } }
  }
}
