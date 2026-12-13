import { describe, expect, test } from 'claude-code/testing'

import { brightnessOf, framesOf, GOAL, launch, newGame, paletteOf, speedOf, steer, stepGame, WIDTH, ZONE_STARTS, zoneName } from './game'
import { renderGame } from './game-scene'
import type { Game, Kind, Obstacle } from './game'
import { letterOf, outfitFor, situationForError } from './problems'

// 수천 판을 돌리는 테스트는 바쁜 PC에서 기본 제한 5초를 넘길 수 있다
const SLOW_PC = { timeoutMs: 30000 }

const flying = (patch: Partial<Game> = {}): Game => ({ ...newGame(1), status: 'flying', untilSpawn: 1e9, ...patch })
const obstacle = (kind: Kind, x: number, y: number, drift = 0): Obstacle => ({ kind, x, y, drift })
const run = (game: Game, ticks: number) => {
  let next = game
  for (let i = 0; i < ticks && next.status === 'flying'; i += 1) next = stepGame(next)

  return next
}
// 화면에 보이는 장애물만 보고 살아남는 방향을 고르는, 앞날을 모르는 플레이어
const survives = (game: Game) => run({ ...game, untilSpawn: 1e9 }, 90).status !== 'crashed'
const playAhead = (seed: number) => {
  let game = launch(newGame(seed))
  while (game.status === 'flying') {
    // 시간이 오래 걸리지 않게 장애물이 가까울 때 다섯 틱마다 판단한다
    const isNear = game.obstacles.some(one => one.y > 20 && one.y < 110)
    if (isNear && game.ticks % 5 === 0) {
      const options = [game, steer(game, -1, 12), steer(game, 1, 12), steer(game, -1, 30), steer(game, 1, 30), steer(game, -1, 50), steer(game, 1, 50)]
      game = options.find(survives) ?? game
    }
    game = stepGame(game)
  }

  return game
}

