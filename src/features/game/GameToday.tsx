/**
 * Where each look draws the game on Today. TodayScreen asks for the slot; the look decides what
 * fills it (Lab: its plain verdict band and nothing else). The rules under every look are the same.
 */
import { useLook } from '../../themes/look'
import { VerdictBand } from '../habits/VerdictBand'
import { ChaseBoard, ChaseComeback, ChaseRank, DressingRoom, Powerplay } from './ChaseToday'
import { PracticeCard } from './PracticeCard'
import { BeltHero, ComebackCard, RankCard, TheWay, WeekPractice } from './RoadworkToday'
import { Scoreboard } from './Scoreboard'

/** The run, drawn large at the top of Today (the belt, the scoreboard). */
export function GameHero() {
  const look = useLook()
  if (look === 'chase') return <Scoreboard />
  return look === 'roadwork' ? <BeltHero /> : null
}

/** The day card at the top of Today. */
export function DayCard() {
  const look = useLook()
  if (look === 'chase') return <ChaseBoard />
  return look === 'roadwork' ? <PracticeCard /> : <VerdictBand />
}

/** The comeback after a lost day, then the look's inspiration panel. */
export function GameTop() {
  const look = useLook()
  if (look === 'chase')
    return (
      <>
        <ChaseComeback />
        <DressingRoom />
      </>
    )
  if (look === 'roadwork')
    return (
      <>
        <ComebackCard />
        <TheWay />
      </>
    )
  return null
}

/** This week's challenge (practice, powerplay). */
export function GameChallenge() {
  const look = useLook()
  if (look === 'chase') return <Powerplay />
  return look === 'roadwork' ? <WeekPractice /> : null
}

/** The career rank, under the goals. */
export function GameRank() {
  const look = useLook()
  if (look === 'chase') return <ChaseRank />
  return look === 'roadwork' ? <RankCard /> : null
}
