# Delta design system: Lab

Personal training and health log for one person. A performance lab: cool graph paper, white cards, mono readings, one cobalt for acting and one lime for records. The product is the set you are logging, compared with last time. The tokens live in `src/index.css`; class strings in `src/components/ui.ts`.

## Principles

1. **The set is the product.** Chrome and empty states exist to get a weight and a rep on screen and say whether it beat last time.
2. **Flat and ruled.** Cards are flat, with a hairline, on the graph paper. No shadows on content; only floating chrome (tab dock, rest bar, sheets, toast) has one.
3. **Colour has one job each.** Cobalt acts and selects. Lime marks records. Ink carries data. Orange is worse or destructive. There is no red.
4. **Say the next action.** Empty states name the one thing to do.

## Themes

Two themes from one set of tokens.

- **Clinical** (light, the default): the lab report. Cool white-grey ground (`#f4f6f4`), white cards, ink text, cobalt `#1f47d6`.
- **Lab Night** (dark): the same lab after hours. Graphite ground (`#101412`), graphite cards (`#181d1a`), white text, brighter cobalt `#3d63ff`, and lime as "better".

`src/app/theme.ts` holds the preference: `system` (follows the phone), `light` or `dark`, stored under `delta:theme` and chosen in Settings. It sets `data-theme` on `<html>` and the browser bar colour; `index.html` runs the same before first paint. Clinical lives in `:root`, Lab Night in `[data-theme='dark']`. Tailwind's `dark:` variant targets `[data-theme=dark]`, but screens should use the tokens and let both themes follow. Check every screen in both.

## Looks

Settings › Appearance offers five looks, stored under `delta:look` and synced. A look changes the palette, type and words (`src/themes/`), and some lay out Today their own way; the data and rules are the same. Lab is the default and follows the theme above. The other four are drawn in one scheme (`FIXED_LOOK_THEME` in `theme.ts`). The rest of this document describes Lab unless it says otherwise.

- **Your body** (`body`, always light): tangerine ground, white cards, dark ink, Saira Semi Condensed. Today is a figure of the body with five tags: Sleep at the head, Recovery at the chest, food at the core, Strain at the arms, Steps at the legs. Tapping a tag or a part opens its details under the figure (Recovery to start); the week strip and workouts are under Strain. Then an ink card with today's habits, ticked in place under what is left ("2 to go"), the day tip, plan, money, goals and weight.
- **One number** (`number`, always light): flat colour, square corners, Antonio. Today is five full screens that snap: Sleep, Recovery and Strain as three colour bands under the date; what is left to win, with every habit as a button; Fuel; Work (steps to go, zone minutes, training); Life (safe to spend, goals, weight). An earlier day leaves out the habits screen. The other tabs are white with flat panels.
- **Roadwork** (`roadwork`, always light): a dojo. White paper, sumi ink, one vermilion, no boxes: hairlines and white space part the sections. Shippori Mincho B1 for titles and figures, and rings drawn with a brush. Today opens on a belt (brown for the first rank, black after, a red stripe for each day of the run, up to ten) with a seal, then the rings, the practice card (a brush stroke for each habit, inked when done), a quote on an ink band, the week's practice and the rank. The trophy room is "The dojo wall".
- **The Chase** (`chase`, always dark): a hand-painted scoreboard at an old cricket ground. Board green, a bone-white frame, tin plates on pins, sky and a tin roof at the top, one red for what is still needed. Staatliches for titles and figures (its 1 comes from Saira Semi Condensed). Today opens on the run "not out" and the best, then Sleep, Recovery and Strain as plates in place of rings, the match (Target, Done, Need), a quote, the powerplay and the rank; the money card compares the required rate with the current rate. The trophy room is "Honours board", with a chart of the last 30 days of steps.

## Colour roles

