# 6. Domain logic

Every number Delta shows comes from pure functions in [`src/domain/`](../src/domain/) (and, for the habits, goals, plan and money merged from Arc, [`src/life/data`](../src/life/data) and [`src/life/features`](../src/life/features)), each with unit tests. None of them touch React or the database, and none of their results are stored. Change a formula and all history follows.

Tunable constants live in two files: [`src/domain/config.ts`](../src/domain/config.ts) (training, streak, sync) and [`src/domain/health/config.ts`](../src/domain/health/config.ts) (health scoring). Change a number there, not inline.

## Dates

[`dates.ts`](../src/domain/dates.ts). A day is a local calendar date string, `YYYY-MM-DD` (`LocalDate`). `toLocalDate()` and `addDays()` are the most-used functions in the codebase. A workout belongs to the date it *started*. A health row's date is the night that ended that morning.

## Training

### Volume and working sets
[`volume.ts`](../src/domain/workout/volume.ts), [`sets.ts`](../src/domain/workout/sets.ts)
- Set volume = kg × reps. Warm-ups count zero. Bodyweight sets count only added load (assisted sets count zero). Cardio has no volume.
- A **working set** is a completed, non-warm-up set. It's the unit for "sets per muscle" and the heat map.

### Estimated one-rep max
[`e1rm.ts`](../src/domain/workout/e1rm.ts)

```
e1RM = weight × (1 + reps / 30)        Epley, only for 1–12 reps
```

### Records
[`prs.ts`](../src/domain/workout/prs.ts)

| Tracking type | Records |
|---|---|
| Weight and reps | Heaviest weight, Best est. 1RM, Most reps at weight, Best set volume |
| Bodyweight | Most reps, Heaviest added weight |
| Cardio | Longest distance, Longest duration |

`prTimeline()` walks an exercise's completed sets in the order they were done. Warm-ups never count. A record only breaks when there was an earlier value to beat, so nothing is flagged in an exercise's first session; that session sets the baseline.

### Gyms
[`ops.ts`](../src/features/workout/ops.ts) `gymKey`, `lastPerformance`, `recentPerformances`. Everything that compares one workout with another stays within the workout's gym: Previous and one-tap fill, progression targets, stall and deload hints, the set types of an exercise added mid-workout, records, the finish summary's comparison and the exercise screen's records, charts and history. Workouts without a gym form their own group. The first time an exercise is done at a gym it has no last time there, and nothing from another gym stands in. Volume, muscles worked, workouts per week, History's weekly totals and the streak count every gym together.

### Previous values
[`previousValues.ts`](../src/domain/workout/previousValues.ts). Each set row shows the same set number from the most recent session that contained the exercise, whatever routine it came from. Warm-ups match warm-ups; working sets match working sets.

### Progression
[`progression.ts`](../src/domain/workout/progression.ts), [`overload.ts`](../src/domain/workout/overload.ts), [`effort.ts`](../src/domain/workout/effort.ts). `nextSession()` gives each set a target to beat and one sentence on why.

| Rule | Logic | Config |
|---|---|---|
| Double (default; the only rule for bodyweight and cardio) | Reps climb by one each session up to the top of the range. When every working set hits the top, weight goes up one step and reps reset to the bottom. Without a routine range: 8–12. | `OVERLOAD` |
| Linear | Same reps each session. Hit them on every set and weight goes up one step; miss one and it stays. | `KEYPAD.weightStepKg` = 2.5 |
| Off | Targets are last time's values. | — |
| Effort bonus | If every working set reached the top of the range with 3 or more reps in reserve, the next weight goes up two steps instead of one. | `EFFORT` |

### Stall and deload
[`stall.ts`](../src/domain/workout/stall.ts). A lift has stalled when the best e1RM of its last 3 sessions hasn't beaten the best of the 3 before, while you're still lifting at 95% or more of that weight. The suggested deload is 90% of the last working weight. Config `STALL`.

