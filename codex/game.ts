// 발사대에서 태양까지 위로 오르는 게임의 규칙. 그림은 game-scene.ts가 그린다.
import type { Game, Kind, Obstacle } from '../types'

export const WIDTH = 96
export const HEIGHT = 120
export const GOAL = 600
export const TICKS_PER_SECOND = 60
export const ZONE_STARTS = { stratosphere: 120, space: 200, planets: 330, sun: 470 } as const

export const SHIP_TOP = 88
const TICKS_PER_POINT = 6
const START_SPEED = 0.9
const MAX_SPEED = 4.2
const SPEED_CURVE = 1.35
const SHIP_TOP_SPEED = 1.35
const SHIP_SPEED_PER_SPEED = 0.55
const UFO_SWAY = 0.95
const UFO_SWAY_RATE = 0.075
const SHIP_ACCEL = 0.2
const SHIP_DRAG = 0.78
const STEER_TICKS = 12
const RESTART_AFTER_TICKS = 24
const LAST_SPAWN_SCORE = 570
const SKY_CLEAR_POINTS = 20
const MAX_SUN_SKY = 0.68

const bitmap = (rows: string[]) => {
  const width = Math.max(...rows.map(row => row.length))

  return { width, height: rows.length, rows: rows.map(row => row.padEnd(width, '.')) }
}

type Sprite = ReturnType<typeof bitmap>

const mirrored = (sprite: Sprite): Sprite => ({ ...sprite, rows: sprite.rows.map(row => [...row].reverse().join('')) })

// 그려서 만드는 원: 띠, 분화구처럼 비울 칸은 keep이 정한다
const disc = (radius: number, keep: (x: number, y: number) => boolean) => {
  const rows: string[] = []
  for (let y = -radius; y <= radius; y += 1) {
    let row = ''
    for (let x = -radius; x <= radius; x += 1) row += x * x + y * y <= radius * radius + radius * 0.6 && keep(x, y) ? '#' : '.'
    rows.push(row)
  }

  return bitmap(rows)
}

export const SHIP = bitmap([
  '......#......',
  '.....###.....',
  '.....###.....',
  '....#####....',
  '....#####....',
  '...##...##...',
  '...##.#.##...',
  '...##...##...',
  '...#######...',
  '...#######...',
  '..#########..',
  '.###.###.###.',
  '###..###..###',
  '##...###...##',
  '#.....#.....#',
])

// 그림과 별개로 부딪힘을 판단하는 모양: 칠해진 칸끼리 겹치면 부딪힌 것이다
const SPRITES = {
  bird: [
    bitmap([
      '.........##......',
      '........###......',
      '.......####......',
      '.##....###.......',
      '#.##..###........',
      '#################',
      '...############.#',
      '.....#####.....##',
      '.................',
      '.................',
    ]),
    bitmap([
      '.................',
      '.................',
      '.................',
      '.##..............',
      '#.##.............',
      '#################',
      '...############.#',
      '.....#####.....##',
      '.......###.......',
      '........##.......',
    ]),
  ],
  plane: [
    bitmap([
      '..................##.',
      '.................###.',
      '.#..#################',
      '#####.#.#.#.##########',
      '.#..###############..',
      '.......#####.........',
      '.........###.........',
    ]),
  ],
  ufo: [
    bitmap([
      '........#####........',
      '.......#######.......',
      '......#########......',
      '.....###########.....',
      '.###################.',
      '#####################',
      '#####################',
      '.###################.',
      '...###############...',
    ]),
  ],
  asteroid: [
    bitmap([
      '.....######.....',
      '...##########...',
      '..###..#######..',
      '.###....#######.',
      '####....###..###',
      '#####..###....##',
      '##############.#',
      '.###..#########.',
      '..##...#######..',
      '...###.######...',
      '.....######.....',
    ]),
    bitmap([
      '.....######.....',
      '...##########...',
      '..#######..###..',
      '.#######....###.',
      '##..##......####',
      '#....###...#####',
      '##..###.########',
      '.##########..##.',
      '..########....#.',
      '...########..#..',
      '.....######.....',
    ]),
  ],
  rock: [
    bitmap([
      '..#####..',
      '.#######.',
      '###..####',
      '###..####',
      '#########',
      '.###.###.',
      '..#####..',
    ]),
  ],
  // 가로줄 무늬가 있는 큰 행성
  planet: [disc(17, (x, y) => (y + 40) % 6 !== 0 || (x + y) % 5 === 0)],
  // 분화구가 있는 행성
  moon: [disc(13, (x, y) => {
    const isHole = (cx: number, cy: number, r: number) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    return !isHole(-4, -4, 3) && !isHole(5, 2, 3) && !isHole(-2, 7, 2)
  })],
  // 비스듬한 고리가 있는 행성: 고리 앞쪽은 행성을 가로지르고 그 바로 위에 틈이 있다
  ringed: [bitmap(Array.from({ length: 23 }, (_, row) => {
    const y = row - 11
    let line = ''
    for (let x = -20; x <= 20; x += 1) {
      const tilted = y + x * 0.22
      const ellipse = (x / 20) ** 2 + (tilted / 4.5) ** 2
      const isRing = ellipse <= 1 && ellipse >= 0.62
      const isPlanet = x * x + y * y <= 121 + 6
      const isFront = tilted > 0
      const isGap = isPlanet && isFront && ellipse > 0.42 && ellipse < 0.62
      line += (isRing && (isFront || !isPlanet)) || (isPlanet && !isGap) ? '#' : '.'
    }
    return line
  }))],
  flare: [
    bitmap([
      '.....#.#.....',
      '..#...#...#..',
      '...#.###.#...',
      '....#####....',
      '#..#######..#',
      '.###########.',
      '..#########..',
      '.###########.',
      '#..#######..#',
      '....#####....',
      '...#.###.#...',
      '..#...#...#..',
      '.....#.#.....',
    ]),
    bitmap([
      '......#......',
      '.#....#....#.',
      '...#.###.#...',
      '....#####....',
      '...#######...',
      '.###########.',
      '##.#######.##',
      '.###########.',
      '...#######...',
      '....#####....',
      '...#.###.#...',
      '.#....#....#.',
      '......#......',
    ]),
  ],
} as const

