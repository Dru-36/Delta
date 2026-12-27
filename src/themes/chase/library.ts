/**
 * The Chase's library: real lines from Virat Kohli, Rahul Dravid, MS Dhoni, Sachin Tendulkar and
 * Gary Kirsten with their sources, and short story recaps of real run chases and comebacks (our
 * own summaries, labelled as such, never presented as quotes). Checked before shipping.
 */
export type Quote = { id: string; text: string; speaker: string; source: string; tags: string[] }
export type Story = {
  id: string
  title: string
  summary: string
  source: string
  unlockAtRun: number
}

export const QUOTES: Quote[] = [
  // verified: The Cricket Monthly, "This is Virat", interview by Nagraj Gollapudi, 3 June 2015 (text read)
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-respect-bad-times',
    text: 'Respect the bad times when they come and not be broken by it.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['behind', 'lost-day', 'comeback'],
  },
  // verified: same interview, on the changes he made after the 2012 IPL
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-eat-train-right',
    text: 'So I made a conscious effort that I am going to eat right. I am going to train right.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['training', 'discipline'],
  },
  // verified: same interview
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-daily-routine',
    text: 'I am a freak for keeping things clean. Keeping my room stacked up nicely and stuff like that is part of my daily routine now.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['morning', 'discipline'],
  },
  // verified: same interview, on switching off away from the field
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-switch-off',
    text: 'You need to switch off. You need to get away from it.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['rest', 'sunday'],
  },
  // verified: same interview, on the 2014 England tour
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-enjoyed-my-cricket',
    text: 'I should not have put so much pressure on myself. I should have enjoyed my cricket.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['lost-day', 'behind', 'comeback'],
  },
  // verified: same interview, on chasing
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-goal-concentration',
    text: 'When you have a goal to achieve is when your concentration is at your best.',
    speaker: 'Virat Kohli',
    source: '"This is Virat", interview by Nagraj Gollapudi, The Cricket Monthly, 3 June 2015',
    tags: ['goal', 'training'],
  },
  // verified: Scroll.in, 10 Sept 2022 (text read); the ESPNcricinfo match story carries it in its
  // headline: "Time away from game taught me a lot, when I came back I wasn't desperate"
  // https://scroll.in/field/1032489/the-real-significance-of-virat-kohlis-71st-international-century-beyond-the-122-runs
  // https://espncricinfo.com/story/afg-vs-ind-asia-cup-2022-virat-kohli-after-71st-century-time-away-from-game-taught-me-a-lot-1333657
  {
    id: 'kohli-wasnt-desperate',
    text: "When I came back, I wasn't desperate.",
    speaker: 'Virat Kohli',
    source: 'After his 122* v Afghanistan, Asia Cup, 8 September 2022 (Scroll.in; ESPNcricinfo)',
    tags: ['comeback', 'rest'],
  },
  // verified: Scroll.in, "Virat Kohli after international century No 71" and the ESPN version of the
  // same remark (search result text); Scroll article read in full
  // https://scroll.in/field/1032489/the-real-significance-of-virat-kohlis-71st-international-century-beyond-the-122-runs
  // https://scroll.in/field/1032413/virat-kohli-after-international-century-no-71-when-i-came-back-from-break-i-wasnt-desperate
  {
    id: 'kohli-how-tired',
    text: 'I was refreshed. I understood after taking a break how tired actually I was mentally and physically.',
    speaker: 'Virat Kohli',
    source: 'After his 122* v Afghanistan, Asia Cup, 8 September 2022 (Scroll.in; ESPNcricinfo)',
    tags: ['rest', 'sunday', 'comeback'],
  },
  // verified: cricket.com.au, 2 Dec 2018, "The passion and the power of Virat Kohli" (Adam Burnett;
  // text read), from his press conference in Brisbane before the first T20I
  // https://www.cricket.com.au/news/3291474/the-passion-and-the-power-of-virat-kohli
  {
    id: 'kohli-work-hard-at-practice',
    text: 'I focus on what I need to do, which is work hard at practice, think where the team needs to head, and help my teammates as much as possible.',
    speaker: 'Virat Kohli',
    source: 'Press conference, Brisbane, before the first T20I (cricket.com.au, 2 December 2018)',
    tags: ['training', 'discipline'],
  },
  // verified: ANI report 19 May 2026 (The Tribune, text read); CricTracker and RCB carry the same words
  // https://www.tribuneindia.com/news/sports/im-wired-to-want-more-responsibility-kohli-on-his-mindset/
  // https://www.crictracker.com/cricket-news/virat-kohli-reflects-on-leadership-fitness-and-purpose-at-rcb-innovation-lab-indian-sports-summit-powered-by-leaders-4323/
  {
    id: 'kohli-refinement',
    text: "I don't really call it sacrifice. People term it that way when you let go of things, but I see it as refinement.",
    speaker: 'Virat Kohli',
    source:
      'On his fitness routine, RCB Innovation Lab Indian Sports Summit, 19 May 2026 (ANI via The Tribune)',
    tags: ['discipline', 'training', 'morning'],
  },
  // verified: Kohli's Instagram post of 12 May 2025 as carried by Deccan Herald (PTI), Al Jazeera, cricket.com.au
  // https://www.deccanherald.com/sports/cricket/virat-kohli-announces-retirement-from-test-cricket-shares-heartfelt-post-on-instagram-3536138
  // https://www.aljazeera.com/sports/2025/5/12/virat-kohli-announces-retirement-from-test-cricket
  // https://www.cricket.com.au/news/4263415/virat-kohli-announces-retirement-from-test-cricket-india-joins-rohit-sharma-batting-great-14-year-career
  {
    id: 'kohli-tested-shaped',
    text: "It's tested me, shaped me, and taught me lessons I'll carry for life.",
    speaker: 'Virat Kohli',
    source:
      'Instagram post announcing his Test retirement, 12 May 2025 (Deccan Herald; Al Jazeera; cricket.com.au)',
    tags: ['milestone', 'comeback'],
  },
  // verified: same Instagram post, same three outlets
  // https://www.deccanherald.com/sports/cricket/virat-kohli-announces-retirement-from-test-cricket-shares-heartfelt-post-on-instagram-3536138
  // https://www.cricket.com.au/news/4263415/virat-kohli-announces-retirement-from-test-cricket-india-joins-rohit-sharma-batting-great-14-year-career
  {
    id: 'kohli-quiet-grind',
    text: 'The quiet grind, the long days, the small moments that no one sees but that stay with you forever.',
    speaker: 'Virat Kohli',
    source:
      'Instagram post announcing his Test retirement, 12 May 2025 (Deccan Herald; cricket.com.au)',
    tags: ['training', 'discipline', 'milestone'],
  },
  // verified: ESPNcricinfo, 23 July 2020, Dravid on WV Raman's Inside Out podcast (ESPN mirror, text read)
  // https://www.espn.in/cricket/story/_/id/29522998/rahul-dravid-cricket-batsman-averages-50-failed-lot-more-succeeded
  {
    id: 'dravid-switch-on-off',
    text: "The ability to switch on and switch off - between balls and when you're playing and also off the field - is a very important skill.",
    speaker: 'Rahul Dravid',
    source: 'On the Inside Out podcast with WV Raman, ESPNcricinfo, 23 July 2020',
    tags: ['rest', 'sunday'],
  },
  // verified: same ESPNcricinfo piece
  // https://www.espn.in/cricket/story/_/id/29522998/rahul-dravid-cricket-batsman-averages-50-failed-lot-more-succeeded
  {
    id: 'dravid-worrying-drains',
    text: "Learning from what happened on the day is something - you can spend time reflecting and learning, and you must do that if you're constantly looking to learn and do better. But worrying about it all day or keeping it in your head just drains you.",
    speaker: 'Rahul Dravid',
    source: 'On the Inside Out podcast with WV Raman, ESPNcricinfo, 23 July 2020',
    tags: ['lost-day', 'rest'],
  },
  // verified: same ESPNcricinfo piece (also its headline)
  // https://www.espn.in/cricket/story/_/id/29522998/rahul-dravid-cricket-batsman-averages-50-failed-lot-more-succeeded
  {
    id: 'dravid-fail-more',
    text: 'In cricket you fail a lot more than you succeed.',
    speaker: 'Rahul Dravid',
    source: 'On the Inside Out podcast with WV Raman, ESPNcricinfo, 23 July 2020',
    tags: ['behind', 'lost-day'],
  },
  // verified: same ESPNcricinfo piece
  // https://www.espn.in/cricket/story/_/id/29522998/rahul-dravid-cricket-batsman-averages-50-failed-lot-more-succeeded
  {
    id: 'dravid-your-journey',
    text: "You can't compare yourself with other people - at the end of the day it's your journey, so just be the best that you can be.",
    speaker: 'Rahul Dravid',
    source: 'On the Inside Out podcast with WV Raman, ESPNcricinfo, 23 July 2020',
    tags: ['goal', 'behind', 'milestone'],
  },
  // verified: ESPNcricinfo, 29 March 2012, interview by Sharda Ugra (ESPN mirror, text read)
  // https://www.espn.in/cricket/story/_/id/22327763/played-top-level-hard-settle-second-best
  {
    id: 'dravid-never-give-up',
    text: "All your career, you're taught to never never give up. You're fighting, you keep improving, you always think you can sort out problems.",
    speaker: 'Rahul Dravid',
    source:
      '"When you\'ve played at the top, it\'s hard to settle for second-best", interview by Sharda Ugra, ESPNcricinfo, 29 March 2012',
    tags: ['comeback', 'behind', 'training'],
  },
  // verified: farewell speech at Wankhede, 16 Nov 2013, quoting his father; Business Standard (IANS)
  // full text and India TV News full text agree on this line
  // https://www.business-standard.com/article/news-ians/full-text-of-sachin-s-farewell-speech-113111600689_1.html
  // https://www.indiatvnews.com/sports/cricket/read-the-full-farewell-speech-that-sachin-tendulkar-gave-on-reti-9599.html
  {
    id: 'tendulkar-chase-your-dreams',
    text: "Chase your dreams, don't give up, the path will be difficult.",
    speaker: "Sachin Tendulkar (his father's words, in his farewell speech)",
    source:
      'Farewell speech, Wankhede Stadium, 16 November 2013 (Business Standard/IANS; India TV News)',
    tags: ['goal', 'comeback', 'behind'],
  },
  // verified: BCCI.tv, "I continued to chase my dream: Sachin", 2 April 2011 (text read)
  // https://www.bcci.tv/news/article/i-continued-to-chase-my-dream-sachin
  {
    id: 'tendulkar-biggest-dream',
    text: 'I felt it was extremely important to chase my dreams and my biggest dream was this.',
    speaker: 'Sachin Tendulkar',
    source: 'After winning the World Cup, Mumbai, 2 April 2011 (BCCI.tv)',
    tags: ['milestone', 'goal'],
  },
  // verified: BCCI.tv, "Focus is on process: MSD", 18 Feb 2011, press conference at Mirpur before the
  // opening match of the World Cup (text read)
  // https://www.bcci.tv/news/article/focus-is-on-process-msd
  {
    id: 'dhoni-process',
    text: "In terms of expectations, it can't get much better. But we have to think of the process more than the result.",
    speaker: 'MS Dhoni',
    source: 'Press conference, Mirpur, 18 February 2011 (BCCI.tv)',
    tags: ['discipline', 'training', 'goal'],
  },
  // verified: Cricinfo interview by Siddhartha Vaidyanathan and Nagraj Gollapudi, 24 March 2008
  // (ESPN mirror, text read)
  // https://africa.espn.com/cricket/story/_/id/22894218/if-there-commitment-victory-me
  {
    id: 'dhoni-commitment',
    text: "I believe in giving more than 100% on the field and I don't really worry about the result if there's great commitment on the field. That's victory for me.",
    speaker: 'MS Dhoni',
    source:
      '"If there\'s commitment, that\'s victory for me", interview, ESPNcricinfo, 24 March 2008',
    tags: ['goal', 'discipline'],
  },
  // verified: cricket.com.au, 4 Sept 2014, "'I am never in a hurry': Dhoni", from his interview with
  // Mark Nicholas for All Out Cricket (text read)
  // https://www.cricket.com.au/news/3259711/i-am-never-in-a-hurry-dhoni
  {
    id: 'dhoni-never-in-a-hurry',
    text: 'What matters is staying in. I am never in a hurry.',
    speaker: 'MS Dhoni',
    source: 'Interview with Mark Nicholas, All Out Cricket (cricket.com.au, 4 September 2014)',
    tags: ['behind', 'goal'],
  },
  // verified: same interview and article
  // https://www.cricket.com.au/news/3259711/i-am-never-in-a-hurry-dhoni
  {
    id: 'dhoni-each-day',
    text: 'Assume nothing. Each day is different.',
    speaker: 'MS Dhoni',
    source: 'Interview with Mark Nicholas, All Out Cricket (cricket.com.au, 4 September 2014)',
    tags: ['morning', 'lost-day'],
  },
  // verified: BCCI.tv, "For Sachin a Test is a 7-day affair", Centurion, 20 Dec 2010 (text read)
  // https://www.bcci.tv/news/article/for-sachin-a-test-is-a-7-day-affair
  {
    id: 'kirsten-every-ball',
    text: 'He never takes one ball for granted in the practice session. He tries to hit it perfectly all the time.',
    speaker: 'Gary Kirsten, on Sachin Tendulkar',
    source: 'Interview, Centurion, 20 December 2010 (BCCI.tv)',
    tags: ['training', 'discipline'],
  },
  // verified: same BCCI.tv interview
  // https://www.bcci.tv/news/article/for-sachin-a-test-is-a-7-day-affair
  {
    id: 'kirsten-every-day',
    text: 'He treats every cricketing day with humility and respect and works as hard as he can on his game.',
    speaker: 'Gary Kirsten, on Sachin Tendulkar',
    source: 'Interview, Centurion, 20 December 2010 (BCCI.tv)',
    tags: ['morning', 'training'],
  },
]

