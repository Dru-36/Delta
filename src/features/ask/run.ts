/** Ask: an intent to its answer, computed on this device. */
import type { AskData } from './askData'
import type { Answer, Intent } from './askTypes'
import { body, food, goals, health, plan, training, trainingSkips } from './answers/areas'
import { unknownAnswer } from './answers/common'
import { compareDays, review } from './answers/cross'
import { daysAnswer, habitOne, habitsAll, missAfter, missReasons } from './answers/habits'
import {
  cardsDebt,
  moneyCompare,
  moneySearch,
  moneyTag,
  moneyTop,
  moneyTotal,
  moneyWeekends,
  nightsOut,
  savingsTarget,
} from './answers/money'

export function runIntent(intent: Intent, data: AskData, today: string): Answer {
  switch (intent.kind) {
    case 'money_total':
      return moneyTotal(intent, data, today)
    case 'money_compare':
      return moneyCompare(intent, data, today)
    case 'money_top':
      return moneyTop(intent, data, today)
    case 'money_search':
      return moneySearch(intent, data, today)
    case 'money_weekends':
      return moneyWeekends(intent, data, today)
    case 'money_tag':
      return moneyTag(intent, data, today)
    case 'cards_debt':
      return cardsDebt(data)
    case 'savings_target':
    case 'afford':
      return savingsTarget(intent, data, today)
    case 'habit_one':
      return habitOne(intent, data, today)
    case 'habits_all':
      return habitsAll(intent, data, today)
    case 'days':
      return daysAnswer(intent, data, today)
    case 'miss_reasons':
      return missReasons(intent, data, today)
    case 'miss_after':
      return missAfter(intent, data, today)
    case 'review':
      return review(intent, data, today)
    case 'nights_out':
      return nightsOut(intent, data, today)
    case 'goals':
      return goals(intent, data)
    case 'training':
      return training(intent, data, today)
    case 'training_skips':
      return trainingSkips(intent, data, today)
    case 'health':
      return health(intent, data, today)
    case 'food':
      return food(intent, data, today)
    case 'body':
      return body(intent, data, today)
    case 'plan':
      return plan(intent, data, today)
    case 'compare_days':
      return compareDays(intent, data, today)
    case 'unknown':
      return unknownAnswer(intent.reason)
  }
}