export type { Game, Kind, Obstacle }

const ZONE_NAMES = ['대기권', '성층권', '우주', '행성 지대', '태양 권역'] as const
const ZONE_HEADLINES = ['대기권을 지나고 있어요', '성층권을 오르고 있어요', '우주를 날고 있어요', '행성 사이를 지나고 있어요', '태양에 다가가고 있어요'] as const

export const zoneOf = (score: number) =>
  score < ZONE_STARTS.stratosphere ? 0 : score < ZONE_STARTS.space ? 1 : score < ZONE_STARTS.planets ? 2 : score < ZONE_STARTS.sun ? 3 : 4

export const zoneName = (score: number) => ZONE_NAMES[zoneOf(score)]

export const zoneHeadline = (score: number) => ZONE_HEADLINES[zoneOf(score)]

const between = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

// 하늘 밝기: 1은 대낮, 0은 깜깜한 우주. 대기권을 벗어나며 어두워졌다가 태양 앞에서 다시 밝아진다
export const brightnessOf = (score: number) => {
  if (score < ZONE_STARTS.sun - 30) return 1 - between(score, 60, ZONE_STARTS.space)

  // 끝까지 회색 하늘로 남겨서 흰 태양이 배경에 묻히지 않게 한다
  return between(score, ZONE_STARTS.sun - 30, GOAL) * MAX_SUN_SKY
}

const hexOf = (level: number) => {
  const part = Math.round(Math.min(255, Math.max(0, level))).toString(16).padStart(2, '0')

  return `#${part}${part}${part}`
}

// 흑백만 쓴다. 밝기가 반을 넘으면 그림을 어둡게, 아니면 밝게 칠한다
export const paletteOf = (score: number) => {
  const light = brightnessOf(score)
  const level = 25 + light * 230

  return { top: hexOf(level - 14), bottom: hexOf(level), isLightSky: light > 0.5 }
}

export const newGame = (seed: number, best = 0): Game => ({
  status: 'waiting',
  ticks: 0,
  restTicks: 0,
  score: 0,
  best,
  speed: START_SPEED,
  scroll: 0,
  x: Math.floor((WIDTH - SHIP.width) / 2),
  drift: 0,
  steering: 0,
  steerTicks: 0,
  obstacles: [],
  untilSpawn: 70,
  seed: seed >>> 0 || 1,
})

// 재현 가능한 난수: 같은 시드면 같은 판이 나와서 테스트할 수 있다
const nextRandom = (seed: number) => (seed + 0x6d2b79f5) >>> 0
const pick = (seed: number, count: number) => {
  // 시드가 비슷해도(시작 시각처럼) 전혀 다른 값이 나오도록 섞는다
  let mixed = Math.imul(seed ^ (seed >>> 15), seed | 1)
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)

  return ((mixed ^ (mixed >>> 14)) >>> 0) % count
}

