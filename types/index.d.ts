export type Kind = 'bird' | 'plane' | 'ufo' | 'asteroid' | 'rock' | 'planet' | 'moon' | 'ringed' | 'flare'

export type Obstacle = { kind: Kind; x: number; y: number; drift: number }

export type Game = {
  status: 'waiting' | 'flying' | 'crashed' | 'arrived'
  ticks: number
  restTicks: number
  score: number
  best: number
  speed: number
  scroll: number
  x: number
  drift: number
  steering: -1 | 0 | 1
  steerTicks: number
  obstacles: Obstacle[]
  untilSpawn: number
  seed: number
}

export type Station = 'desk' | 'library' | 'archive' | 'meeting' | 'workshop' | 'server' | 'front' | 'door' | 'bed'

export type Mode =
  | 'idle'
  | 'think'
  | 'search'
  | 'read'
  | 'edit'
  | 'run'
  | 'delegate'
  | 'ask'
  | 'write'
  | 'report'
  | 'error'
  | 'home'
  | 'phone'
  | 'sleep'

export type Outfit = 'suit' | 'casual' | 'plain'

export type Activity = {
  station: Station
  mode: Mode
  headline: string
  tag: string
}

export type Scene = Activity & {
  from: Station
  isCarrying: boolean
  gathered: number
  say: string
  outfit: Outfit
  isTakingLong: boolean
}

export type Report = {
  status: 'none' | 'working' | 'ready' | 'ad' | 'limit' | 'open'
  answer: string
  adLeft: number
}

export type Plan = 'free' | 'paid'

export type ChoiceId = 'retry' | 'different' | 'continue' | 'dismiss' | 'call' | 'topup' | 'hangup'

export type Choice = { id: ChoiceId; label: string }

export type Situation = {
  kind: 'none' | 'problem' | 'home' | 'phone' | 'offline'
  title: string
  detail: string
  choices: Choice[]
}

declare module 'claude-code' {
  interface PluginState {
    'office-buddy': {
      scene: Scene
      report: Report
      plan: Plan
      log: string[]
      situation: Situation
      bestScore: number
      game: Game
    }
  }
}
