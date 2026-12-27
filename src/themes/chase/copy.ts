/**
 * The Chase: a hand-painted scoreboard at an old cricket ground, the dark game look. The day is a match and its
 * habits are the target; the run is "not out"; milestones are the fifty and the hundred. Words only:
 * quotes and stories live in library.ts.
 */
import { LAB_COPY } from '../lab/copy'
import type { LookCopy } from '../types'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`

export const CHASE_COPY: LookCopy = {
  screen: {
    planHeading: 'Match plan',
    planNow: 'On strike',
    planNext: 'Padded up',
    moneyHeading: 'Money',
    safeToday: 'Safe today',
    pace: {
      'over budget': 'budget gone, defend what is left',
      'well ahead of pace': 'rate is slipping, tighten up',
      'a little ahead of pace': 'rate is creeping up',
      'under pace': 'ahead of the rate',
      'on pace': 'on the rate',
    },
    goalsHeading: 'World Cup final',
    activityHeading: 'Between wickets',
    foodHeading: 'Fuel',
    trainHeading: 'Nets',
    healthHeading: 'Fitness test',
    habits: {
      wonDays: 'Days chased down',
      streakUnit: 'not out',
      streakMark: '*',
      medals: {
        7: 'Off the mark',
        21: 'Eye in',
        30: 'Set batter',
        66: 'Past fifty',
        100: 'Century',
      },
    },
    train: { week: 'Nets this week', streak: 'days not out' },
    moneyRing: { left: 'Left this month', over: 'Over this month' },
  },
  game: {
    dayName: 'The match',
    roundShort: '',
    roundsLeft: (n) => `${n} needed`,
    roundDone: 'On the board',
    roundOpen: 'Needed',
    roundsCount: (n) => `target ${n}`,
    bellAt: (h) => `Stumps at ${hh(h)}`,
    runName: 'not out',
    runSaid: (run) => `${run} not out`,
    runValue: (run) => String(run),
    won: 'Chased down.',
    dayWon: 'Chased down',
    lostHead: 'Fell short.',
    lostBy: (n) => `Fell short by ${n}`,
    lostLine: 'Fell short. Back to the nets.',
    ranks: ['Debut', 'State side', 'Test cap', 'Captain', 'Run machine'],
    rankHeading: 'Rank',
    winsAt: (wins, next, at) =>
      next && at !== null
        ? `${plural(wins, 'win')} · ${next} at ${at}`
        : `${plural(wins, 'win')} · top of the order`,
    beltName: (n) => (n === 50 ? 'Fifty' : n === 100 ? 'Hundred' : `${n} not out`),
    newBelt: (n) =>
      n === 50 ? 'Fifty up. Bat raised.' : n === 100 ? 'A hundred. Bat raised.' : `${n} not out`,
    tieBest: (n) => `${n === 1 ? 'One more' : plural(n, 'more')} and you match your best innings.`,
    bestYet: 'Your longest innings yet.',
    nextBelt: 'Next stop',
    record: 'Run',
    career: 'Wins',
    careerValue: (wins) => String(wins),
    dismiss: 'Draw stumps',
    challengeHeading: 'Powerplay, this week',
    challengeText: (habit, target, planned) => `${habit} on ${target} of ${planned} days`,
    challengeProgress: (landed, target) => `${landed} of ${target} done`,
    challengeReward: 'win it for the Run Machine badge',
    challengeWon: 'Powerplay won · Run Machine is yours',
    daysLeft: (n) => `${plural(n, 'day')} left`,
    inspireHeading: 'Dressing room',
    inspireFor: (left) => `for your ${left} needed`,
    toLand: (what) => `${what} to go.`,
    save: 'Save',
    saved: 'Saved',
    storyUnlocked: 'From the archive',
    comebackPrompt: 'Win today and the Comeback badge is yours.',
    noHabits: { text: 'Name the target: add habits', link: 'Habits →' },
    winKicker: (_n, time, habit) => ['Winning runs', time, habit].filter(Boolean).join(' · '),
    trophyRow: { name: 'Honours board', sub: 'Rank, milestones, steps, badges' },
    trophyEyebrow: 'Record › Trophy room',
    trophyTitle: 'Honours board',
    careerHeading: (wins) => `Career · ${plural(wins, 'win')}`,
    beltsHeading: 'Milestones · run',
    bestRun: (n) => `best run ${n}`,
    seasonHeading: (month) => `${month} · the season`,
    seasonLegend:
      'White is chased down, red fell short, dashed is a rain break, outlined is today.',
    seasonCell: {
      won: 'chased down',
      lost: 'fell short',
      rest: 'rain break',
      open: 'in play',
      today: 'today',
      future: 'to come',
    },
    storiesHeading: 'From the archive · unlocked by your run',
    storyLocked: (run) => `at run ${run}`,
    storyComebackLocked: 'after a lost day',
    storyRead: 'Read',
    badgesHeading: (earned, total) => `Badges · ${earned} of ${total}`,
    badges: {
      special: { name: 'Run Machine', how: "Win a week's powerplay" },
      comeback: { name: 'Comeback', how: 'Win right after a loss' },
      stepsWeek: { name: 'Between wickets', how: '10k steps all week' },
      early: { name: 'Early finish', how: 'All done before 18:00' },
      trainRecord: { name: 'Train record', how: 'Set a personal record' },
      underBudget: { name: 'Economy rate', how: 'Under budget for a week' },
      perfectWeek: { name: 'Perfect week', how: '7 not out, Monday to Sunday' },
      fundHalf: { name: 'Fund half-way', how: 'Half of a savings goal saved' },
      fundFull: { name: 'Fund full', how: 'A savings goal reached' },
    },
    motto: null,
  },
  launch: {
    run: (n) => (n === 1 ? 'day not out' : 'days not out'),
    left: (n) => `Need ${n} to win today`,
    start: () => 'needed to win today',
    won: 'Today is chased down',
    paused: 'Rain stopped play',
  },
  empty: {
    ...LAB_COPY.empty,
    history: {
      ...LAB_COPY.empty.history,
      title: 'Your first innings goes here',
      line: 'Every workout you finish is kept here, sets, time and records.',
    },
    training: {
      ...LAB_COPY.empty.training,
      title: 'The chase starts here',
      line: 'Finish a workout to see your strength, volume and muscles.',
    },
    goals: {
      ...LAB_COPY.empty.goals,
      title: 'Set your first target',
      line: 'A number to hit, a list of steps, or habits to keep up.',
    },
    session: {
      ...LAB_COPY.empty.session,
      title: 'Open with an exercise',
      line: 'Choose from the library, then log each set as you go.',
    },
  },
}

/** Words only the Chase's own panels use (its scoreboard, win moment and honours board). */
export const CHASE_WORDS = {
  target: 'Target',
  done: 'Done',
  need: 'Need',
  thisOver: 'This over',
  /** "2 needed · 6h 20m left · req. 1 every 3 hours". */
  matchLine: (need: number, left: string, every: string | null) =>
    [`${need} needed`, `${left} left`, every ? `req. ${every}` : null].filter(Boolean).join(' · '),
  stumps: 'Stumps. Nothing more to chase today.',
  paused: 'Rain stopped play',
  openHint: 'Open Habits to log or review',
  reviewOpensAt: (h: number) => `Review opens at ${hh(h)}`,
  powerplayMore: (n: number) => `${n} more for the Run Machine badge`,
  requiredRate: 'Required rate',
  currentRate: 'Current rate',
  aDayLeft: (days: number) => `a day, ${plural(days, 'day')} left`,
  lastDay: 'the last day of the month',
  budgetGone: 'budget gone',
  aDaySoFar: 'a day so far',
  winTarget: (target: number, spare: string | null) =>
    spare ? `Target ${target} reached with ${spare} to spare.` : `Target ${target} reached.`,
  sign: 'Delta XI',
  batting: 'Batting',
  best: 'Best',
  days: (n: number) => (n === 1 ? 'day' : 'days'),
  nextStop: (next: number | null) =>
    next === null
      ? 'No further milestone. Keep the innings going.'
      : next < 50
        ? `Next stop ${next}, then the fifty. Bat goes up at 50.`
        : next === 50
          ? 'Next stop the fifty. Bat goes up at 50.'
          : 'Next stop the hundred. Bat goes up at 100.',
  stepsHeading: 'Manhattan · steps · last 30',
  stepsCount: (hit: number, counted: number) => `${hit} of ${counted} at target`,
  stepsTarget: (k: number) => `Target ${k}k`,
  stepsLegend:
    'A grey dot is a wicket (a day under target). Dashed bars are rain breaks (no reading); today is outlined.',
  ladderMonth: (won: number, lost: number, rain: number) =>
    `This month: ${won} won, ${lost} lost${rain > 0 ? `, ${plural(rain, 'rain break')}` : ''}.`,
  milestoneLabel: (at: number) => (at === 50 ? 'Fifty' : at === 100 ? 'Hundred' : 'Wins'),
}
