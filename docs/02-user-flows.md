# 2. User flows

## Navigation map

Five tabs sit in a floating dock at the bottom, as icons only (press and hold shows a tab's name): **Today**, **Habits**, **Train** (`/workout`), **Money** and **Record**, with **Ask** beside them. Settings opens from Today's top bar. A pushed screen keeps the tab it came from highlighted: `/progress`, `/review` and `/record` light Record, and Health and Body screens opened from Progress keep Record lit. The Habits tab has three segments, Habits, Goals and Plan (`/habits?tab=goals` and `?tab=plan`). Routes are defined in [`src/app/router.tsx`](../src/app/router.tsx).

```mermaid
flowchart TD
  Today["Today /"] --> Settings["Settings /settings"]
  Today --> Recovery["Recovery /health/recovery"]
  Today --> Sleep["Sleep /health/sleep"]
  Today --> Strain["Strain /health/strain"]
  Today --> Monitor["Health Monitor /health/monitor"]
  Today --> Energy["Energy /health/energy"]
  Today --> Body["Body /body/weight"]
  Today --> Session
  Settings --> Deleted["Recently deleted /settings/deleted"]

  Today --> Habits["Habits /habits (Habits, Goals, Plan)"]
  Today --> Review["Evening review /review/:date"]
  Habits --> Review
  Today --> Money["Money /money/*"]
  Record["Record /record"] --> Review
  Record --> Progress
  Record --> Money
  Record --> History

  Workout["Train /workout"] --> Routine["Routine editor /workout/routines/:id"]
  Workout --> Library["Exercises /workout/exercises"]
  Library --> ExDetail["Exercise /workout/exercises/:id"]
  Library --> ExForm["New or edit exercise"]
  Workout --> History["History /workout/history"]
  History --> Detail["Session detail /workout/history/:id"]
  History --> Fitbit["Fitbit workout /workout/fitbit/:id"]
  Detail --> Summary
  Detail --> Edit["Edit session /workout/history/:id/edit"]
  Workout --> Session["Live session /workout/session"]
  Routine --> Session
  Session --> Summary["Finish summary /workout/history/:id/summary"]

  Progress["Progress /progress"] --> Age["Pulse Age /health/age"]
  Progress --> ExDetail
```

`/food` and anything under it redirect to Today. They're left over from the removed food module.

Money's own routes sit under `/money`: `add` (one line) and `add/full` (every field), `transactions` and `transactions/:id`, `accounts`, `accounts/new` and `accounts/:id`, `budgets`, `budgets/new` and `budgets/:id`, `inbox` (payments to sort), `tags/new`, `tag/:tag` with `/edit` and `/earlier`, and `settings` (bank SMS).

Things that float above every screen:
- **Resume bar** (cobalt, above the dock) while a workout is running, with elapsed time. Tapping it returns to the session.
- **Undo toast** for 7 seconds after anything reversible: a delete, a rest day, a cleared value.
- **Sync indicator:** synced, syncing, or the number of changes waiting.

## Flow 1: Opening the app

```mermaid
sequenceDiagram
  participant U as You
  participant A as App
  participant L as Local DB (IndexedDB)
  participant S as Supabase
  participant W as Worker
  U->>A: Tap the icon
  A->>A: The mark assembles (0.9 s, over the live screen)
  A->>A: Restore cached user (works offline)
  A->>A: Start auto-ticks (see Flow 12)
  A->>L: Seed exercise library if empty
  A->>S: Sync: push outbox, then pull changes
  A->>W: Fetch missing health days
  W-->>A: Daily Fitbit data
  A->>L: Save health rows (queued for sync)
  A->>U: Today
```

- **First time:** the sign-in screen offers Google only. Signing in with any account other than the owner's signs you straight back out with "This app is private to its owner."
- **Offline:** the last signed-in user is cached, so the app opens signed in. Everything reads from the phone. Sync and health fetch wait for a connection.
- **Local-only mode:** a build without Supabase settings skips sign-in entirely and stores everything on the device. Rows made this way move to your account on first real sign-in.

## Flow 2: The daily check on Today

Today has no title. Its top bar shows who you are and which day it is, with the streak flame and count. Once habits are tracked, the won-day run chip takes the flame's place. Lab's type follows one scale (11, 13, 15, 17, 22, 30 and 44 px). Your body and One number lay Today out their own way (below); Roadwork and The Chase keep this order and draw it their own way. Top to bottom:

1. **Three rings:** Sleep (% of your sleep need), Recovery (0–100%, coloured by band, "Calibrating · 3 of 7 nights" at first) and Strain (0–21, with today's target band). Tap one for its screen.
2. **Health Monitor pill:** a small "5 of 5 vitals in range" link under the rings.
3. **Day tile** (today only): a compact verdict, won, lost or still open, with the habits left and how many are done. Tapping it opens a sheet with the day's habits. From the review hour (20:00) to 23:00 it carries a **Review · N need you** button; any finished day still open in grace is listed under **Finish open days**. With no habits it says "Track habits to win days" and links to Habits. A day is won the moment its last due habit is ticked.
4. **Food:** the Fitbit food log against your daily goals: calories eaten with what's left (or how far over), then protein, carbs and fat as aligned rows against theirs, and calories burned so far with how far under or over you are. After 18:00, if protein is still short, a hint says how much is left within the remaining calories. Tapping it opens Energy. With no goals set it shows intake only and a link to set them.
5. **Activity:** steps against your daily goal (10,000 unless set in Settings › Profile) and your 30-day usual; Active Zone Minutes this week against 150; a Monday–Sunday bar chart of steps with the goal line. Met days fill cobalt (lime in dark). Shows "Updated HH:MM" for today. Hidden until Fitbit has sent steps.
   - **Phone** (under Activity, once the phone sends its use: [setup](09-auto-capture.md)): first use, unlocks and screen time over a line of the day, with the time of the last update. Its arrow opens a dark pop-up: the day on a 24-hour clock, first use, phone down, screen time and longest break against your set times and your usual, then two weeks of first and last use, unlocks a day and one sentence. The arrows by the date step through days. Phone down says "Not yet" until the night is over.
6. **Day tip:** before 18:00, one sentence from Recovery and Strain, for example "Recovered. Aim for 10–13 strain; go for the top set." From 18:00 it becomes **Tonight**: tonight's bedtime in one sentence, then two wells: **Sleep debt** (with its change since Monday) and **Bedtime** (with the time for 85%). It links to Sleep.
7. **Game cards** (Roadwork and Chase looks only, today only): the look's quote and challenge cards, and its rank card further down. Each also opens Today with its own header (Roadwork a belt, The Chase a scoreboard), and The Chase shows the three readings as plates instead of rings.
8. **Plan card** (today only, hidden with no blocks): the block under way with its time left, and the next block (one tied to a habit says what it closes). Full day opens the plan.
9. **Money card** (today only, once an account and a spending category exist): **Safe to spend today** as the big number (or "Over today's line by"), spent today, the month's pace bar with what's left, and "N payments to sort" when some are waiting. Open goes to Money.
10. **Training:** the week strip (trained days filled, rest days dashed, today outlined), today's workouts (yours and Fitbit's), then **Start a workout**, which opens a sheet of your routines grouped by gym plus Empty workout, and **Rest or time off** ([Flow 11a](#flow-11a-rest-or-time-off)).
11. **Goals card** (today only, hidden with no goals): only goals that are behind, each with its bar and pace label, then one line for the rest. All opens the Goals segment.
12. **Weight**, beside Goals (full width with no goals). It adds **body fat** from a Fitbit-linked scale when there's a reading in the last 30 days, with its change over about a month.

**Your body:** a figure holds the five readings (sleep, recovery, food, strain, steps). Tap a tag or a part of the body to see its details under it; the week strip and Start a workout are under Strain. Below come today's habits with their ticks and what is left, the day tip, the plan, money, goals and weight.

**One number:** five full screens, swiped up: Sleep, Recovery and Strain; the habits left to win, each a button; food; work (steps, zone minutes, training); life (safe to spend, goals, weight). An earlier day leaves out what only today has.

Actions:
- **Pull down** to refresh health data. "Updated 21:42" shows when it last worked; "Couldn't update · Retry" when it didn't.
- **Switch day** from the top bar to view or edit any past day. A future day says "That day has not happened yet."
- **Rest or time off** (when you haven't trained) opens the time-off sheet for that day, on today or any of the last 4 days. A day already closed offers **Mark as rest day** instead, for the workout streak only.

## Flow 3: Logging a workout

**Gyms.** If you train at more than one gym, add them in Settings › Gyms. A routine has a home gym, and a workout from it starts there; starting without a routine asks "Where are you training?" when you have two or more. A gym chip under the workout's title switches it. Everything that compares with last time (Previous, targets, stall hints, records, the finish summary) uses only workouts at the same gym, so 35 kg on one gym's machine is never measured against 45 kg on another's. The first time you do an exercise at a gym, Previous is blank and a note says so.

```mermaid
flowchart LR
  A[Today or Train] -->|Start routine / Start empty| B[Live session]
  B --> C{For each set}
  C -->|Tap tick on empty row| D[Fills last time's values, marks done]
  C -->|Tap kg or reps| E[Keypad: type or ±2.5 kg / ±1 rep]
  E --> D
  D -->|Record?| F[Lime record banner]
  D --> C
  B -->|Finish| G[Unticked sets dropped]
  G --> H[Finish summary]
  H -->|Routine changed| I[Update the routine? card]
  H -->|Done| J[Today]
  B -->|Discard| K[Workout discarded, Undo]
```

**The Train home** ([`WorkoutScreen.tsx`](../src/features/workout/WorkoutScreen.tsx)) has underlined **Routines**, **History** and **Exercises** tabs. Routines is a dashboard: a Resume card while a workout runs, this week's volume with its change on last week, six weeks of volume as bars, tiles for sessions, streak and records, working sets per muscle this week, then the routines (by gym) with a play button each.

**On the session screen** ([`SessionScreen.tsx`](../src/features/workout/SessionScreen.tsx)), full screen with no dock:
- The header shows the routine name, elapsed time, "9 of 22 sets · 3,240 kg", and one **Finish**. A **✕** menu holds Back to Train and Discard.
- The exercises run down a **timeline**: each one (a superset is one block) is done, current or next, and only the current one is open; tap another to open it.
- A volume bar compares this session's volume with last time's.
- Each exercise card shows a "Last" line, the coach sentence (the targets to beat and why), then a grid of Set, Previous, kg, Reps and the tick.
- **Tick an empty row** to repeat last time in one tap. **Tap a cell** to open the keypad, which keeps the set visible behind it. New sets copy the set above.
- **Tap the set number** to change its type (warm-up, drop, failure). The set menu also rates **effort** as reps in reserve.
- **Exercise menu:** swap, remove, move up or down, superset with the next exercise, add a note.
- Barbell lifts show **plates per side** and an **empty-bar warm-up** ramp.
- **Results while you tick:** a better set washes cobalt, a record washes lime with a banner ("Best 1RM"), a matched set gets a grey tick.
- The session survives closing the app or restarting the phone. Elapsed time comes from the stored start time.
- Only one workout can run at a time ("Another workout is in progress").

**The finish summary** lists, in order: routine name, date and streak day; duration, volume and working sets; "Since last time" (volume and duration up, level or down); records; each exercise's best set against last time's; the muscle heat map. If the session differed from its routine, a card asks whether to update the routine with today's changes or keep it as it was.

## Flow 4: Building a routine

Train tab → **New routine** (or open one) → name it, pick its **gym** (when you have gyms; the Workout tab groups routines by gym), pick weekdays (optional, only drives Today's suggestion), add exercises from the picker, set planned sets with type, reps or rep range and optional weight, group supersets, and choose each lift's **progression**:

| Rule | What it does |
|---|---|
| Double progression (default) | Add a rep each session. When every set reaches the top of the range, add weight and go back to the bottom. |
| Linear progression | Same reps every session. Hit them on every set and the weight goes up; miss one and it stays. |
| No progression | Targets stay at what you did last time. |

Routines can be duplicated, archived, hidden, moved up or down, or deleted. At most 10 can be active.

## Flow 5: History and editing

Train → **History** shows one card per week, headed by its totals ("3 workouts · 39.9 t · 9 records"). Each workout is one line: the day, its name, its volume (or "Fitbit · 42 min" for a Fitbit-only workout), and a lime dot when it set records. Duration, sets, heart rate and the note are on the workout's own screen.

- **Session detail:** records one row per set, muscles worked, effort, and View summary. From here: **Edit** (the same session screen, without Previous) or **Delete** (soft, with Undo).
- **Fitbit workout:** heart rate, zones and calories. **Hide** removes it from History and the streak.
- **Exercise detail** (from the library or Progress): full set history with each workout's best set marked, and charts of estimated 1RM, top set and volume over 1M, 3M, 1Y or All.

## Flow 6: Body

Today's **Weight** tile → **Body** screen.

- **Weigh in:** one weight per day in kg. The trend line smooths out water swings. A missed day doesn't break the trend, and a Fitbit-connected scale fills days you didn't type.
- **Add measurements:** one sheet with 11 sites (waist, chest, hips, neck, shoulders, left and right arm, thigh and calf). Your last reading per site shows as grey placeholder text, so only what you actually measured is saved.
- Each day is a card you can correct or clear, with Undo.

## Flow 7: Connecting Fitbit (Google Health)

```mermaid
sequenceDiagram
  participant U as You
  participant A as App (Settings)
  participant W as Worker
  participant G as Google
  U->>A: Settings › Google Health › Connect
  A->>W: POST /api/health/connect (Supabase token)
  W->>W: Check you're the owner; save PKCE state in KV for 10 min
  W-->>A: Google consent URL
  A->>G: Open consent ("unverified app" warning once)
  U->>G: Allow
  G->>W: GET /api/health/callback?code&state
  W->>G: Exchange code for tokens
  W->>W: Encrypt refresh token (AES-GCM) into KV
  W-->>A: Redirect back to Settings, connected
```

- **Disconnect** revokes the token at Google and deletes it from KV.
- The **Fitbit food log** needs one more permission. Until you reconnect, Settings shows the food log as not allowed and Energy shows burned calories only.
- After connecting, the first fetch pulls 30 days. Later fetches take the missing days plus the last 3, because Fitbit data arrives late.

## Flow 8: Reading a health measure

Tap a dial on Today, or a tile, to open its screen. Recovery, Sleep and Strain share one layout:

1. The dial with its name inside.
2. One KPI panel against your 30-day usual (Sleep is rated Low, Sufficient or Optimal).
3. A coach card with what drove today's number.
4. Details, then a 30-day trend.

Step through past days with the chevrons in the header, or swipe. Data more than a day old is flagged as stale; today's strain is labelled partial.

| Screen | What's specific to it |
|---|---|
| Recovery | Drivers ("HRV below your usual: −11"), the five vitals against your ranges |
| Sleep | Stages against your usual night, the scrubbable night timeline, regularity; More detail folds in the extra facts and tonight's bedtimes for 100%, 85% and 70% |
| Strain | The target band, time in each heart-rate zone, today's lifting session |
| Health Monitor | Each vital in or out of its range |
| Energy | Eaten against burned for the day and the last 7 days, burned split into resting, workouts and other, kcal by meal, and a weekly check of the calorie balance against the weight trend |
| Pulse Age | Estimated age from vitals, weekly, with what moves it |

## Flow 9: Progress

Progress has no tab of its own: it opens from the **Record** tab's Go deeper list (Records, Body). Health and Body screens opened from it keep Record lit. Three segments:
- **Training:** the estimated 1RM change for your three most-trained lifts ("+6 kg over 3M"), workouts per week, volume per week, the muscle heat map for the selected week (tap a muscle for its sets), recent PRs, and a per-lift chart.
- **Body:** weight and each measurement site over time, with Add measurements.
- **Health:** trend charts for every score, Fitness level and Pulse Age.

Every chart has a Table toggle.

## Flow 10: Settings and your data

- **Appearance:** the look (Lab, Your body, One number, Roadwork or The Chase), then in Lab: System, Light (Clinical) or Dark (Lab Night). The other looks are drawn in one scheme.
- **Profile:** sex, birth date, height, sleep need, daily steps goal. These drive the sleep score, Fitness level, Pulse Age and the Activity card. An empty steps goal means 10,000; it accepts 1,000–100,000.
- **Daily goals:** calories, protein, carbs and fat for the Food card on Today. Empty means no goal.
- **Gyms:** the gyms you train at, each with its own bar and plates for the plate line and warm-ups there. Add, rename or archive a gym; an archived gym keeps its history.
- **Reminders:** turn the evening-review notifications on for this device, and send a test (Flow 13).
- **Google Health:** connection status, Connect, Disconnect, last update.
- **Export your data:** JSON, or a zip of CSVs, of every table.
- **Recently deleted:** anything deleted in the last 30 days, with Restore. After 30 days it's purged on the phone and the server.
- **Refused changes:** if the server refused any rows, Settings says so with a button to retry them.
- **Sign out.**

## Flow 11: Habits

The **Habits** tab has underlined **Habits**, **Goals** and **Plan** tabs, with a **+** beside them to add. During the review window a strip under the tabs opens the review. On Habits:

- **Won days:** a small summary of this week's days, won or lost, and the run.
- **Focus cards:** one swipeable card per habit with its streak set large, the best run and the last 30 days as a count, a ring, a tick (or an auto indicator for a habit that ticks itself) and a **⋯** menu. Page dots show which card is in view.
- **Today list:** under the dots, a plain tick list of the habits due today.
- **Habit page** (`/habits?habit=<id>`, opened from a card): stats, a 16-week heatmap, a bar for every streak the habit has had, milestones at 7, 21, 30, 66 and 100 days, **Why it slipped** and **Mark done today**.
- **Why it slipped** (on the habit page, this month or last): a one-line answer ("Mostly short nights."), the patterns behind it, what you said as one bar with "Not said" apart, and a thing to try next month. Patterns show only with 3 or more misses in the month and only when they hold (see [Domain logic](06-domain-logic.md#why-it-slipped)).

- **Tick** a habit to do it. A habit can be a plain tick, an amount against a target (with a unit), a timer, or a set of check-ins. A habit can also be **paused** ([Flow 11a](#flow-11a-rest-or-time-off)) or marked **missed**.
- **Late logging:** a finished day stays open for 4 days. Open any day in that window to log what you forgot; a day is won the moment its last due habit is done.
- **Add or edit** a habit with the form: name, kind, target, colour, how often (every day, certain days, times a week, times a month) and **Ticks itself from**, a row of chips you can combine (Workout, Sleep, Steps, Protein, Phone times, No spend in…). At most 7 habits.
- **Auto habits** tick themselves from data (Flow 12). A tap on the row always wins.
- A day with nothing due isn't scored and doesn't break the run.

## Flow 11a: Rest or time off

One sheet pauses the habits you choose for a day or a stretch of days. **Rest or time off** opens it from the Training card on Today, above today's list on Habits, a habit card's **⋯** (that habit is then paused too) and the evening review.

1. **Why:** Rest, Vacation, Sick, Injury, or Festival or event.
2. **How long:** Today, Pick dates (tap the first day, then the last) or Until I'm back. Rest and Sick and a festival start on Today, Vacation on dates, Injury on Until I'm back. It can start up to 4 days back, or ahead. Rest is at most 2 days a Monday–Sunday week, so it always has an end.
3. **What still counts:** a switch for each habit. Each reason starts with its own set (see [Domain logic](06-domain-logic.md#days-off)); a flip is for this day off only.

A rest day is two taps: the button, then **Pause 2 habits**. The toast has Undo.

While it runs:
- **Today** has a dashed banner ("Vacation · day 1 of 9, 4 habits paused until 3 Jan") with **I'm back**, or Undo for a single day. Tapping the words changes it. One that starts within a week shows with Change. The day tile counts only what counts, and the Training card says what is paused.
- **Habits** shows a paused card dashed, its streak in place, with when it picks up. Paused habits go last in today's list. **⋯ › Count it today** takes one back for the day.
- **Heatmap:** a paused day is an outlined square.
- It ends by itself after its last day. **I'm back** ends it with yesterday, so today counts.

## Flow 12: Auto-ticks

An auto habit has one or more sources. With several, **every** one must be met (for example a workout and 7,500 steps). The list below is one source:

| Source | Ticks when | Setting |
|---|---|---|
| Workout | A workout was finished that day | Default days follow your routines' weekdays |
| Sleep | Last night's Fitbit sleep reaches the hours | Hours, 7 by default |
| Steps | Fitbit steps reach the goal | Goal, else Settings › Profile steps goal |
| Protein | Fitbit food-log protein reaches the goal | Goal, else Settings › Daily goals protein |
| Phone times | No phone before one time in the morning (a first unlock any later is fine) and last use that night by another, sent by MacroDroid each morning ([setup](09-auto-capture.md)). The day settles the next morning | No phone before (08:30) and Phone down by (23:00) |
| No spend in… | No expense that day in the chosen money categories | One or more categories |

The check runs when the app opens, when it returns to the foreground, and shortly after any local write (finishing a workout, a health sync, a money entry). It looks at today and the 4 days still open, so a night of sleep that Fitbit syncs next morning still ticks yesterday. It never overrides your own tap, a paused habit or a miss you marked. Only **No spend** unticks (when an expense lands after the tick), and only while the day hasn't been reviewed.

An auto habit settles at **1 AM** the next morning. If it is short then, it is missed and the day is lost at once. Until then it is waiting, and the review and Today show each part ("Workout ✓ · 6,240 / 7,500", "1 of 2 parts met · 1,260 steps to go"). A Fitbit source (sleep, steps, protein) only counts as settled once data was fetched after 1 AM, so a half-synced evening count never loses the day; the review shows "Waiting on Fitbit".

## Flow 13: The evening review

The day tile on Today, the review strip or the Habits tab opens **Review the day** (`/review`, or `/review/:date` for an earlier day). The review window runs from the review hour (20:00 unless set) to 23:00; before it opens the screen says when. A finished day can be reviewed for 4 days after it; older days and future days are closed. Earlier open days are listed below today.

The screen is headed **Close the day**, with "2 of 4 done · open till 23:00" under it (the count follows your taps). Habits are grouped:
- **Needs you:** manual habits that were due and aren't done or set aside. Each row has a round **✕** (missed) and **✓** (done); tap again to undo. A quantity habit keeps its −/+ amount, and reaching the target ticks it.
- **Set aside** one habit (rest, vacation, sick, injury, festival or event): hold it, or tap its **⋯**.
- **On vacation · 4** (or Rest day, Off sick, Injured, Festival or event): the habits a day off pauses. Nothing to decide. If you trained anyway, the training habit says for how long and offers **Count it**. With no day off set, **Rest or time off** is at the foot of the review.
- **Still syncing:** auto habits short for now. They wait until they settle at 1 AM unless you mark them ✕.
- **Settled:** auto habits that are final, with a line such as "Settled overnight".
- **Done:** everything met.
- **Money:** a row with how many payments need sorting. It opens the sorting screen for that day (`money/inbox?review=<date>`) and is optional: it never holds up closing the day. Once the day is closed it shows only while something waits.

**One reason for the day.** Once something is marked missed, a sentence appears: "Missed **Read** and **Stretch** because I <u>slept badly</u>." One reason covers every habit missed in this review, and it is optional:
- **The guess** is filled in for you, with what it came from ("Guessed from 5h 10m of sleep"), in this order: under 6 hours asleep the night before → Slept badly; a night out in Money the evening before → Night out; your usual reason for those habits (from at least 2 past reasons) → that reason; otherwise no guess.
- **Changing it:** one row of six chips (the guess, then your most-used reasons of the last 90 days, topped up with common ones) and **More…** for all 20, grouped as before. Tap the chosen one again to clear it.
- **No reason:** the miss is kept as **Not said** and counted apart from real reasons in Record, Ask and the habit page.

**Close the day** (enabled when every row is decided; a reason is never required) stamps the day won or lost, and shows the verdict with the run. A day with nothing due shows "Not scored". A review closed with only auto habits still waiting stays pending until they settle.

**Reminders** (Settings › Reminders, per device). With them on, the phone sends "Review is open" at 20:00 and "30 minutes left" at 22:30 on a day with something to decide, and "<day> closes tonight" on an earlier day's last grace night. They are sent by the Worker, so they arrive even if the app isn't open. Notifications never name private habits. The Habits tab and the app icon show a badge with the number of habits that need you. **Send a test** checks a device.

## Flow 14: Goals

The **Goals** segment (`/habits?tab=goals`) lists active goals, each with a bar and a tick for where it should be today, then finished goals.

- **Add a goal:** name, why it matters, kind, how you track it (a target, milestones, or habits), a deadline, and for a money target the account it follows.
- A goal reads **Behind**, **On pace** or **Ahead**; a goal with no deadline shows none. Link habits to a goal and their completion counts toward it.
- Complete, abandon, reopen or delete a goal from its screen. Today shows only the goals that are behind.

## Flow 15: The day plan

The **Plan** segment (`/habits?tab=plan`) shows a day as a timeline in 15-minute steps, with Previous day, Today and Next day arrows.

- **Add a block** by tapping an hour or the plus: a title and a start and length in 15-minute steps. Blocks can't overlap or leave the day's window. A block can be tied to a habit.
- **Habit and check-in blocks** appear from your habits. A check-in sits at its default time until you move it. Habits not yet placed are listed under "Not placed yet".
- **A started day is fixed.** A past day can't be changed. Today can be reshaped until the day is started; after that it says "This day has started; its plan is fixed." Future days can always be planned.
- Today's Plan card shows what is on now and what is next.

## Flow 16: Money

The **Money** tab has underlined **This month**, **Accounts** and **All entries** tabs with a **+** to add an entry. This month (`/money`) is a set of budget rings: one large ring for the month with what's **left to spend** in the middle and a tick for where today falls in the month, then a small ring per spending category (three across), a "Spotted" note when something stands out, **Recent** entries grouped by day, and net worth as one line. While payments wait, a banner says "N payments to sort · Sort". A first visit asks you to set up an account and a spending category.

- **Add an entry** (`money/add`): one line under "What did you spend?", such as "120 tea cash". The amount, category and account are read from it and shown before you save; tap a category to change it. **Another day, money in or a transfer** opens every field (`money/add/full`): an expense, income, payment, transfer or refund, with category, note, labels and an optional "why".
- **Sort payments** (`money/inbox`): bank payments that are surely sorted file themselves ([how](06-domain-logic.md#sorting-payments)). **Needs you** holds the rest, each with three likely categories and **All categories** (Loan EMI, Investments and Money lent come last). One tap files it, and that place is remembered. "Paid from" appears when the account isn't clear. A payment that looks already logged offers **Already logged**, one reported twice offers **Skip this one**, and **Skip, it isn't spending** drops anything else. **Filed for you** lists what was filed; tap a category to change it. **Also from your bank** holds card bills, transfers and money in. Entries of the last 14 days with no category wait here too.
- **Avoidable:** a tap on every payment, whatever its size, in sorting, adding, the entries list and an entry's own page. Always optional.
- **Entries** (`money/transactions`): every entry by day; open one to edit or delete. Chips at the top filter by tag (`?tag=portugal`): everything with it from any month, with the total.
- **Tags:** a category says what you bought, a tag what it was for ("Portugal"), across categories. **New tag** takes a name and, for a trip, its first and last day: everyday payments on those days carry the tag by themselves ([rules](06-domain-logic.md#tags)). Next you tick what you paid earlier (`tag/:tag/earlier`), trips first. A tag goes on or off with a tap in the entries list, on an entry's own page, or as `#portugal` in the one-line entry, which offers to make a tag that doesn't exist yet. The tag's page (`tag/:tag`) shows the cost in all, while away against other days, a day away, and each category. Deleting a tag keeps the payments and can be undone.
- **Accounts** (`money/accounts`): cash, bank, credit card and receivable accounts with their balance and net worth, loans, and archived accounts. A balance is never typed in; it follows from the opening balance and the entries.
- **Budgets** (`money/budgets`): spending by category for the month, with a planned amount each, rollover, and categories tracked apart.
- **Bank SMS** (`money/settings`): paste the link to your own Google Apps Script web app. What it collects is filed or waits under Sort payments. Confirming one teaches which account a bank and its last digits mean.
- **Today's Money card** shows Safe to spend today.

## Flow 17: Record

The **Record** tab (`/record`) answers "how am I doing". Underlined tabs pick **Week**, **Month**, **Year** or **All time**; the choice is in the address (`/record?range=month|year|all`).

1. **Week and Month: the report card.** A dated caption ("13 – 17 Dec, against the same days last week"), then days won set large ("4 of 4") with a qualifier only when the data supports one ("your best week in 5 weeks", "1 more than last week"). Below, one row each for Workouts, Sleep (average), Weight, Spent and Steps (average): the value, its change on the period before (a change of zero is left out) and a sparkline of the last six weeks or months.
   **Year and All time: the year in pixels.** Days won set large with the won share, the best run and the current run, then every day as a square: won, lost, or paused and unscored. A year is two strips (January–June, July–December); All time stacks the years, newest first. Four tiles follow: Workouts, Sleep, Steps and Weight.
2. **Weekly review:** for the last whole week (Sunday to Saturday): won days, workouts, the top reason days were lost, then one adjustment to make (add, drop, shrink or reschedule a habit, or change nothing). Saving it stores one review per week.
3. **Why days were lost:** the reasons behind the range's lost days, with misses closed without a reason as "Not said".
4. **Go deeper:** in Roadwork and The Chase, the trophy room first (The dojo wall, Honours board); then Workout history, Records and Body (Progress), the Money report, **Days and reviews** (every won and lost day with its reason, and past weekly reviews) and **Export everything**.

## Offline behaviour, across all flows

| Works offline | Needs a connection |
|---|---|
| Logging, editing and deleting workouts, routines, exercises, weigh-ins, measurements, rest days | First sign-in |
| Every chart, score and history screen (from stored data) | Fetching new Fitbit data |
| Export | Connecting or disconnecting Google Health |
| Opening the app (service worker caches it) | Syncing to the cloud (queued until back online) |