// 스페이스, 위 화살표, 클릭으로 발사하고 끝난 뒤 다시 시작한다
export const launch = (game: Game): Game => {
  if (game.status === 'waiting') return { ...game, status: 'flying' }
  if (game.status === 'flying' || game.restTicks < RESTART_AFTER_TICKS) return game

  return { ...newGame(game.seed, Math.max(game.best, game.score)), status: 'flying' }
}

// 패널은 키를 뗀 신호를 받지 못해서 한 번 누르면 잠깐 움직이는 것으로 한다
export const steer = (game: Game, direction: -1 | 1, ticks = STEER_TICKS): Game =>
  game.status === 'flying' ? { ...game, steering: direction, steerTicks: Math.max(game.steerTicks, ticks) } : game

export const stopSteering = (game: Game): Game => ({ ...game, steering: 0, steerTicks: 0 })

export const framesOf = (kind: Kind): readonly Sprite[] => SPRITES[kind]

const spriteOf = (obstacle: Obstacle, ticks: number) => {
  const frames = framesOf(obstacle.kind)
  const frame = frames[Math.floor(ticks / 10) % frames.length]!

  // 새와 비행기는 날아가는 쪽을 본다
  return obstacle.drift > 0 && (obstacle.kind === 'bird' || obstacle.kind === 'plane') ? mirrored(frame) : frame
}

// 칠해진 픽셀끼리 겹칠 때만 부딪힌 것으로 본다
const touches = (game: Game, obstacle: Obstacle) => {
  const sprite = spriteOf(obstacle, game.ticks)
  const shipX = Math.round(game.x)
  const x = Math.round(obstacle.x)
  const y = Math.round(obstacle.y)
  for (let row = Math.max(SHIP_TOP, y); row < Math.min(SHIP_TOP + SHIP.height, y + sprite.height); row += 1) {
    for (let col = Math.max(shipX, x); col < Math.min(shipX + SHIP.width, x + sprite.width); col += 1) {
      if (SHIP.rows[row - SHIP_TOP]![col - shipX] === '#' && sprite.rows[row - y]![col - x] === '#') return true
    }
  }

  return false
}

const CHOICES: readonly (readonly [Kind, number])[][] = [
  [['bird', 0.42], ['bird', 0.3]],
  [['plane', 0.8], ['plane', 0.55]],
  [['asteroid', 0.22], ['rock', 0.34], ['ufo', 0], ['ufo', 0]],
  [['planet', 0], ['ringed', 0], ['moon', 0], ['rock', 0.3]],
  [['flare', 0.3], ['flare', 0.48], ['asteroid', 0.2]],
]
const GAP_TICKS: readonly (readonly [number, number])[] = [[36, 26], [34, 24], [28, 22], [30, 22], [24, 18]]
const GAP_SHRINK = 0.35
const COMPANION_PERCENT = { start: 10, end: 60 } as const
const COMPANION_MAX_WIDTH = 24
const COMPANION_MAX_LAG = 16
const COMPANION_TRIES = 4
// 장애물이 둘이어도 우주선이 지나갈 틈은 남긴다
const PASSAGE = 28

const leavesPassage = (one: { x: number; width: number }, other: { x: number; width: number }) => {
  const [left, right] = one.x <= other.x ? [one, other] : [other, one]
  const between = right.x - (left.x + left.width)
  if (between < 0) return false

  return Math.max(left.x, between, WIDTH - (right.x + right.width)) >= PASSAGE
}

// 고도가 오를수록 장애물이 둘씩 내려오는 일이 많아진다
const companionOf = (first: Obstacle, score: number, zone: number, startSeed: number): { obstacle?: Obstacle; seed: number } => {
  let seed = nextRandom(startSeed)
  const percent = COMPANION_PERCENT.start + (COMPANION_PERCENT.end - COMPANION_PERCENT.start) * Math.min(1, score / GOAL)
  const kinds = CHOICES[zone]!.map(([kind]) => kind).filter(kind => kind !== 'ufo' && framesOf(kind)[0]!.width <= COMPANION_MAX_WIDTH)
  if (first.kind === 'ufo' || kinds.length === 0 || pick(seed, 100) >= percent) return { seed }

  seed = nextRandom(seed)
  const kind = kinds[pick(seed, kinds.length)]!
  const sprite = framesOf(kind)[0]!
  const taken = { x: first.x, width: framesOf(first.kind)[0]!.width }
  for (let i = 0; i < COMPANION_TRIES; i += 1) {
    seed = nextRandom(seed)
    const x = pick(seed, WIDTH - sprite.width + 1)
    if (!leavesPassage(taken, { x, width: sprite.width })) continue
    seed = nextRandom(seed)

    // 같은 쪽으로 흘러야 사이의 틈이 줄어들지 않는다
    return { obstacle: { kind, x, y: first.y - pick(seed, COMPANION_MAX_LAG), drift: first.drift }, seed }
  }

  return { seed }
}