describe('게임', () => {
  test('발사대에서 기다리다가 발사한다', async () => {
    const waiting = newGame(1)
    expect(stepGame(waiting).status).toBe('waiting')
    expect(stepGame(waiting).score).toBe(0)
    expect(launch(waiting).status).toBe('flying')
  })

  test('왼쪽과 오른쪽으로 움직이고 화면 밖으로 나가지 않는다', async () => {
    const start = flying()
    expect(run(steer(start, -1), 12).x < start.x).toBe(true)
    expect(run(steer(start, 1), 12).x > start.x).toBe(true)
    expect(run(steer(start, -1, 400), 200).x).toBe(0)
    expect(run(steer(start, 1, 400), 200).x).toBe(WIDTH - 13)
  })

  test('조종을 멈추면 곧 멈춘다', async () => {
    const stopped = run(steer(flying(), 1, 6), 40)
    expect(Math.abs(run(stopped, 1).x - stopped.x) < 0.01).toBe(true)
  })

  test('장애물은 위에서 아래로 내려온다', async () => {
    const start = flying({ obstacles: [obstacle('bird', 2, 10)] })
    expect(run(start, 10).obstacles[0]!.y > 10).toBe(true)
  })

  test('장애물에 부딪히면 끝나고 최고 점수를 남긴다', async () => {
    const crashed = run(flying({ score: 30, x: 40, obstacles: [obstacle('rock', 42, 60)] }), 60)
    expect(crashed.status).toBe('crashed')
    expect(crashed.best >= 30).toBe(true)
  })

  test('옆으로 피하면 살아남는다', async () => {
    const start = flying({ x: 40, obstacles: [obstacle('rock', 42, 60)] })
    expect(run(steer(start, 1, 25), 60).status).toBe('flying')
  })

  test('부딪힌 뒤 잠깐 기다려야 다시 발사한다', async () => {
    const crashed = { ...flying({ score: 80 }), status: 'crashed' as const, best: 80 }
    expect(launch(crashed)).toBe(crashed)
    const rested = { ...crashed, restTicks: 30 }
    expect(launch(rested).status).toBe('flying')
    expect(launch(rested).score).toBe(0)
    expect(launch(rested).best).toBe(80)
  })

  test('대기권, 성층권, 우주, 행성 지대, 태양 권역 순서로 지난다', async () => {
    expect(zoneName(0)).toBe('대기권')
    expect(zoneName(ZONE_STARTS.stratosphere)).toBe('성층권')
    expect(zoneName(ZONE_STARTS.space)).toBe('우주')
    expect(zoneName(ZONE_STARTS.planets)).toBe('행성 지대')
    expect(zoneName(ZONE_STARTS.sun)).toBe('태양 권역')
  })

  test('구간마다 맞는 장애물이 나온다', async () => {
    const kindsAt = (score: number) => {
      const seen = new Set<string>()
      let game = flying({ score, untilSpawn: 0, seed: 5 })
      for (let i = 0; i < 4000; i += 1) {
        game = stepGame({ ...game, score, status: 'flying' })
        game.obstacles.forEach(one => seen.add(one.kind))
        game = { ...game, obstacles: [] }
      }

      return [...seen].sort()
    }
    expect(kindsAt(50)).toEqual(['bird'])
    expect(kindsAt(150)).toEqual(['plane'])
    expect(kindsAt(250)).toEqual(['asteroid', 'rock', 'ufo'])
    expect(kindsAt(400)).toEqual(['moon', 'planet', 'ringed', 'rock'])
    expect(kindsAt(500)).toEqual(['asteroid', 'flare'])
  })

  test('실제 비행에서 우주에 들어서면 새와 비행기가 화면에 없고, UFO는 우주 전에 나오지 않는다', SLOW_PC, async () => {
    for (const seed of [1, 2, 3, 42, 1234]) {
      let game = launch(newGame(seed))
      while (game.score < ZONE_STARTS.planets) {
        // 부딪혀도 끝내지 않고 끝까지 날며 나오는 것만 살핀다
        game = { ...stepGame(game), status: 'flying' }
        const kinds = game.obstacles.filter(one => one.y > -20).map(one => one.kind)
        if (game.score >= ZONE_STARTS.space) {
          expect(kinds.includes('bird')).toBe(false)
          expect(kinds.includes('plane')).toBe(false)
        } else {
          expect(kinds.includes('ufo')).toBe(false)
        }
      }
    }
  })

  test('밝은 하늘에서 어두워졌다가 태양 앞에서 다시 밝아진다', async () => {
    expect(brightnessOf(0)).toBe(1)
    expect(brightnessOf(ZONE_STARTS.space)).toBe(0)
    expect(brightnessOf(ZONE_STARTS.planets)).toBe(0)
    expect(brightnessOf(GOAL) > 0.5).toBe(true)
    expect(brightnessOf(ZONE_STARTS.stratosphere) < 1).toBe(true)
    expect(brightnessOf(ZONE_STARTS.stratosphere) > 0).toBe(true)
  })

  test('어두운 하늘에는 밝은 그림, 밝은 하늘에는 어두운 그림을 쓴다', async () => {
    expect(paletteOf(0).isLightSky).toBe(true)
    expect(paletteOf(ZONE_STARTS.planets).isLightSky).toBe(false)
    expect(renderGame(flying({ obstacles: [obstacle('rock', 2, 2)] })).source.includes('fill="url(#lead)"')).toBe(true)
    expect(renderGame(flying({ score: ZONE_STARTS.planets, obstacles: [obstacle('rock', 2, 2)] })).source.includes('fill="url(#mate)"')).toBe(true)
  })

  test('고도가 오를수록 빨라진다', async () => {
    for (let score = 0; score < GOAL; score += 50) expect(speedOf(score + 50) > speedOf(score)).toBe(true)
    expect(speedOf(GOAL) > speedOf(0) * 4).toBe(true)
    // 뒤로 갈수록 더 가파르게 빨라진다
    expect(speedOf(GOAL) - speedOf(GOAL / 2) > speedOf(GOAL / 2) - speedOf(0)).toBe(true)
    expect(run(flying({ score: 400 }), 1).speed).toBe(speedOf(400))
  })

  test('빠를수록 우주선도 재빨라진다', async () => {
    const dash = (score: number) => Math.abs(run(steer(flying({ score, x: 40 }), 1, 8), 8).x - 40)
    expect(dash(500) > dash(0)).toBe(true)
  })

  test('UFO는 좌우로 흔들리며 내려온다', async () => {
    const passed = run(flying({ x: 80, obstacles: [obstacle('ufo', 20, 0)] }), 30).obstacles[0]!
    expect(passed.x !== 20).toBe(true)
    expect(passed.y > 0).toBe(true)
  })

  test('어느 구간에도 인공위성은 나오지 않는다', async () => {
    let game = flying({ untilSpawn: 0, seed: 11 })
    const seen = new Set<string>()
    for (const score of [50, 150, 250, 400, 500]) {
      for (let i = 0; i < 3000; i += 1) {
        game = stepGame({ ...game, score, status: 'flying' })
        game.obstacles.forEach(one => seen.add(one.kind))
        game = { ...game, obstacles: [] }
      }
    }
    expect(seen.has('satellite')).toBe(false)
    expect(seen.has('ufo')).toBe(true)
  })

  test('목표 고도에 닿으면 태양에 도착한다', async () => {
    expect(stepGame(flying({ score: GOAL })).status).toBe('arrived')
  })

  test('태양은 태양 권역에서 나타나 점점 커진다', async () => {
    const radiusAt = (score: number) => {
      const found = /id="sun-body"[^>]*>\s*<circle r="([\d.]+)"/.exec(renderGame(flying({ score })).source)

      return found ? Number(found[1]) : 0
    }
    expect(radiusAt(ZONE_STARTS.sun - 1)).toBe(0)
    expect(radiusAt(GOAL - 1) > radiusAt(ZONE_STARTS.sun + 30)).toBe(true)
  })

  const spawnsAt = (score: number, seed: number, rounds = 3000) => {
    const rows: Obstacle[][] = []
    let game = flying({ score, untilSpawn: 0, seed })
    for (let i = 0; i < rounds; i += 1) {
      game = stepGame({ ...game, score, status: 'flying', obstacles: [] })
      if (game.obstacles.length > 0) rows.push(game.obstacles)
    }

    return rows
  }

  test('장애물 위치가 구간마다 고르게 흩어지고 큰 행성도 양 끝에 묶이지 않는다', async () => {
    for (const score of [50, 150, 250, 400, 500]) {
      const xs = spawnsAt(score, 3).flat().map(one => Math.round(one.x))
      expect(new Set(xs).size > 30).toBe(true)
    }
    const planets = spawnsAt(400, 3, 20000).flat().filter(one => one.kind === 'planet').map(one => Math.round(one.x))
    expect(new Set(planets).size > 20).toBe(true)
  })

  test('옆으로 흐르는 속도도 판마다 다르다', async () => {
    const drifts = spawnsAt(50, 9).flat().map(one => Math.abs(one.drift).toFixed(2))
    expect(new Set(drifts).size > 10).toBe(true)
  })

  test('시작 시각이 1밀리초만 달라도 다른 판이 나온다', async () => {
    const firstX = (seed: number) => spawnsAt(50, seed, 1)[0]![0]!.x
    const xs = Array.from({ length: 40 }, (_, i) => firstX(1700000000 + i))
    expect(new Set(xs).size > 20).toBe(true)
  })

  test('고도가 오를수록 둘씩 내려오는 일이 많아지고 항상 지나갈 틈이 있다', SLOW_PC, async () => {
    const pairShare = (score: number) => {
      const rows = spawnsAt(score, 21, 20000)

      return rows.filter(row => row.length === 2).length / rows.length
    }
    expect(pairShare(560) > pairShare(10) * 2).toBe(true)
    for (const score of [10, 150, 250, 400, 560]) {
      for (const row of spawnsAt(score, 21, 20000).filter(pair => pair.length === 2)) {
        const [left, right] = [...row].sort((a, b) => a.x - b.x) as [typeof row[number], typeof row[number]]
        const edges = [left.x, right.x - (left.x + framesOf(left.kind)[0]!.width), WIDTH - (right.x + framesOf(right.kind)[0]!.width)]
        expect(Math.max(...edges) >= 28).toBe(true)
        expect(left.drift).toBe(right.drift)
      }
    }
  })

  test('같은 시드면 같은 판이 나온다', SLOW_PC, async () => {
    expect(playAhead(7).ticks).toBe(playAhead(7).ticks)
  })

  test('어려워져도 잘 피하면 태양까지 갈 수 있다', { timeoutMs: 30000 }, async () => {
    const seeds = Array.from({ length: 6 }, (_, i) => (i + 1) * 7919)
    const arrived = seeds.filter(seed => playAhead(seed).status === 'arrived').length
    expect(arrived >= 3).toBe(true)
  })

  test('사무실과 같은 벡터 그림과 카드로 그리고 구간 안내를 보여 준다', async () => {
    const { source } = renderGame(flying({ score: 400, obstacles: [obstacle('planet', -10, -5), obstacle('ringed', WIDTH - 8, 100), obstacle('moon', 40, 40)] }))
    expect(source.startsWith('<svg')).toBe(true)
    expect(source.includes('행성 사이를 지나고 있어요')).toBe(true)
    expect(source.includes('url(#head)')).toBe(true)
    expect(source.length < 131072).toBe(true)
  })

  test('상황마다 안내 카드가 바뀐다', async () => {
    expect(renderGame(newGame(1)).source.includes('출발 준비가 끝났어요')).toBe(true)
    expect(renderGame({ ...flying(), status: 'crashed' }).source.includes('부딪혔어요')).toBe(true)
    expect(renderGame({ ...flying({ score: GOAL }), status: 'arrived' }).source.includes('태양에 도착했어요')).toBe(true)
    expect(renderGame(flying()).source.includes('부딪혔어요')).toBe(false)
  })
})

describe('문제 안내', () => {
  test('토큰이 부족하면 퇴근한다', async () => {
    expect(situationForError('rate_limit').kind).toBe('home')
    expect(situationForError('billing_error').kind).toBe('home')
  })

  test('그 밖의 오류는 선택지를 준다', async () => {
    const situation = situationForError('server_error')
    expect(situation.kind).toBe('problem')
    expect(situation.choices.length > 0).toBe(true)
  })

  test('선택지는 A부터 매긴다', async () => {
    expect(letterOf(0)).toBe('A')
    expect(letterOf(2)).toBe('C')
  })
})

describe('모델별 캐릭터', () => {
  test('Opus는 정장, Sonnet은 캐주얼', async () => {
    expect(outfitFor('claude-opus-5-5')).toBe('suit')
    expect(outfitFor('claude-sonnet-5-5')).toBe('casual')
    expect(outfitFor('claude-haiku-5-5')).toBe('plain')
  })
})