| Token | Clinical / Night | Meaning |
| --- | --- | --- |
| `--bg` | `#f4f6f4` / `#101412` | The ground, under the 20 px graph-paper grid (`--grid`) |
| `--surface` | `#ffffff` / `#181d1a` | Cards, keys, the dock, sheets |
| `--surface-2` | `#e8ece8` / `#212823` | Wells, tracks, empty or pending cells, open ticks |
| `--fg` | `#0f1411` / `#eef2ee` | Ink: text, figures, neutral data, chart series |
| `--muted` / `--ghost` | `#5b645e` `#8c948e` / `#8a948d` `#5f6962` | Secondary text; placeholders |
| `--line` | `#dce2dc` / `#2a322c` | Hairlines |
| `--accent` / `--accent-fg` | `#1f47d6` / `#3d63ff`, white | Cobalt: act and selected (primary button, current tab, selected chip, links, the Skip button, the volume bar) |
| `--beat` / `--beat-fg` | cobalt, white / lime `#c6ff3d`, graphite | Better than last time |
| `--match` | `#5b645e` / `#8a948d` | Matched last time |
| `--pr` | `#3f7a00` / `#c6ff3d` | Record text and strokes, readable on the ground |
| `--pr-fill` / `--pr-fg` | `#c6ff3d`, ink / `#c6ff3d`, graphite | The lime record fill and what sits on it |
| `--warn` | `#c2410c` / `#ff7a45` | Worse |
| `--danger` | `#c2410c` / `#ff7a45` | Delete, discard, failed sync (orange, never red) |
| `--chart` / `--chart-grid` | ink / white | Default chart series and grid |
| `--protein` `--carbs` `--fat` | cobalt, green `#3f7a00` or lime, orange | Macro bars |
| `--sleep` | cobalt | Sleep series |
| `--strain` | ink | Strain series |
| `--recovery-green/yellow/red` | cobalt, `#a16207`, `#c2410c` / lime, `#e3b341`, `#ff7a45` | Good, ok, low recovery; a word and number always come with the colour |
| `--sage` `--stone` `--rose` | neutral tints | Legacy names. Prefer the role tokens above |
| `--material` / `--scrim` | translucent surface / dim | Blurred bars; the sheet backdrop |

Rules: never lime text on the light ground (use `text-pr`); lime fills always carry `text-pr-fg`. Better is `text-beat`, worse `text-warn`. Cobalt is never plain data. Selection is never colour alone: a chip, tab or segment is filled.

## Type

Three faces, each with a job.

- **Barlow Condensed**, heavy italic (`serif`, `display`, `large-title`, `figure`): titles, section headings and every figure, like a race number. Titles and `serif` headings are upper case; figures are not transformed.
- **Inter** (body): text, buttons, labels, the one coach sentence (`serif italic` is Inter semibold, sentence case).
- **JetBrains Mono** (`eyebrow`, `mono`): instrument readings. 11 px, upper case, letter-spaced, muted.

Compared numbers use tabular figures. Code-like text (`.mono`, Lab's eyebrows, `kbd`, `code`) has slashed zeros.

| Size | Use |
| --- | --- |
| 11 | Eyebrow, column heads |
| 13 | Secondary text, captions, footnotes, units beside figures |
| 15 | Body in lists, steppers, button labels |
| 17 | Titles of cards and rows, body, set values |
| 22 | Section title (`serif`) |
| 30 | Tile figure, a card's headline number |
| 44 | Page title, the big streak figure on a habit card |

This is Lab's scale on Today and the Habits tab. The other looks keep it for body and secondary text and set their own display sizes in their CSS. Older workout screens still use a few larger display sizes (such as 52 for tab roots and the live session title).

Within a screen, section headings are all `serif` or all eyebrows. Light (300) weights only from 22 px up. Highlights behind words reach about 0.18 em past them on each side. A quotation's opening mark hangs in the margin (`.hang-quote`), so its words line up with the text around it. **One coach sentence per screen**: the one line that interprets it (the insight, the strain verdict, the 1RM change, the progression hint), with a 4 px cobalt left border. Units sit beside a figure, smaller and muted. Figures and labels that must not break use `whitespace-nowrap` or `truncate`.

## Surfaces and shape

- Card: `rounded-2xl border border-line bg-surface` (`card` in `ui.ts`). Well: `rounded-2xl bg-surface-2`, no border, for secondary facts and explanations.
- 16 px (`rounded-2xl`): cards, wells, the rest bar, sheet tops.
- 12 px (`rounded-xl`): buttons, inputs, keypad keys, set cells and ticks, tiles, the tab dock's tabs.
- 8 px (`rounded-lg`): chips and small badges.
- `rounded-full`: dots, rings and avatars only. Never buttons.
- The `raised*` and `inset*` utilities remain in `index.css` only so old code compiles. Do not use them.
- Floating chrome: a hairline plus `--shadow-float` (sheets `--shadow-sheet`, the dock and Ask `--shadow-float`). Shadows are a dark shade of the look's own hue (`--shade`: green-black in Lab, brown in Your body, near-black in One number, ink in Roadwork, pitch in the Chase), never neutral black; a shadow on a coloured fill takes a darker shade of that fill. Press scales to 0.97 on pointer-down. Reduced motion drops movement and keeps colour changes. Touch targets are at least 44 px.
- Focus: keyboard focus always shows a 2 px accent outline (`:focus-visible` in `index.css`). A control may restyle it as a ring, never remove it.
- Motion animates transform and opacity, never layout or paint-heavy properties on large areas (the only exceptions are small: ring arcs drawing their stroke and the 6 px page dots). Each keyframe and movement sits behind `prefers-reduced-motion`.
- Motion in one place each: rings fill one after another (180 ms apart); a tick springs full and throws eight small facets (0.56 s); a streak that goes up rolls into place (0.42 s); the dock's pill slides (0.32 s); a new record gets one pass of light (1.1 s). All are off under reduced motion.
- Fades, scrims and glows are eased (eight or nine stops on a cosine curve, as `.dock-scrim`), never two-stop linear.

## Spacing

Gutter 16 px, and every card's content sits 16 px inside it (a coach card's 4 px bar takes 3 px of that, `.coach-bar`), so text shares one left line down the page. Pages add no gutter of their own: `<main>` supplies it. One block gap of 18 px between sections (`gap-[18px]`). 8 px from a section heading to its card. Footnotes have no extra inset. AppShell supplies a 20 px top and the same bottom clearance for the dock and anything stacked above it, so pages add no bottom padding of their own.