export const STORIES: Story[] = [
  // verified: Scroll.in, 17 Oct 2016, excerpt from Vijay Lokapally's "Driven" (read); Wikipedia
  // "Virat Kohli" for the 90
  // https://scroll.in/field/819218/the-day-virat-kohli-came-of-age-at-the-batting-crease-was-the-day-after-his-father-died
  {
    id: 'kohli-kotla-2006',
    title: 'The morning after',
    summary:
      'In December 2006 an 18-year-old Virat Kohli finished a day on 40 not out for Delhi against Karnataka in the Ranji Trophy at the Kotla, with Delhi five wickets down and in trouble. That night his father, Prem Kohli, died. In the morning Kohli spoke to his coach, Raj Kumar Sharma, then told his captain he wanted to play, and he batted on. He was given out for 90, ten short of a hundred, and left for the cremation. His partner Punit Bisht made 156. The next job did not get smaller, but it was a job he could still do.',
    source: 'Scroll.in (excerpt from "Driven" by Vijay Lokapally); Wikipedia, "Virat Kohli"',
    unlockAtRun: 3,
  },
  // verified: BCCI.tv, "An act that inspired millions" (read, includes physio Andrew Leipus's account)
  // https://www.bcci.tv/news/article/an-act-that-inspired-millions
  {
    id: 'kumble-jaw-2002',
    title: 'Kumble and the broken jaw',
    summary:
      'During the 2002 Test against the West Indies at the Antigua Recreation Ground, Anil Kumble fractured his jaw. The first X-ray was inconclusive. A dentist wired his teeth to hold the jaw in place, and the physio, Andrew Leipus, improvised a strapping that closed it further. Kumble had decided he would go back on the field, and he walked out to bowl with his face bandaged. He dismissed Brian Lara. R Ashwin later said it showed the country and the world the courage and resolve he had. Some days the work is a smaller, stranger version of the usual one, and still counts.',
    source: 'BCCI.tv, "An act that inspired millions"',
    unlockAtRun: 7,
  },
  // verified: Wisden (3 Apr 2020, read): 134 runs in 10 innings, lost 3-1 after Lord's; Deccan Herald
  // (read): five Tests, top score 39, Anderson four times
  // https://www.wisden.com/cricket-news/england-tour-in-2014-lowest-point-in-my-career-kohli
  // https://www.deccanherald.com/sports/kohli-buries-2014-ghosts-685321.html
  {
    id: 'kohli-england-2014',
    title: 'Kohli in England, 2014',
    summary:
      "Virat Kohli went to England in 2014 as a rising star and came home with 134 runs from 10 innings in five Tests, with a top score of 39. James Anderson dismissed him four times, and he kept getting into trouble outside off stump. India won at Lord's, then lost the series 3-1. Years later Kohli called it the lowest point of his career. He said he had been too focused on doing well personally and had stopped thinking about what the team needed. A bad run is data. The useful part is what you change next.",
    source: 'Wisden, 3 April 2020; Deccan Herald',
    unlockAtRun: 14,
  },
  // verified: cricket.com.au, 2 Dec 2018 (read): 692 runs in four Tests, first tourist in 86 years to
  // make four centuries in a series in Australia; The Cricket Monthly, 3 June 2015 (read)
  // https://www.cricket.com.au/news/3291474/the-passion-and-the-power-of-virat-kohli
  // https://www.thecricketmonthly.com/story/877745/this-is-virat
  {
    id: 'kohli-australia-2014',
    title: 'Australia, 2014-15',
    summary:
      'Months after England, Virat Kohli toured Australia and scored 692 runs in the four Tests of the 2014-15 series. It included four centuries, making him the first touring batsman in 86 years to score four hundreds in a series in Australia. Asked about it the following June, he said that after England he had been disappointed with himself, that he had put too much pressure on himself and made the series seem bigger than it was. The comeback was not a new technique so much as a lighter grip on the same one.',
    source: 'cricket.com.au, 2 December 2018; The Cricket Monthly, 3 June 2015',
    unlockAtRun: 21,
  },
  // verified: ESPNcricinfo scorecard (ESPN Africa mirror, read) for the figures; Wikipedia "2002
  // NatWest Series" for the date; Al Jazeera (Reuters, 18 Mar 2012, read) for "highest successful chase"
  // https://africa.espn.com/cricket/series/8569/scorecard/66292
  // https://en.wikipedia.org/wiki/2002_NatWest_Series
  // https://www.aljazeera.com/amp/sports/2012/3/18/kohli-smacks-another-century-for-india
  {
    id: 'natwest-2002',
    title: "Lord's, 2002: chasing 326",
    summary:
      "In the NatWest Series final at Lord's on 13 July 2002, England made 325 for 5 behind Marcus Trescothick (109) and Nasser Hussain (115). India's openers added 106 inside 15 overs, Sourav Ganguly making 60 off 43, but five wickets fell for 40 runs and India were 146 for 5. Yuvraj Singh (69) and Mohammad Kaif then added 121 for the sixth wicket. Kaif finished on 87 not out, and India won by two wickets with three balls left. It remained India's highest successful chase until 2012.",
    source:
      'ESPNcricinfo scorecard, England v India, NatWest Series final, 2002; Al Jazeera (Reuters), 18 March 2012',
    unlockAtRun: 30,
  },
  // verified: BCCI.tv match report (read) and Al Jazeera/Reuters report, 18 Mar 2012 (read)
  // https://www.bcci.tv/news/article/match-report-ind-v-pak-match-5
  // https://www.aljazeera.com/amp/sports/2012/3/18/kohli-smacks-another-century-for-india
  {
    id: 'kohli-asia-cup-2012',
    title: '183 against Pakistan',
    summary:
      'At Mirpur on 18 March 2012 Pakistan made 329 for 6 in the Asia Cup, with openers Mohammad Hafeez and Nasir Jamshed adding 224. India lost Gautam Gambhir for a duck from the second ball. Virat Kohli added 133 with Sachin Tendulkar and then drove the chase with Rohit Sharma. He made 183 off 148 balls, the highest score in Asia Cup history, with 22 fours and a six. India won by six wickets with 13 balls left, the highest run chase in their history at that point. The target felt huge only until it was split into overs.',
    source: 'BCCI.tv match report; Al Jazeera (Reuters), 18 March 2012',
    unlockAtRun: 50,
  },
  // verified: cricket.com.au match report, 19 Jan 2021 (Andrew Ramsey, read)
  // https://www.cricket.com.au/news/match-report/australia-india-day-five-fourth-test-gabba-brisbane-scorecard-highlights-live-weather-updates/2021-01-19
  {
    id: 'gabba-2021',
    title: 'The Gabba, 2021',
    summary:
      "India went to the last Test in Brisbane with injuries forcing them to rebuild their side. Set 328 on the final day, they were bowled at by a strong Australian attack on a worn pitch. Shubman Gill made 91, Cheteshwar Pujara took blows to the body and helmet in a 56 from 211 balls, and Rishabh Pant finished on 89 not out from 138, adding 53 in 55 balls with the debutant Washington Sundar. India won by three wickets with three overs to spare. It was their first Test win at the Gabba, and Australia's first defeat there since 1988.",
    source: 'cricket.com.au match report, 19 January 2021',
    unlockAtRun: 100,
  },
  // verified: Scroll.in, 10 Sept 2022 (read): 122 off 61, 71st international century, six weeks off;
  // Al Jazeera (AFP, 28 Aug 2022, read): no international century since November 2019, skipped the
  // West Indies and Zimbabwe tours, "first time in 10 years I have not touched a bat in a month"
  // https://scroll.in/field/1032489/the-real-significance-of-virat-kohlis-71st-international-century-beyond-the-122-runs
  // https://www.aljazeera.com/sports/2022/8/28/indias-virat-kohli-admits-run-drought-impacted-mental-health
  {
    id: 'kohli-drought-2022',
    title: 'The drought ends',
    summary:
      "Virat Kohli's 70th international century came in November 2019, and then there were none for nearly three years. In the middle of 2022 he skipped tours of the West Indies and Zimbabwe and said that for the first time in ten years he had not touched a bat for a month. He came back to the Asia Cup, and against Afghanistan in the UAE he made 122 not out off 61 balls: his 71st hundred. Afterwards he said he had come back without desperation, and that he had not realised how tired he was until he stopped. The break was part of the training.",
    source: 'Scroll.in, 10 September 2022; Al Jazeera (AFP), 28 August 2022',
    unlockAtRun: 150,
  },
  // verified: cricket.com.au, 24 Oct 2022 (read); Outlook India, 24 Oct 2022 (read)
  // https://www.cricket.com.au/news/3316172/my-best-innings-kohli-hails-magnitude-of-mcg-epic
  // https://www.outlookindia.com/sports/-i-will-count-this-one-higher-says-virat-kohli-after-his-82-not-out-helps-india-beat-pakistan-at-mcg-news-232195
  {
    id: 'kohli-mcg-2022',
    title: '82 not out at the MCG',
    summary:
      'On 23 October 2022, in front of 90,293 people at the MCG, India chased 160 against Pakistan in their T20 World Cup opener and were 31 for 4. Virat Kohli was 12 off 21 at one stage. He and Hardik Pandya (40 off 37) then added 113 for the fourth wicket. Kohli said later that the plan came down to taking on Haris Rauf, and 16 were needed from the last six balls. He finished 82 not out off 53 balls, and R Ashwin hit the winning run off the final ball. Kohli called it his best T20 innings.',
    source: 'cricket.com.au, 24 October 2022; Outlook India, 24 October 2022',
    unlockAtRun: 200,
  },
  // verified: ESPNcricinfo scorecard, Wankhede final (ESPN scorecard page, read); BCCI.tv (read)
  // https://www.espn.com/cricket/series/8039/scorecard/433606
  // https://www.bcci.tv/news/article/i-continued-to-chase-my-dream-sachin
  {
    id: 'world-cup-2011',
    title: 'Wankhede, 2 April 2011',
    summary:
      "Sri Lanka made 274 for 6 in the 2011 World Cup final at the Wankhede Stadium. India lost Virender Sehwag for 0 in the first over and Sachin Tendulkar for 18, and were 31 for 2. Gautam Gambhir made 97 from 122 balls and Virat Kohli 35. MS Dhoni walked in at 114 for 3 and finished on 91 not out from 79 balls, putting on 109 with Gambhir. India reached 277 for 4 in 48.2 overs, won by six wickets, and Dhoni was named Player of the Match. It was India's first World Cup in 28 years.",
    source: 'ESPNcricinfo scorecard, India v Sri Lanka, World Cup final, 2011; BCCI.tv',
    unlockAtRun: 365,
  },
]