### Plates and warm-ups
[`plates.ts`](../src/domain/workout/plates.ts), [`warmups.ts`](../src/domain/workout/warmups.ts), [`gym.ts`](../src/domain/workout/gym.ts)
- **Plates per side:** greedy from the heaviest plate your gym has (Settings › Gym; default bar 20 kg, plates 25, 20, 15, 10, 5, 2.5, 1.25).
- **Warm-ups, barbell:** empty bar × 10, then 40% × 5, 60% × 3, 80% × 2 of the working weight. **Other equipment:** 50% × 8, 75% × 4. Weights round down to the 2.5 kg step.

### Finish summary
[`summary.ts`](../src/domain/workout/summary.ts)
- **Comparable session:** a routine session compares with the last run of the same routine. A session without a routine compares with the latest earlier one sharing at least half the exercises of whichever of the two has more.
- **Level:** a change within 3% reads as level. Volume up is "better"; down is shown muted, never alarming.

### Muscles worked
[`MuscleMap.tsx`](../src/components/MuscleMap.tsx), [`muscleMapShade.ts`](../src/components/muscleMapShade.ts). Working sets per muscle, with each secondary muscle credited half a set (`MUSCLES.secondaryWeight`). Shading steps: 0, 1–4, 5–9, 10+.

## Streak

[`streak.ts`](../src/domain/streak.ts), config `STREAK`.