## Header

`PageHeader`: top-aligned row of Back (44 px icon button), the condensed title and an optional 15 px muted `subtitle`, plus a `trailing` slot for one action or a `Stepper`. `size="compact"` steps long names down; `size="display"` is for tab roots. `Stepper` is a chevron, label, chevron, for day and week paging on health screens; swiping also steps. Today has no title: its top bar says who and which day.

## Formats

One formatter set in `src/features/workout/format.ts`. Durations: "48 min", "1 h", "1 h 04 min". Dates: "Sat 31 Oct", "Saturday 31 October · 18:05", ranges "12 – 18 Oct". 24-hour time, day before month, year only when it isn't this year. No ad-hoc `toLocaleDateString`.

## Charts

Recharts, one shape: `YAxis width={44}` with nice ticks and k-formatting over 1000; `XAxis tickMargin={8}`; faint dots for daily values with a 7-day line over them. Series are ink or the metric's own token (sleep cobalt, strain and body ink); lime or `--pr` only for 1RM and records. Scores use fixed domains (0 to 100, strain 0 to 21); sleep may use 50 to 100. Every chart has a Table toggle.

## Identity

- **Mark, the Facet:** a pyramid in two tonal blue faces, the left lit and the right deep, with one thin lime edge. `MarkFaces` in `src/components/icons.tsx` draws it (its own gradient ids each time); `Logo` is the still mark and `MarkAssemble` the one whose faces slide together. Its colours are its own in every look. The PWA icons (`public/`) are the same mark on graphite `#101412`. On a lime banner the mark is drawn in ink instead.
- **Icons:** one family, Phosphor duotone (MIT), copied into `src/components/Icon.tsx`: a pale fill at 20 % behind an even line, in the current text colour. Screens ask for a meaning (`<Icon name="sleep" />`), never a drawing, so swapping the artwork is a change to that file alone (`ART` maps names to `DRAWINGS`). `IconTile` puts one on a quiet 32, 36 or 40 px tile: the well's tone with 7 % of the item's own colour. Small controls (chevrons, ticks, plus) stay in `icons.tsx`.
- **Look emblems** (`src/components/LookEmblem.tsx`): the mark on graph paper for Lab, the figure on tangerine for Your body, a tall 7 on three colour bands for One number, a brush circle on paper for Roadwork, a scoreboard plate on board green for The Chase.
- **Launch:** on a cold open at Today, the mark's two faces come together over DELTA and "Better than last time.", then the mark moves up and the day takes the space: a greeting, the won-day run (with the best), and what is left today, in the look's own words. The sheet then lifts off a Today that is already loaded. 2.3 s in all (`LAUNCH` in `app/Welcome.tsx`); a tap skips it and never reaches the hidden screen. With no run, the figure is the day's habits; with no habits, signed out, or data not ready in time, only the logo shows (0.9 s). Silent to screen readers, and skipped under reduced motion and when a link opens another screen. Habits are counted, never named.
- **Tab dock:** Today, Habits, Train, Money and Record as icons only, in a flat floating bar (18 px radius, hairline), 16 px from the sides, above the home indicator. A cobalt pill slides to the current tab. A tab's name shows in a small tip on press and hold (350 ms; a hold never navigates), on hover with a mouse and on keyboard focus, and is always its accessible name. The Habits tab carries a small badge with the number of habits that need a decision while the evening review is open. A pushed screen keeps its originating tab current. The rest bar, Resume bar and undo toast stack above the dock.
- **Ask:** a 60 px rounded square in ink beside the dock, never over content. Like the dock it is hidden only in a live session.

