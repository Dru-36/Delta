# 8. Ask

Ask answers plain questions about the owner's data ("How was my week?", "Do I spend more on days I don't train?"). It is Arc's "Ask Arc", ported and extended to every area of Delta. **Every figure is counted on the phone.** Google's Gemini is optional: with the owner's own free key it reads questions the phone can't, and explains an answer when asked. It never sees an entry, a note or anything about a private habit.

## Where it lives

- **Phones:** the **Ask** button sits beside the tab bar as a rounded square, so it covers no content, restyled by each look (`.ask-btn` in each look's CSS under `src/themes/`). It opens the Ask sheet. Press and hold shows its name.
- **Computers:** `/` opens Ask anywhere, except while typing or with Ctrl, Cmd or Alt held.
- **Settings › Ask** (`/settings/ask`): paste, test, replace or remove the key, choose the model, and a short "What is sent to Google".
- The sheet shows suggested questions grouped by area (the group for the current tab first), then this session's questions and answers. Nothing is stored: reloading the app forgets the conversation.

## How a question is answered

```mermaid
flowchart LR
  Q["Question"] --> P["parse.ts<br/>on the phone"]
  P -->|intent| R["run.ts → answers/*<br/>counted on the phone"]
  P -->|can't read it| K{"Gemini key?"}
  K -->|no| N["Says it needs the key"]
  K -->|yes, not a private habit| G["Gemini reads it<br/>from names only"] --> C["cleanIntent<br/>checks names, kinds, dates"] --> R
  R --> A["Answer card<br/>figures · source · honesty lines"]
  A -->|Think it through| T["Gemini explains the facts<br/>(totals only)"] --> GU["Number guard"]
```

1. **The phone reads the question** (`src/features/ask/parse.ts`): plain words, the owner's names (categories, labels, everyday words such as "petrol" or "Swiggy", habits, goals, gyms) and period words (this or last week or month, a month name, last N days). Most questions stop here, with no network at all.
2. **Gemini reads it only when the phone can't**, a key is saved and the question doesn't name a private habit. It returns an intent, which `cleanIntent` checks: known kinds only, the owner's own names only, real dates that don't end after today.
3. **The phone counts the answer** (`run.ts`, `answers/`), reusing `src/life` (ledger, labels, habit metrics, miss buckets, day rules, goal pace) and Delta's domain code (volume, PRs, weigh-ins). Data comes from `askData.ts`, read once from Dexie while the sheet is open.
4. **Think it through**, only when pressed: Gemini gets the answer's facts and explains them in up to three sentences with up to three follow-up questions. Any sentence stating a number the phone didn't compute is removed (a number passes if it is within 1% of a fact, a count of 12 or less, or a year).

Every answer card shows its figures, a **source line** ("From 18 entries · 1–19 Dec"), honesty lines (sample sizes, "A pattern, not proof", "Few days, so this is thin"), a link to the screen that holds the numbers, and a **via line**: "Answered on this device · no AI used", "Question read by Gemini from your names only · figures counted on this device", "Figures by Delta · reasoning by Gemini", or "Answered on this device · nothing about Quiet Time was sent".

## What you can ask

| Area                       | Intents                                                                                                                                                                                                                                                                                                                                                                                                                          | Example                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Money (from Arc)           | `money_total` (category, label, everyday word, avoidable, why over plan), `money_compare`, `money_top` (biggest, or what made a month expensive), `money_search` (a word in the notes), `money_weekends` (weekends against weekdays), `money_tag` (everything with a tag, of all time unless a period is named; by category, a word or avoidable; two tags side by side), `cards_debt`, `savings_target`, `afford`, `nights_out` | "Why did I go over on Food this month?", "What do nights out cost me?", "What did biryani cost me this month?", "How much did I spend on Portugal?" |
| Habits and days (from Arc) | `habit_one`, `habits_all`, `days`, `miss_reasons`, `miss_after`                                                                                                                                                                                                                                                                                                                                                                  | "Why did I miss Gym this month?", "What usually comes with a night out?"                                                                           |
| Week or month (extended)   | `review`: habits, money, training, health and food in one card                                                                                                                                                                                                                                                                                                                                                                   | "How was my week?", "Review my month"                                                                                                              |
| Training                   | `training` (workouts, volume, records, by gym), `training_skips` (trained days by weekday, planned days from routines, rest days left out)                                                                                                                                                                                                                                                                                       | "Which days do I skip training?"                                                                                                                   |
| Health (Fitbit)            | `health`: sleep, steps, heart (resting heart rate, HRV, breathing as stored in `health_day`), against the period before                                                                                                                                                                                                                                                                                                          | "How did I sleep this week?"                                                                                                                       |
| Food                       | `food`: calories and protein from the food log against Settings › Daily goals                                                                                                                                                                                                                                                                                                                                                    | "Am I hitting my protein this week?"                                                                                                               |
| Body                       | `body`: weight change and rate from weigh-ins, body fat from the scale                                                                                                                                                                                                                                                                                                                                                           | "How is my weight trending?"                                                                                                                       |
| Goals and plan             | `goals` (percent against the straight-line pace), `plan` (blocks and non-negotiables done)                                                                                                                                                                                                                                                                                                                                       | "How are my goals going?"                                                                                                                          |
| Across areas               | `compare_days`: a measure (spend, sleep that night, steps, calories, won, misses) on one kind of day (trained, did a habit, won, after 7 h sleep, night out) against the rest                                                                                                                                                                                                                                                    | "Do I spend more on days I don't train?", "How does sleep affect my won days?"                                                                     |

Arc's **what-if cuts** ("What if I cut Restaurants by 30%?") and its "Stands out" prompts are not ported; savings and afford questions are answered from average monthly saving without suggested cuts.

## Privacy: what is sent to Google

Nothing, for any question the phone can read. Otherwise, exactly (`payload.ts`):

| Step               | Sent                                                                                                                                                                            | Never sent                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reading a question | The question, today's date, names: expense categories with their labels, income categories, habits that aren't private, goals, gyms; the fixed list of miss buckets and reasons | Amounts, entries, notes, accounts, balances, private habits                                                                                                        |
| Think it through   | The question, today's date, the answer's tag, and its **facts**: labelled totals, averages and counts, counted again with private habits removed (`withoutPrivate`)             | Rows, entry notes, merchants, habit-log and miss notes, account and card names, balances, a goal's target or current amount (goals send percentages only), the key |

Per answer kind, the facts are: money totals by category and label, avoidable and over-plan amounts, entry counts (biggest entries send amounts by category only, never the note; a word search sends its totals and counts, and the word only as you typed it in the question; cards send nothing); habit due, done and missed counts and miss counts by bucket and reason (misses closed without a reason counted apart as "Not said"); days won and lost and runs; nights-out and day-comparison averages with day counts; training workouts, volume, sets, records, minutes; health averages (asleep minutes, efficiency, deep, REM, steps, active zone minutes, resting heart rate, HRV, breathing) for the period and the one before; food averages and days at goal; weight and body fat change; goal percentages; plan blocks done.

**Money tags** are matched on the phone only: their names are never in the list sent to Gemini, and a tag's facts are its totals by category without its name. (A question you type yourself is sent as typed when you press Think it through.)

**Private habits** (Arc's `private` flag, imported into Delta) never reach Gemini: a question naming one is answered on the phone with no Gemini call at all, names sent to Gemini leave them out, facts are counted without them, and a last check (`leaksPrivate`) refuses any payload that still names one. Tests in `payload.test.ts` build every payload from data full of distinctive notes, merchants, card names and a private habit and assert none of it, nor the key, appears.

## The key and the model

- The owner's free key from Google AI Studio, entered in Settings › Ask. Saving sends one tiny test question first; only a key that works is saved.
- The key and the model are stored **only in this device's localStorage** (`delta:askKey`, `delta:askModel`), never in a synced table or `life_settings` (`settingsToRow` strips `askKey` and `askModels`), never in an export (exports read the synced tables only), never logged. Remove key deletes both.
- Calls go straight from the browser to `generativelanguage.googleapis.com` with the key in the `x-goog-api-key` header, never the URL, `credentials: 'omit'`. No server, no Worker route, nothing to pay for: keep the Google project without billing and the worst case is the day's free allowance running out.
- Default model **`gemini-3.5-flash-lite`**, the newest stable Flash-Lite on the free tier (December 2026); Settings also offers `gemini-3.1-flash-lite` and `gemini-3.8-flash`. A 429 reads "Gemini's free limit is used up for now", offline reads "You're offline, so this was answered on this device only"; the figures always stay.

## Tests

- `parse.test.ts`: periods, amounts and every question type.
- `answers.test.ts`: every answer builder against `askFixtures.ts`.
- `payload.test.ts`: what is sent, private habits, the intent and number guards.
- `gemini.test.ts`: key in header, 429 and 403, the key stored on the device only, the `/` shortcut.
- `tests/e2e/ask.spec.ts`: no key (and no request to Google), a mocked Gemini via `page.route`, quota and offline, and the Roadwork and Chase looks. The real API is never called.