| Day status | When | Keeps the streak |
|---|---|---|
| Trained | A finished Delta workout started that day, or a visible Fitbit workout of 20+ active minutes not matched to a Delta session | Yes |
| Day off | A [day off](#days-off) that pauses training | Stepped over: neither adds nor breaks, and uses no freeze |
| Rest | An older rest mark, or one added to a closed day; at most 2 per Monday–Sunday week | Yes |
| Freeze | One of the first 2 missed days of the calendar month (they don't carry over) | Yes |
| Missed | None of the above, and the day is over | No |
| Open | Today, not yet trained or rested | Doesn't break it until midnight |

The **current streak** is the run of kept days ending today (if kept) or yesterday. The **best streak** is the longest run over all history. Both count back through all existing data. Once habits are tracked, Today's top bar shows the [won-day run](#won-days-and-the-run) in place of this streak.

## Body

### Trend weight
[`src/domain/body/maintenance.ts`](../src/domain/body/maintenance.ts), [`weighIns.ts`](../src/domain/body/weighIns.ts)

```
trend_t = trend_(t−1) + 0.1 × (weight_t − trend_(t−1))
```

An exponentially weighted moving average starting at the first weigh-in. A day without a weigh-in carries the trend forward. A typed weigh-in wins over a Fitbit scale reading for the same day.

### Measurements
[`measurements.ts`](../src/domain/body/measurements.ts): latest value per site and change over a range.

### Body fat
[`bodyFat.ts`](../src/domain/body/bodyFat.ts). The latest `health_day.body_fat_pct` on or within 30 days before the date. Its change compares with the latest reading 25–35 days before that one; without one, no change is shown. A fall is "better" (`text-beat`); a rise is muted.

### Adaptive maintenance (dormant)
Still in `maintenance.ts` with its tests, unused since food left Delta: Mifflin-St Jeor × activity factor as a start, then every week, `maintenance += clamp(0.5 × (measured − maintenance), −150, +150)`, where measured expenditure = average intake − (trend change × 7,700 / 21) over the last 21 days. Requires 14 complete food days and 10 weigh-ins. Full spec in the PRD, Technical decision 4.

## Health scores

Entry point: `scoreDay()` and `scoreTrend()` in [`src/domain/health/index.ts`](../src/domain/health/index.ts). Same rows in, same scores out. Ported from Pulse with the fixes from Pulse's own evidence reviews; credits in `NOTICE`.

### Personal baselines
[`baselines.ts`](../src/domain/health/baselines.ts). Each signal (HRV on a log scale, resting HR, breathing rate, skin temperature, SpO₂) gets a centre and spread from a winsorised exponentially weighted average:
- Half-life 14 nights for the centre, 21 for the spread. Values are clipped to centre ± 3 spreads; once settled, anything beyond 5 spreads is rejected.
- Usable after 4 accepted nights, trusted after 14. Faster adaptation for the first 8 nights.
- Three rejections in a row on the same side re-seed the baseline at the new level, so a real change (new medication, altitude) isn't fought forever.
- Each signal has a minimum spread, so a very stable signal doesn't turn tiny wobbles into big scores. σ = 1.253 × spread.

### Recovery (0–100%)
[`recovery.ts`](../src/domain/health/recovery.ts)
1. Each term is a z-score against its baseline: HRV (higher is better), resting HR and breathing (lower is better), sleep performance ((perf − 0.80) / 0.12), skin temperature (costs points only above 1σ of warming).
2. Weighted sum: **HRV 55%, resting HR 20%, sleep 15%, breathing 5%, skin temperature 5%**. Missing terms drop out and the rest renormalise.
3. `Recovery = 100 / (1 + e^(−1.6 × (Z + 0.2)))`, so an ordinary night (Z = 0) scores about 58.
4. Bands: **red below 34, yellow below 67, green from 67.** A word and the number always accompany the colour.
5. "Calibrating" until 7 accepted HRV nights.
6. **Drivers:** each term's contribution is the score minus the score with that term at baseline ("HRV below your usual: −11").

### Sleep (0–100%)
[`sleep.ts`](../src/domain/health/sleep.ts), [`sleepRegularity.ts`](../src/domain/health/sleepRegularity.ts), [`sleepPlanner.ts`](../src/domain/health/sleepPlanner.ts), [`sleepTimeline.ts`](../src/domain/health/sleepTimeline.ts)
- **Performance** = hours asleep ÷ need (at most 100%) × quality, so a sound but short night still scores low. Quality = efficiency 40%, restorative sleep (deep + REM, aiming for half of sleep) 40%, consistency 20%. Restorative drops out on nights without stages; consistency without a regularity score.
- **Sleep need:** your setting in Settings › Profile, otherwise personal from the last 28 nights (after 7), with a floor by age (9 h under 18, 8 h adult, 7.5 h from 65) and a cap of 9.5 h.
- **Sleep debt** = max(0, 0.8 × yesterday's debt + need − slept), over 14 nights; below 10 minutes clears.
- **Regularity:** the Sleep Regularity Index over 7 noon-to-noon days, needing 5 with sleep.
- **Planner:** tonight's bedtime for 100%, 85% and 70% of need, from your usual wake time and efficiency (14 nights), adding 0.05 h per strain point above your 28-day mean and repaying 20% of debt (at most 60 minutes).

### Strain (0–21)
[`strain.ts`](../src/domain/health/strain.ts), [`strainTarget.ts`](../src/domain/health/strainTarget.ts)
- From Google's daily minutes in each heart-rate zone, not the minute stream. Each zone's minutes are weighted by the average Edwards weight of its band: light 0, moderate 0.5, vigorous 2.8, peak ≈ 4.67. That's TRIMP.
- `Strain = 21 × ln(TRIMP + 1) / ln(7201)`: a full day in the top zone would be 21.
- **Target band:** the mean strain of your active days (strain 4 or more) in the last 28, times a multiplier by today's Recovery (green 1.0–1.25, yellow 0.8–1.0, red 0.5–0.75), kept within 4–19 and at least 2 wide. With fewer than 5 active days it averages every day. Before 14 days of strain: green 14–18, yellow 10–14, red 6–10. If the last 7 days' load is over 1.3× the previous 21's, the band is capped.

### Health Monitor
[`healthMonitor.ts`](../src/domain/health/healthMonitor.ts). Five vitals (resting HR, HRV, breathing, SpO₂, skin temperature) are each in range or out. Range: Google's personal range where it gives one, otherwise baseline ± 2σ. SpO₂ below 95% is low whatever the range.

### Fitness level
[`fitnessLevel.ts`](../src/domain/health/fitnessLevel.ts), [`vo2Estimate.ts`](../src/domain/health/vo2Estimate.ts)
- The newest VO₂ max within a year (stale after 90 days), placed in FRIEND registry percentiles for your age and sex: poor below 20th, fair, good from 40th, excellent from 60th, superior from 80th.
- **Without a measured VO₂ max** (the Fitbit Air has no GPS, so Google only measures one after a phone-tracked run): `VO₂ ≈ 15.3 × HRmax / HRrest` (Uth 2004), with `HRmax = 208 − 0.7 × age` (Tanaka 2001) and HRrest the median of the last 7 days. Labelled as an estimate.

### Pulse Age
[`healthspan.ts`](../src/domain/health/healthspan.ts), [`pulseAgeWeeks.ts`](../src/domain/health/pulseAgeWeeks.ts). An estimated age from resting HR, sleep hours, sleep regularity, steps, weekly moderate and vigorous zone minutes, weekly strength-training minutes, lean mass (from weight and body fat), and VO₂ max (weight 0.5, since resting HR is already a term). Each is compared with a reference value as a hazard ratio on a Gompertz curve (risk doubles every 8 years), clamped to ±15 years. Needs 20 days and 5 terms over 180 days. **Pace of ageing** compares the last 30 days.

### Coach line and Tonight
[`coach.ts`](../src/domain/health/coach.ts), [`tonight.ts`](../src/domain/health/tonight.ts). Before 18:00 (`EVENING_HOUR`), one sentence for Today from Recovery and the Strain target, for example "Recovered. Aim for 10–13 strain; go for the top set." From 18:00, the bedtime for 100% of tonight's need; when sleep debt is 10 minutes or more the sentence says it pays some back. The card also shows the debt (or "None · Fully paid back"), its change against Monday's debt (under 5 minutes reads as "Same"; not shown on a Monday) and the 85% bedtime.

### Activity
[`activity.ts`](../src/domain/health/activity.ts), config `ACTIVITY`.
- **Goal:** `profile.steps_goal` when it's within 1,000–100,000, otherwise 10,000. Met at exactly the goal.
- **Usual:** the mean steps of up to 30 days before the date that have steps (the date itself excluded), rounded to 100. Needs 7 such days.
- **Zone minutes:** Active Zone Minutes summed from Monday through the date, against 150 a week.
- **Week chart:** Monday to Sunday of the date's week; days after today are empty.

## Food on Today

[`food.ts`](../src/domain/health/food.ts) `foodDay`. From the day's Fitbit food log (calories, protein, carbs, fat), the profile's daily goals and calories burned so far:
- **Calories:** eaten, what's left (never below 0) or how far over, and the bar's share capped at 100%. State is "nothing" (nothing logged), "under" or "over"; with no calorie goal it is never "over".
- **Macros:** one row per macro that has a goal. With no macro goals at all, each logged macro shows on its own without a bar. A goal of 0 or less counts as none.
- **Burned line:** eaten against calories burned so far ("under" or "over", "for now" on today).
- **Evening protein hint:** today, from 18:00, when something is logged, a protein goal is set, at least 20 g of protein is left and calories remain.

## Energy

[`src/domain/health/energy.ts`](../src/domain/health/energy.ts)
- **Eaten:** the Fitbit food log for the day. **Burned:** Google's total calories. **Balance** = eaten − burned (negative is a deficit). Today is partial.
- **Burned split:** resting = total − active; workouts = that day's Fitbit workout calories; other = active − workouts.
- **Week check:** over days with at least 1,000 kcal logged and burned data (5 needed), the summed balance ÷ 7,700 gives an implied weight change. Compared with the trend weight change over the same span: within 0.2 kg they "agree"; otherwise the screen says which way Fitbit's burned estimate looks off and the daily calorie gap (rounded to 50) that would close it.

## Won days and the run

[`dayRules.ts`](../src/life/data/dayRules.ts), [`habitMetrics.ts`](../src/life/features/habits/habitMetrics.ts). Habits alone decide a day. Money, written lines and the review itself never do.

- **Due:** a daily or certain-days habit is due on its days. A times-a-week or times-a-month habit is due only on days you placed it on the plan. A paused habit (below) doesn't count.
- **Verdict:** **won** when every due habit is done. **Lost** when any isn't. A day with nothing due is **unscored**: no verdict, and the run carries on past it. A whole day set aside is **paused**, the same.
- **When it is stamped:** the verdict is re-scored on every change (`rescoredVerdict`). It turns won the moment the last due habit is done (even on a day already closed as lost). Short of that:
  - An auto habit that settled as missed (1 AM, below) loses the day at once, with the reason "auto habit missed". Nothing can win it now.
  - A day you reviewed is lost, unless all that is left is auto habits still waiting on data.
  - A day you didn't review stays pending while it is in grace, so a day you're still logging never breaks the run.
  - A manual habit never decided loses the day only when the 4-day grace ends, stamped at 1 AM (it was 4 AM before 19 Dec 2026).
- **Grace:** a finished day stays open for **4 days** (`GRACE_DAYS`). Habits can be logged for today and any open day. After that the verdict is decided from what was logged.
- **The run** (`wonRun`): consecutive won days ending today, or yesterday while today has no verdict. Paused, unscored and pending days are stepped over; a lost day, or a finished day with no verdict past its grace, ends it. The best run uses the same rules.
- **Habit streaks** ([`habitMetrics.ts`](../src/life/features/habits/habitMetrics.ts), [`habitFocus.ts`](../src/features/habits/habitFocus.ts)): a habit's **current streak** counts done due days back from today; days it isn't due are stepped over, and so is today while it is open, or a due day still in grace that isn't logged or marked missed (a *held* day). The first not-done day that isn't held ends it. The **best** is the longest run on the same rules. `streakRuns()` lists every run, oldest first, for the habit page: its last run equals the current streak and its largest equals the best. The card's "X of 30" and ring count done days in the last 30 (`FOCUS_DAYS`). The heatmap shows 16 weeks (`HEAT_WEEKS`), Monday first. Milestones are 7, 21, 30, 66 and 100 days; a streak of 3 or more that matches the best is shown as a personal best.
- **The review hour** (`reviewStartHour`, default 20) opens the **review window**, which lasts `REVIEW_WINDOW_HOURS` = 3 (20:00 to 23:00, `reviewWindowOpen()`). It decides when Today offers Review and when reminders go out. It doesn't change any verdict.

## Days off

[`dayOff.ts`](../src/life/data/dayOff.ts) (rules), [`dayOffs.ts`](../src/life/services/dayOffs.ts) (writes), [`startingPauses.ts`](../src/features/dayoff/startingPauses.ts) (what each reason starts with).

A day off is a reason, a first day, a last day (or none) and the habits it pauses. It is kept in the synced settings; each paused habit's day is a `habit_log` with `excused`, so streaks, verdicts, auto-ticks and reminders treat it like any habit set aside.

| Starts paused | Rest | Vacation | Sick | Injury | Festival or event |
|---|---|---|---|---|---|
| Training and steps | yes | yes | yes | yes | yes |
| Food | yes | yes | yes | no | yes |
| Learning | no | yes | yes | no | no |
| The day's routine (phone times, waking) | no | yes | no | no | yes |
| Anything else (sleep, calm, money…) | no | no | no | no | no |

Which group a habit is in comes from what ticks it, else its icon or name.

- **Marking** (`applyDayOffs`) runs before every scoring and auto-tick pass, for each day up to today, so days the app wasn't opened on hold too. A habit already done stays done.
- **Verdict:** only what still counts decides the day. A day lost only because of a habit now paused is decided again, within the 4 open days. When every habit is paused, the day is paused whole and not scored.
- **Streaks:** a paused day neither adds nor breaks, for the habit and for the workout streak.
- **Overlaps:** a new day off takes the place of an old one on its dates. Another reason partway through (sick on a vacation) keeps the first on either side.
- **Rest limit:** 2 days a Monday–Sunday week. A rest day you then trained on doesn't use it. Other reasons have no limit.
- **Undo** puts back every log and day the change touched, a miss or a verdict included.

## Daily review and settling

[`dayRules.ts`](../src/life/data/dayRules.ts), [`autoFacts.ts`](../src/life/services/autoFacts.ts), [`reviewView.ts`](../src/features/review/reviewView.ts).

- **Settling:** `SETTLE_HOUR` = 1. A finished day settles at 1 AM local the next morning (`settleInstant()`, `isSettled()`). Its auto habits become final then.
- **Auto habit, three states:** met (ticked), waiting, or missed. Short of its rule at settling, it is missed.
- **Which data settles:** a workout or no-spend habit settles from local data. A Fitbit part (sleep, steps, protein) counts as settled only if the day's Fitbit data was fetched after 1 AM; until then it is waiting, so a half-synced evening count never loses the day. With no Fitbit value at all it keeps waiting until the grace window ends.
- **Phone times** ([`phoneTimes.ts`](../src/life/services/phoneTimes.ts)): one message each morning carries that morning's first unlock and the last use the night before, so a day with this habit settles the next morning, not at 1 AM. Until then it is waiting; with no message it waits until the grace window ends. A first unlock before `upBy` settles as missed at 1 AM.
- **Phone use** ([`phoneUse.ts`](../src/life/services/phoneUse.ts), [`phoneView.ts`](../src/features/phone/phoneView.ts)): the Phone card's sessions. The phone's day runs from 04:00 to 04:00. A list can arrive twice, so sessions are merged, not added. First use and phone down come from the morning message when there is one, so the card and the habit agree. A day is finished once the phone has reported after it ended. "Usual" is the average of the full days among the 14 before (at least 3), up to the same time of day while the day is still going; the day collecting began never counts.
- **Several parts:** `autoMet()` is false as soon as one part is false, true only when all are true, otherwise unknown (waiting).
- **Review groups** (`reviewView.ts`): **Needs you** (manual habits to decide), **Still syncing** (auto habits waiting), **Settled** (auto habits final, met or missed) and **Done**.
- **Badge:** the Habits tab and the app icon show the count that needs you, while a day has something to decide.
- **Reminder schedule** (`schedule.ts`): for today, if not reviewed and something needs deciding, "Review is open" at the review hour and "30 minutes left" at the window's end less 30 minutes (22:30); the same pair, in generic words, for the next 4 days; and "<day> closes tonight" at 20:00 on an earlier open day's last grace night. Names are listed (up to 3) only for habits that may leave the device; private habits are never named.

## Auto-ticks

[`autoTicks.ts`](../src/life/services/autoTicks.ts). A boolean habit's `auto` names a source, or several in `and` (read with `autoParts()`); `autoMet()` says true, false or null (no data yet) for a date. With several sources every one must be met.

| Source | Met when | Unknown (null) when |
|---|---|---|
| `workout` | A workout finished that local date | No workout yet (it is never "not met") |
| `sleep` | Minutes asleep ≥ `hours` × 60 (default 7) | The night isn't synced yet |
| `steps` | Steps ≥ the habit's `goal`, else the profile steps goal (10,000) | No steps yet |
| `protein` | Protein ≥ the habit's `goal`, else the profile protein goal | No food log, or no goal at all |
| `phone_times` | No unlock from 04:00 until `upBy` (default 08:30; a first unlock any time after it is fine) **and** last use that night by `downBy` (default 23:00; a time before noon means after midnight) | Either time hasn't arrived and neither is broken |
| `no_spend` | None of the chosen categories has an expense that day | No categories chosen |

Rules:
- Only today and the 4 days in grace are looked at.
- A habit with several sources ticks only when all are met; it is missed at 1 AM if any is short.
- A tap always wins: a log with `set_by = 'user'` is never touched. A paused habit's day, or marked missed in the review, is left alone.
- Met writes a tick with `set_by = 'auto'`, only if the habit is due that day. Data may tick a day late (Fitbit syncing the next morning) and may win a day already closed as lost.
- Only `no_spend` unticks: when an expense lands after the tick, and only while the day hasn't been reviewed.
- Idempotent: nothing is written when the log already says the same.

## Goal pace

[`goalPace.ts`](../src/life/features/goals/goalPace.ts), [`goalMetrics.ts`](../src/life/features/goals/goalMetrics.ts), [`goals.ts`](../src/life/services/goals.ts).

**Progress (0–100%):**
- Target goal: current ÷ target, capped at 100. A goal linked to an account reads the account's balance (the ledger's, not a stored number).
- Debt goal (linked to a credit card): the target is the debt when the goal was made, and what has been paid off counts.
- Milestone goal: milestones done ÷ milestones.
- Habit goal: the average completion rate of its linked habits from the goal's start to today (or its deadline).

**Pace:** expected % = days since the goal was made ÷ days from then to its deadline, as a straight line from 0 to 100.

| Status | When |
|---|---|
| Behind | Progress is more than 5 points under expected (`PACE_BAND`) |
| Ahead | More than 5 points over |
| On pace | Within 5 points either side |
| No deadline | No pace shown |

A goal under 7 days old (`PACE_GRACE_DAYS`) is never behind. A deadline on or before the start counts as 100% expected. Today's Goals card lists only goals that are behind.

## Safe to spend

[`ledger.ts`](../src/life/features/finance/ledger.ts), [`dayRules.ts`](../src/life/data/dayRules.ts) `safeToSpendToday`, [`todayLine.ts`](../src/life/features/finance/insights/todayLine.ts). All money is whole paise.

- **Balance** of an account = opening balance plus every posting on it (expenses and payments out, income and refunds in, transfers both sides). It is never stored.
- **Daily-line spend:** expenses less money back, excluding **commitments** (rent, EMIs, investing: fixed bills, not daily spending) and balance fixes.
- **The line:** (this month's budget for non-commitment categories − daily-line spend before today) ÷ days left in the month, counting today, rounded down. If the day was planned with a line, that line is kept for the day.
- **Safe to spend today** = the line − today's daily-line spend, never below 0. Over the line, Today says by how much instead.
- The month card compares the share of budget used with the share of the month gone to word the pace.

## Sorting payments

[`sorter.ts`](../src/life/features/finance/capture/sorter.ts), [`inbox.ts`](../src/life/features/finance/capture/inbox.ts), [`moneyCapture.ts`](../src/life/services/moneyCapture.ts). On the phone, with no AI. First match wins:

1. **The same place before:** its last 3 payments (or fewer) all went to one category → that one. If they disagree, ask.
2. **Everyday words** in the name ("petrol", "pharmacy", "biryani") → that category.
3. Otherwise ask, offering three categories: where it went before, then where payments of about this size go.

- **Everyday categories (12):** Food, Groceries, Healthy food & supplements, Alcohol, Transport, House bills, Subscriptions, Family, Health & self-care, Fun, Shopping, Trips. Each also answers to the older names it replaces, so a ledger still on the longer list works too. Loan EMI, Investments, Money lent and Not logged stay as categories but are not offered among the everyday ones.
- **Files itself** only when it is a payment with a certain category and a certain account, no entry looks like the same payment, no alert for the same amount came within 10 minutes, and it isn't a card bill. Alerts older than 14 days always wait.
- **Another currency:** an alert that gives only a foreign amount is never read as rupees. It waits, showing the bank's text; when the bank also gives the rupee amount, that is used.
- **Never twice:** the entry's id is made from its alert, so two devices make one entry. Nothing is filed until this device has pulled the ledger, or if any row for that alert exists, deleted ones included. The entry is stamped with the time of the payment, so any change made on another device wins the sync.
- **Avoidable** is stored as the `Unnecessary` label. Tapped before a payment is filed, it is kept on that device until then.
- **Night out** counts Alcohol, Entertainment and Going out. Under Fun, only a film, concert, party or bar in the note or labels counts.

## Tags

[`tags.ts`](../src/life/features/finance/tags.ts), [`moneyTags.ts`](../src/life/services/moneyTags.ts). A tag has a name (24 characters, unlike any category) and optionally a first and last day. Tags live in the settings row (`moneyTags`).

- **By its dates:** every payment from the first day to the last carries the tag, except House bills, Subscriptions, categories tracked apart (loans, investments, money lent) and entries that repeat every month. This is worked out when read, never written, so changing the dates changes the payments at once.
- **By hand:** a tap wins over the dates. Only a difference from the dates is stored, among the entry's labels: `#Portugal` for on, `-#Portugal` for off. These marks never show as labels, stay when the category changes, follow a rename, and are not copied when a monthly entry repeats.
- **What can carry one:** payments and money back (by hand only; it lowers the total). Never income, transfers, card payments or balance fixes.
- **A day away** is what was paid on the tag's days over the number of days, or the days so far while it is on.
- Budgets, safe to spend and category totals ignore tags.

## The Record scorecard

[`recordScore.ts`](../src/life/services/recordScore.ts), [`record.ts`](../src/life/services/record.ts).

- **Ranges:** Week (since Sunday), Month (since the 1st), Year (since 1 Jan) and All time, each ending today. The **previous period** is the same stretch one period earlier (the same number of days into it). All time has no comparison.
- **Six tiles:** Won days (won of scored; paused and open days left out), Workouts (finished sessions), Sleep (average, with change in minutes), Weight, Spent (expenses less money back, lower is better) and Steps (average).
- **Weekly review:** about the last whole Sunday to Saturday week. Saving it writes one `life_review` row whose id comes from the kind and the week's Sunday, so it's the same row on every device.
- **Why days were lost:** counts each miss once under its main reason (older misses may carry up to 2 more). Misses closed without a reason are counted as "Not said", apart from both real reasons and the older reason lists, so the rows add up to the misses.

### Miss reasons

[`missBuckets.ts`](../src/life/data/missBuckets.ts), [`missGuess.ts`](../src/life/features/home/missGuess.ts), [`nightOut.ts`](../src/life/features/finance/nightOut.ts).

- **Shape:** a miss is a `DayMiss` in the day's `misses` jsonb: `reason` is the bucket, `detail` the reason. The review saves one reason, the same on every habit missed that evening. A miss with no reason is `{ reason: 'unsaid' }` with no detail: no schema change, and older code that doesn't know it skips it rather than miscounting it.
- **The guess,** first match wins: under 6 h asleep the night before (exactly 6 h or 0 minutes don't count) → Slept badly; night-out spending in Money the evening before (shared with Ask) → Night out; the usual reason across tonight's missed habits, once there are at least 2 past reasons → that one; otherwise none.
- **Chips:** the guess, the picked reason, then the most-used main reasons of the last 90 days, topped up to 6 with Slept badly, Worked late, Tired or low, Night out, Away from home and Didn't feel like it.

### Why it slipped

[`missInsight.ts`](../src/features/habits/missInsight.ts). For one habit and one month; patterns need 3 or more misses.
- **Short nights:** 2 or more misses, and at least half, after under 6 h asleep. "0 misses after 7 hours or more" is added only with it, with at least 4 such days and no miss on any.
- **Weekdays:** one or two weekdays holding at least 60% of misses, each with 2 or more.
- **Night out:** 2 or more misses, and at least 40%, after a night out in Money.
- **The headline** ("Mostly short nights.") comes from the strongest pattern, else from a reason given on more than half the misses; hidden under 2 misses. **Try next month** appears only with a pattern and is tied to it.
- **Report card and year in pixels** ([`recordView.ts`](../src/features/record/recordView.ts)): the headline's qualifier is "your best week (month) in N" only when at least two earlier periods had scored days, else the change on last period, else "every scored day won". Sparklines cover six periods, the current one only up to today, and are drawn only with at least two logged points that aren't all zero. The pixel grid has one column per week, Monday at the top; "best run" counts inside the range shown, "now N in a row" is the current run (`bestWonRun`, `wonRun`). A change of zero is not shown.