## Components

**Buttons.** Labels never wrap (`whitespace-nowrap` on every button, chip, tab and segment); shorten the copy when one doesn't fit at 360 px. `btn.primary` is cobalt, upper case, bold; one per screen, the action that continues the session (Start, Finish, Save). `btn.secondary` is a surface with a hairline. `btn.ghost` is cobalt text for in-page navigation. `btn.danger` is a surface with orange text. All are `rounded-xl`, 44 px or taller.

**Chip.** `rounded-lg`, 36 px (44 with `hit`). Off is a surface with a hairline; on is filled cobalt.

**Live session.** The most important screen.
- Header: the routine as a `display` title; beneath it the elapsed time as a condensed figure, then "9 of 22 sets · 3,240 kg" muted; an outlined Finish (`border-[1.5px] border-fg`, upper case) at the right.
- Volume bar: a mono "Volume vs last time" line with the percentage in `text-beat`, over an 8 px `surface-2` track filled `bg-beat` once ahead, cobalt while behind.
- Exercise card: name (18 px bold), "Last" line, the coach sentence, then a grid of Set, Previous, kg, Reps and the tick.
- Set row: the set number in condensed 24 px; Previous muted with the result under it ("+1 rep", "Best 1RM"); kg and reps cells (`rounded-xl`, hairline, `surface-2` while pending, `bg` once done); a 44 px tick.
- Result washes and ticks: a better set takes a 10 % wash of `--beat` and a `bg-beat text-beat-fg` tick; a record takes an 18 % wash of `--pr-fill` and a `bg-pr-fill text-pr-fg` tick; a matched set has a `bg-match` tick; an open set's tick is `bg-surface-2 text-muted`.
- Record banner: `bg-pr-fill text-pr-fg`, the Facet in ink, one passing shine as it appears, a mono "New record" eyebrow and a condensed figure. The finish summary's Records card is the same component (`RecordCard`).
- Editing a past workout hides Previous.

**Rest bar.** Inverted (`bg-fg text-bg`), above the dock: a cobalt ring, a mono "Rest", "Ahead" or "New best" eyebrow, the time in 30 px condensed, a 13 px note (up to two lines), "−15", "+15 s" and a cobalt Skip. Over, it says "Go" and offers Close.

**Keypad.** A sheet over the live session (the set stays visible behind it). The field is a surface with a cobalt ring and a 44 px condensed figure; keys are flat `bg-surface` with a hairline, `rounded-xl`, condensed figures, and go `surface-2` while held; Next and Done are cobalt, upper case. The top is `rounded-t-2xl`.

**Sheet.** A grabber, a condensed upper-case title, a close button, a scrim. The top is `rounded-t-2xl` with a hairline. Drags, flicks and Escape close it on a spring that respects reduced motion. Use it for a choice, not a task you live in; the keypad is the exception. The Phone pop-up is the one sheet that is always dark: it takes Lab Night's colours over a light look, and the type of whichever look is on.

**Dial.** A bare gauge ring with a condensed figure in the middle, the name below as the link. Empty is the track and "–". Today's dials add a small icon over the figure and a 13 px line under the name: what the figure is ("Last night", "Steady", "Aim 10–14") or what an empty ring is waiting for ("0/7", "Nights so far").

**Day stepper.** On Recovery, Sleep, Strain, Energy, Health Monitor and Pulse Age it has a row of its own under the title, so no title runs into it at 360 px.

**Empty screens.** `EmptyState` (`src/components/EmptyState.tsx`): a quiet two-tone drawing in the look's own tokens (`emptyArt.tsx`), a headline at 22, one line at 15 and at most one button, rising in gently. Used by History, Body, Measurements, Energy, Progress, Goals, Money entries and a new workout; the words are each look's own (`empty` in `src/themes/*/copy.ts`). A small gap inside a full screen stays a plain line of text.

