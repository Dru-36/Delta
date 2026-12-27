/**
 * Roadwork's library: real lines from swordsmen, fighters, trainers and Hajime no Ippo with their sources, and
 * short story recaps (our own summaries, labelled as such, never presented as quotes). Checked
 * before shipping.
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
  // verified: Newsweek, vol. 92, 1978 (also The Sunday Gleaner, 1 Oct 1978, "Ali Born Again", p. 15)
  // https://en.wikiquote.org/wiki/Muhammad_Ali
  // https://barrypopik.com/blog/suffer_now_and_live_the_rest_of_your_life_as_a_champion
  {
    id: 'ali-suffer-now',
    text: "I hated every minute of it. But I said to myself, 'Suffer now, and live the rest of your life as a champion.'",
    speaker: 'Muhammad Ali',
    source: 'On his training, in "Ali: Born Again!", Newsweek, 25 September 1978',
    tags: ['training', 'discipline', 'morning', 'goal'],
  },
  // verified: Playboy, Nov 1975 (the 1974 UPI wire version is longer; this is the 1975 wording)
  // https://quoteinvestigator.com/2014/11/01/life-view/
  // https://en.wikiquote.org/wiki/Muhammad_Ali
  {
    id: 'ali-fifty-twenty',
    text: 'The man who views the world at 50 the same as he did at 20 has wasted 30 years of his life.',
    speaker: 'Muhammad Ali',
    source: 'The Playboy Interview: Muhammad Ali (Lawrence Linderman), Playboy, November 1975',
    tags: ['milestone', 'goal', 'sunday'],
  },
  // verified: AP report of 19 Aug 1987. Not the later "punched in the mouth" form, which first
  // appears in print in 2004 (Quote Investigator). Tyson said it about Tyrell Biggs's fight plan.
  // https://quoteinvestigator.com/2021/08/25/plans-hit/
  // https://en.wikiquote.org/wiki/Mike_Tyson
  {
    id: 'tyson-plans',
    text: 'Everybody has plans until they get hit for the first time.',
    speaker: 'Mike Tyson',
    source: 'On Tyrell Biggs, Associated Press, 19 August 1987 ("Biggs has plans for Tyson")',
    tags: ['behind', 'lost-day'],
  },
  // verified: RTE report 1 Jul 2007; Sydney Morning Herald; Dawn (all after Holyfield v Savarese)
  // https://www.rte.ie/sport/boxing/2007/0701/219769-holyfielde
  // https://en.wikiquote.org/wiki/Evander_Holyfield
  {
    id: 'holyfield-five-times',
    text: 'I will not quit until I am a five-times world champion.',
    speaker: 'Evander Holyfield',
    source: 'After beating Lou Savarese, El Paso, 30 June 2007 (RTE, 1 July 2007)',
    tags: ['goal', 'comeback', 'milestone'],
  },
  // verified: New York Times, 18 Oct 2006, Vincent M. Mallozzi, "Fire Still Burns Inside Smokin'
  // Joe Frazier" (full text read via a BoxRec forum copy search result; NYT page itself blocked)
  // https://en.wikiquote.org/wiki/Joe_Frazier
  // https://boxrec.com/forum/viewtopic.php?p=628492
  {
    id: 'frazier-sound-body',
    text: 'A sound body keeps a sound mind.',
    speaker: 'Joe Frazier',
    source: 'The New York Times, 18 October 2006, "Fire Still Burns Inside Smokin\' Joe Frazier"',
    tags: ['training', 'rest', 'discipline', 'sunday'],
  },
  // verified (Japanese original): vol. 42 on four Japanese pages; ch. 378 from one reader answer;
  // anime scene on the fan wiki as New Challenger ep. 20. The English wording below is the form
  // on English quote pages and awaits a check against the official subtitle or Kodansha text.
  // https://bontoku.com/meigen-hajimenoipo
  // https://gendai.media/articles/-/32728
  // https://detail.chiebukuro.yahoo.co.jp/qa/question_detail/q12291968522
  // https://ippo.fandom.com/wiki/Episode_20_(Season_2)
  {
    id: 'kamogawa-hard-work',
    text: 'Not everyone who works hard is rewarded. But all those who succeed have worked hard.',
    speaker: 'Coach Kamogawa',
    source: 'Hajime no Ippo, vol. 42, ch. 378; anime: The Fighting! New Challenger, ep. 20 (2009)',
    tags: ['discipline', 'training', 'lost-day', 'behind', 'goal'],
  },
  // verified: the full text of Victor Harris's translation, The Water Book, closing lines. The sentence
  // runs on ("; tomorrow is your victory over lesser men"); only its first half is quoted.
  // https://archive.org/stream/MiyamotoMusashi-BookOfFiveRingsgoRinNoSho/Book_of_Five_Rings_djvu.txt
  {
    id: 'musashi-victory-yesterday',
    text: 'Today is victory over yourself of yesterday…',
    speaker: 'Miyamoto Musashi',
    source: 'The Book of Five Rings (The Water Book), translated by Victor Harris',
    tags: ['discipline', 'training', 'morning', 'lost-day', 'behind', 'goal'],
  },
  // verified: UFC.com, 27 October 2012, "GSP: In His Own Words", compiled by Thomas Gerbasi (said in 2006)
  // https://www.ufc.com/news/gsp-his-own-words
  {
    id: 'gsp-martial-artist',
    text: 'I consider myself a martial artist, and it’s like being a doctor – a doctor keeps studying all his career, and it’s the same thing for me.',
    speaker: 'Georges St-Pierre',
    source: 'In 2006, from "GSP: In His Own Words", UFC.com, 27 October 2012',
    tags: ['training', 'discipline', 'milestone', 'sunday'],
  },
  // verified: the same UFC.com collection (said in 2007)
  // https://www.ufc.com/news/gsp-his-own-words
  {
    id: 'gsp-earn-respect',
    text: 'you can win the title but you can not win the respect – you earn the respect',
    speaker: 'Georges St-Pierre',
    source: 'In 2007, from "GSP: In His Own Words", UFC.com, 27 October 2012',
    tags: ['goal', 'milestone', 'comeback'],
  },
  // verified: ESPN, 16 January 2025, Brett Okamoto.
  {
    id: 'khabib-sacrifice',
    text: 'People talk about discipline, but sometimes discipline is not enough.',
    speaker: 'Khabib Nurmagomedov',
    source: 'On sacrifice, to Brett Okamoto, ESPN, 16 January 2025',
    tags: ['discipline', 'training', 'behind'],
  },
]

export const STORIES: Story[] = [
  {
    id: 'braddock-1935',
    title: 'Braddock: from the docks to the title',
    summary:
      'James J. Braddock was a promising heavyweight until a run of defeats and repeated right-hand fractures left him working the docks and taking relief money during the Depression. In June 1934 he returned to the ring and knocked out John Griffin in the third round. In June 1935 he met the champion Max Baer, a heavy favourite, and won a 15-round decision. He later returned the relief money. A comeback does not need a plan beyond taking the next fight.',
    source: 'Wikipedia, "James J. Braddock"',
    unlockAtRun: 3,
  },
  {
    id: 'ali-ban-1967',
    title: 'Ali loses his licence',
    summary:
      'On 28 April 1967 Muhammad Ali, the heavyweight champion, refused induction into the US Army. The same day New York suspended his boxing licence and the WBA stripped his title. In June he was convicted of draft evasion and sentenced to five years, though he stayed free on appeal. For more than three years, from March 1967 to October 1970, he could not get a licence in any state. He could not do the thing he was best at.',
    source: 'Wikipedia, "Muhammad Ali"',
    unlockAtRun: 7,
  },
  {
    id: 'ali-return-1970',
    title: 'The return',
    summary:
      'Ali came back on 26 October 1970 against Jerry Quarry, after more than three years away, and won when Quarry was cut after three rounds. It was one fight, not a title, but it ended the layoff. Eight months later, on 28 June 1971, the US Supreme Court overturned his conviction by 8 to 0. The return was a small, concrete step taken before anyone knew it would be allowed to count for anything: get back in the ring, do the work, and see.',
    source: 'Wikipedia, "Muhammad Ali"',
    unlockAtRun: 14,
  },
  {
    id: 'ali-frazier-1971',
    title: 'The first defeat',
    summary:
      'On 8 March 1971 Ali met Joe Frazier at Madison Square Garden in the "Fight of the Century". Frazier won a unanimous decision, and it was the first professional loss of Ali\'s career. He had just come back from his exile and had been unbeaten when it began. Defeat arrived after the long return, not before it. It did not end his career: he fought on, and the fighters met twice more. A loss, even a famous one, is one result in a longer run.',
    source: 'Wikipedia, "Muhammad Ali" and "Thrilla in Manila"',
    unlockAtRun: 21,
  },
  {
    id: 'ali-norton-1973',
    title: 'The broken jaw',
    summary:
      "On 31 March 1973 Ken Norton beat Ali on a 12-round split decision and took the NABF title. Ali left for hospital with a broken jaw; his trainer Angelo Dundee said it broke in the first round, Norton's trainer Eddie Futch said the eleventh. On 10 September 1973 the two met again at the Forum in Inglewood and Ali won a close split decision. A bad night did not have to be the last word.",
    source: 'Wikipedia, "Muhammad Ali vs. Ken Norton"',
    unlockAtRun: 30,
  },
  {
    id: 'rumble-1974',
    title: 'The Rumble in the Jungle',
    summary:
      'On 30 October 1974 in Kinshasa, Zaire, Ali, a 4-to-1 underdog, met the unbeaten George Foreman. The fight had been delayed five weeks after Foreman was cut in sparring. From the second round Ali leaned on the ropes and covered up, letting Foreman punch his arms and body. Foreman tired, and in the eighth round Ali knocked him down and the referee stopped the fight. The plan was patience, not speed: do less per minute and outlast the other person.',
    source: 'Wikipedia, "The Rumble in the Jungle"',
    unlockAtRun: 50,
  },
  {
    id: 'manila-1975',
    title: 'Thrilla in Manila',
    summary:
      "Ali and Frazier met a third time on 1 October 1975 at the Araneta Coliseum, with the series at one win each. The fight started at 10 in the morning for television, in an arena so hot that Frazier put the ring temperature above 120 degrees Fahrenheit. It ended after round 14 when Frazier's chief second, Eddie Futch, asked the referee to stop it, and Ali won. Some days the job is simply to get through hard conditions to the end.",
    source: 'Wikipedia, "Thrilla in Manila"',
    unlockAtRun: 100,
  },
  {
    id: 'douglas-tyson-1990',
    title: 'Buster Douglas, 42 to 1',
    summary:
      'On 11 February 1990 in Tokyo, Buster Douglas faced the undefeated heavyweight champion Mike Tyson as a 42-to-1 underdog. His mother had died 23 days before the fight. Tyson put Douglas down in round 8, but Douglas got up. In round 10 an uppercut and four more punches put Tyson down for the first time in his career, and he was counted out. It is widely called the biggest upset in boxing history. The odds describe the crowd, not what you can do on the night.',
    source: 'Wikipedia, "Mike Tyson vs. Buster Douglas"',
    unlockAtRun: 150,
  },
  {
    id: 'foreman-moorer-1994',
    title: 'Foreman at 45',
    summary:
      'On 5 November 1994 in Las Vegas, 45-year-old George Foreman fought the champion Michael Moorer, who was 19 years younger. After nine rounds Foreman trailed on all three scorecards. In the tenth he knocked Moorer down with a right hand and won by knockout, taking the WBA and IBF titles. He became the oldest heavyweight champion in history and the first man to regain a world title 20 years after losing it.',
    source: 'Wikipedia, "Michael Moorer vs. George Foreman"',
    unlockAtRun: 200,
  },
  {
    id: 'takamura-hawk',
    title: 'Takamura against Hawk',
    summary:
      'In Hajime no Ippo, Mamoru Takamura reaches his first world title match, against the champion Bryan Hawk, after a gruelling weight cut. In the dressing room, Coach Kamogawa tells him that hard work is not always rewarded, but that everyone who has succeeded worked hard. Takamura goes out and fights; Hawk goes down and Takamura is named champion. The coach does not promise a reward. He points to the one part of the result that belongs to the person doing the work.',
    source:
      'Hajime no Ippo, vol. 42, ch. 378; anime (New Challenger) eps. 18-21, "Extreme Weight Control" to "Battle of Hawk"; ch. 396 for the result (fan wiki)',
    unlockAtRun: 365,
  },
]