const spawn = (game: Game): Pick<Game, 'obstacles' | 'seed' | 'untilSpawn'> => {
  const zone = zoneOf(game.score)
  let seed = nextRandom(game.seed)
  const [kind, speed] = CHOICES[zone]![pick(seed, CHOICES[zone]!.length)]!
  const sprite = framesOf(kind)[0]!
  seed = nextRandom(seed)
  // 큰 행성은 일부가 화면 밖으로 나갈 수 있지만 어디에 있어도 옆으로 지나갈 길이 남는다
  const isBig = sprite.width > COMPANION_MAX_WIDTH
  const minX = isBig ? -Math.floor(sprite.width * 0.3) : 0
  const maxX = isBig ? WIDTH - Math.ceil(sprite.width * 0.7) : WIDTH - sprite.width
  const x = minX + pick(seed, maxX - minX + 1)
  seed = nextRandom(seed)
  const pace = speed * ((60 + pick(seed, 81)) / 100)
  seed = nextRandom(seed)
  const drift = pick(seed, 2) === 0 ? -pace : pace
  const first: Obstacle = { kind, x, y: -sprite.height, drift }
  const { obstacle: second, seed: afterCompanion } = companionOf(first, game.score, zone, seed)
  seed = nextRandom(afterCompanion)
  const [gap, extra] = GAP_TICKS[zone]!
  // 고도가 오를수록 다음 장애물이 더 빨리 나온다
  const gapTicks = (gap + pick(seed, extra)) * (1 - GAP_SHRINK * Math.min(1, game.score / GOAL))

  return {
    obstacles: second ? [...game.obstacles, first, second] : [...game.obstacles, first],
    seed,
    untilSpawn: sprite.height + gapTicks * game.speed,
  }
}

// 고도가 오를수록 빨라지고, 위로 갈수록 더 가파르게 빨라진다
export const speedOf = (score: number) => START_SPEED + (MAX_SPEED - START_SPEED) * Math.min(1, score / GOAL) ** SPEED_CURVE

export const stepGame = (game: Game): Game => {
  if (game.status === 'waiting') return { ...game, ticks: game.ticks + 1 }
  if (game.status !== 'flying') return { ...game, ticks: game.ticks + 1, restTicks: game.restTicks + 1 }

  const ticks = game.ticks + 1
  const score = game.score + (ticks % TICKS_PER_POINT === 0 ? 1 : 0)
  const speed = speedOf(score)
  // 빨라진 만큼 우주선도 더 재빨라져서 피할 수 있게 한다
  const topSpeed = SHIP_TOP_SPEED + (speed - START_SPEED) * SHIP_SPEED_PER_SPEED
  const steering = game.steerTicks > 0 ? game.steering : 0
  const drift = Math.max(-topSpeed, Math.min(topSpeed, game.drift * SHIP_DRAG + steering * SHIP_ACCEL * 2 * (topSpeed / SHIP_TOP_SPEED)))
  const x = Math.max(0, Math.min(WIDTH - SHIP.width, game.x + drift))
  const obstacles = game.obstacles
    .map(one => ({
      ...one,
      y: one.y + speed,
      // UFO는 좌우로 흔들리며 내려온다
      x: one.x + (one.kind === 'ufo' ? Math.sin(one.y * UFO_SWAY_RATE) * UFO_SWAY : one.drift),
    }))
    .filter(one => one.y < HEIGHT && one.x > -60 && one.x < WIDTH + 60)

  let next: Game = {
    ...game,
    ticks,
    score,
    speed,
    scroll: game.scroll + speed,
    x,
    drift,
    steerTicks: Math.max(0, game.steerTicks - 1),
    steering: game.steerTicks > 1 ? game.steering : 0,
    obstacles,
    untilSpawn: game.untilSpawn - speed,
  }
  // 우주에 들어갈 때는 하늘의 비행기와 새가 모두 빠져나간 뒤라야 한다
  const isClearingSky = score >= ZONE_STARTS.space - SKY_CLEAR_POINTS && score < ZONE_STARTS.space
  if (next.untilSpawn <= 0 && score < LAST_SPAWN_SCORE && !isClearingSky) next = { ...next, ...spawn(next) }

  const finish = (status: Game['status']): Game => ({ ...next, status, best: Math.max(next.best, next.score) })
  if (next.obstacles.some(one => touches(next, one))) return finish('crashed')
  if (next.score >= GOAL) return finish('arrived')

  return next
}