**Today.** A dashboard, top to bottom. First the three health rings (Sleep, Recovery, Strain), then a small Health Monitor pill. Then a compact **day tile**: the day's verdict and how many habits are done; the habits still to do sit under it as icons; tapping it opens the habits in a sheet, and from 20:00 to 23:00 it carries a **Review** button. Then the Food card (calories eaten against the goal with what's left or over in `text-accent`/`text-warn`, then protein, carbs and fat as aligned rows in `--protein`/`--carbs`/`--fat`, a hairline-topped burned line, an evening protein hint in a `surface-2` well), the Activity card and the day tip (a coach sentence with a cobalt left border, "Tonight" from 18:00). Below: the game cards (Roadwork and Chase), the plan and money cards, the Training card (week strip, the day's workouts, one primary Start a workout button that opens a sheet of routines by gym, Rest today), then Goals and Weight side by side. Week strip: trained days are filled cobalt squares (`rounded-[10px]`), rest days have a dashed border, today has a 2 px ink outline.

**Habits.** Underlined **Habits**, **Goals** and **Plan** tabs with a **+** beside them, and a review strip under them while the window is open. A small won-days summary, then a row of swipeable **focus cards**, one per habit: its icon, the name at 17, the streak set large at 44 (with a "personal best" footer when it is the record), the best run and the last 30 days at 13, a ring, a tick (or an auto indicator for a habit that ticks itself) and a **⋯** menu. Page dots sit under the row, then a plain **Today** list of the habits due today: icon, name, streak, tick. A habit's icon is chosen in its editor; left on Automatic it follows the habit's name and is never saved (`habitIcons.ts`). A habit's page (a sheet at `?habit=<id>`) shows stats, a 16-week heatmap, a bar for every streak the habit has had, **medals** at 7, 21, 30, 66 and 100 days (a hexagon in Lab, a disc in Your body, a square in One number, a seal in Roadwork, a tin plate in The Chase; the best streak earns one, the current streak says how far the next is, nothing is stored) over the milestone track, **Why it slipped** (a light display headline with the cause in the won colour, figure-and-sentence pattern rows on hairlines, a one-bar "What you said", and "Try next month") and **Mark done today**. The cards and heatmap take each look's own fonts and colours.

**Win moment.** Once a day, when the last habit due is done. Lab: a beat to see the tick land, then the mark's faces come together over the screen, "Day won", the run and Carry on. Your body and One number use it in their own colours. Roadwork draws one brush circle around the run ("Ippon."); the Chase hangs the last plate on the board ("Chased down.").

**Close the day (review).** A display title and a muted count line, then hairline rows: the habit at 17, a quiet **⋯**, and two round 44 px toggles, ✕ filling `--danger` and ✓ filling the won colour (ink in Roadwork, where red is for what got away). Under the rows, the day's misses as one sentence in the light display face, habit names heavier and the reason underlined in the won colour without gaps; a glowing dot and a 13 px line say where a guess came from; one scrolling row of reason chips, then the primary Close the day.

**Underlined tabs.** Train, Money and Record share `UnderlineTabs` (`src/components/UnderlineTabs.tsx`): a row of text tabs, the current one in ink with a 2 px accent underline, the screen's action (a **+**) at the right, and a screen-reader heading for the screen. Habits has its own of the same look.

**Train.** Routines is a dashboard: this week's volume set large with its change on last week, six weeks of volume as bars (this week highlighted), tiles for sessions, streak and records, the body map shaded by this week's sets with the muscle groups and their sets beside it (tap a group to light it), then routine rows with a round play button. The live session is full screen without the dock: a line down the left joins the exercises with a dot each, filled in the won colour when done, a thick ring on the open one and an outline for what's next; ticked sets take the won colour, and there is one Finish at the top.

**Money.** The month's budget ring is large and centred, the amount left at 44 with "Left this month" under it and a tick on the ring for today's place in the month. Category rings sit three across with the category's icon inside, its name and percent on one line and what's left under them, turning `--warn` when overspent. The icon comes from the category's name (`categoryIcon.ts`), with a tag when nothing fits, and marks the entries too. Recent entries are grouped under day eyebrows; net worth is one line at the foot.

**Record.** Week and Month are a report card: the dated caption at 13, days won at 44 ("4 of 4") with its qualifier, then hairline rows per area with the value at 22, the change at 13 in the good or warm tone, and a sparkline at the right. Year and All time are a year in pixels: days won at 44 with best and current runs at the right, rounded squares in two half-year strips (won in the accent, lost warm, paused and unscored in `surface-2`, future days faint), a legend, then a 2×2 of tiles. Both take each look's fonts and colours.

**Undo toast.** Anything reversible acts at once; the toast says what happened with Undo for 7 seconds. Deletes are soft.

**Resume bar.** A cobalt bar above the dock while a workout runs, with the elapsed time in condensed figures.

**Skeleton.** Bones in the real layout, shown only when a load passes 300 ms.

**Finish summary.** The Facet, the routine name and date (and streak day), then duration, volume and working sets in tiles, "Since last time" (volume up is `text-beat`, down is muted, never alarming), records in the lime record banner, each exercise's best set against last time, and muscles worked.

**Muscle map.** Front and back body, shaded in steps from `--surface-2` through the tints to cobalt, with a legend and a List toggle. Each muscle is a button. `MuscleFigures` draws the same shapes as a still picture: the Train home's week, and a 44 px thumbnail of the main muscle beside each name in Exercises.

## Screen roles

| Screen | The subject | The one action |
| --- | --- | --- |
| Today | State of your body, the day's verdict, then this day's training | Review (from 20:00), or start or resume |
| Habits | Each habit and its streak | Tick today's habits |
| Review | The day's habits to decide, and one reason for the misses | Close the day |
| Train | This week's training, then the program | Start a routine, or an empty session |
| Money | What's left this month, by category | Add an entry |
| Record | How the week, month or year went | Write the weekly review |
| Session | The set in front of you | Tick it, then finish |
| Finish summary | The workout you just did | Read it, then Done |
| Routine | One plan | Save, or start it |
| Exercises | The library | Open a lift |
| History / Session detail | Finished sessions by week; one session with records and effort | Open one; view summary, edit, delete |
| Progress | Are you getting stronger (training, body, health) | Switch segment, then read |
| Recovery, Sleep, Strain, Energy, Health Monitor, Pulse Age | One health measure for a day or week | Read it; step the day |
| Body | Weigh-ins, trend and measurements | Correct a reading or add measurements |
| Settings | The phone and you | Look (as previews), theme, export, profile, gym, sign out |

## Text that fits

Checked at 360 px with the longest real names (the library's longest exercise is 58 characters) and long values ("1 h 04 min", "237.5 × 12", "18.6 t"). `tests/e2e/fit.spec.ts` fails if text spills out of its box.

- **Units beside figures are smaller and muted.** Use `Figure` from `src/components/StatStrip.tsx`; it styles h, min, kg, t and %.
- **Stat strips are one card cut into cells** (`StatStrip`), never separate boxes with gaps. Cell labels are one short word on one line: "Sets", not "Working sets".
- **No four-across row of times on a phone.** Use a 2×2 grid.
- **Names wrap; they aren't cut off.** Routine and exercise names wrap to at most two lines (`line-clamp-2`). The exceptions are one-line list rows (History) and chips, which truncate and carry the full name in their label.
- **Status words are never cut off.** Put "Done" and record counts where a long name can't push them out: at the start of the second line, or in a badge.
- **Titles break into balanced lines** (`text-wrap: balance` on `h1`, `.display`, `.large-title`, `.serif`).
- **Records cards** list each lift as its name at full width, then the set and short labels ("Heaviest · Best 1RM · Best volume", `PR_SHORT_LABEL`).
- **Native date and time inputs** get their own fields (Date, Start); a combined date-and-time input is cut off at 360 px.

## Review rules that still hold

- One interpreting sentence per screen.
- Numbers never break mid-value; keep `whitespace-nowrap` on values.
- Check 360 px for wrapping and horizontal scroll (`tests/e2e/no-sideways.spec.ts` visits every main route in every look).
- Red or warm never carries a state alone: the words say it too ("₹1,200 over", "−23 min vs last week", "Day lost").
- Layout heights use `svh`, so pages don't jump when the browser bar moves.
- Check both themes; low contrast is the usual dark failure, lime text the usual light failure.
- Bump condensed figures 15 to 25 % over what a serif needed.
- Records are named, not celebrated: "Best 1RM", "Heaviest".

## Voice

Short and specific. "Start a workout." Not "A quiet week." If a day is empty, say what to do next.
