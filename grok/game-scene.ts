// 사무실 그림과 같은 말투로 게임을 그린다: 윤곽선 없이 면과 부드러운 그림자, 흰 말풍선 카드, 흑백
import { framesOf, GOAL, HEIGHT, paletteOf, SHIP, SHIP_TOP, WIDTH, ZONE_STARTS, zoneHeadline, zoneOf } from './game.ts'
import type { Game, Kind, Obstacle } from './game'
import { textWidth, translate } from './i18n.ts'
import type { Locale } from './i18n'

const SCALE = 6
export const SCENE_WIDTH = WIDTH * SCALE
export const SCENE_HEIGHT = HEIGHT * SCALE

const INK = '#191919'
const SUB = '#8b8b93'
const GROUND_TOP = 103

const num = (value: number) => Number(value.toFixed(1))

const DEFS = `<style>@media (prefers-reduced-motion: reduce){.calm-hidden{display:none}.calm-still{transform:none}}</style><defs>
  <linearGradient id="lead" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#3c3c42"/><stop offset="1" stop-color="#1b1b1e"/></linearGradient>
  <linearGradient id="mate" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfcfd5"/></linearGradient>
  <radialGradient id="head" cx="0.38" cy="0.3" r="0.85"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c4c4cc"/></radialGradient>
  <radialGradient id="sun"><stop offset="0" stop-color="#ffffff"/><stop offset="0.8" stop-color="#ffffff"/><stop offset="1" stop-color="#ececf0"/></radialGradient>
  <radialGradient id="glow"><stop offset="0.45" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
  <radialGradient id="flare"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f0f0f3"/><stop offset="1" stop-color="#b4b4bb"/></radialGradient>
  <filter id="tiny" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
  <clipPath id="planet-clip"><circle cx="17.5" cy="17.5" r="17.5"/></clipPath>
</defs>`

// 로켓 창문에는 사무실의 그 캐릭터가 타고 있다. 정장 차림의 넘긴 머리 그대로다
const pilot = `<circle cx="6.5" cy="5.6" r="2.5" fill="#fff"/>
  <circle cx="6.5" cy="5.7" r="1.75" fill="url(#head)"/>
  <path d="M4.75 5.5a1.75 1.75 0 0 1 3.5 -.1q-.3 -.65 -.75 -.9q-1.3 .15 -2.75 1z" fill="${INK}"/>
  <circle cx="6" cy="5.9" r=".22" fill="${INK}"/><circle cx="7.1" cy="5.9" r=".22" fill="${INK}"/>`

const drawShip = (game: Game, body: string, isLightSky: boolean) => {
  const flicker = 3.4 + Math.sin(game.ticks * 0.9) * 0.9 + Math.min(2.4, game.speed * 0.8)
  const flame = game.status === 'flying'
    ? `<path d="M4.7 12.6Q6.5 ${num(13 + flicker * 1.3)} 8.3 12.6z" fill="${isLightSky ? '#8b8b93' : '#ffffff'}" opacity="0.55"/>
       <path d="M5.5 12.6Q6.5 ${num(13 + flicker * 0.75)} 7.5 12.6z" fill="${isLightSky ? INK : '#ffffff'}"/>`
    : ''
  const fin = isLightSky ? '#55555c' : '#a9a9b1'
  const blast = game.status === 'crashed'
    ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
        const angle = (i / 8) * Math.PI * 2
        const reach = 7 + Math.min(game.restTicks, 20) * 0.5
        return `<circle cx="${num(6.5 + Math.cos(angle) * reach)}" cy="${num(7 + Math.sin(angle) * reach)}" r="${i % 2 === 0 ? 1.5 : 0.9}" fill="${isLightSky ? INK : '#ffffff'}" opacity="${num(Math.max(0.1, 1 - game.restTicks / 40))}"/>`
      }).join('')
    : ''

  return `<g transform="translate(${num(game.x * SCALE)} ${SHIP_TOP * SCALE}) scale(${SCALE})">
    <ellipse cx="6.8" cy="7.4" rx="6" ry="7.6" fill="#000" opacity="0.1" filter="url(#tiny)" transform="translate(0.6 0.6)"/>
    ${flame}
    <path d="M3.4 7.6L.2 13.2q-.3 1 .7 .9L3.6 12z" fill="${fin}"/>
    <path d="M9.6 7.6L12.8 13.2q.3 1 -.7 .9L9.4 12z" fill="${fin}"/>
    <rect x="4.6" y="11" width="3.8" height="1.9" rx=".6" fill="${fin}"/>
    <path d="M6.5 0C9.3 2.6 10 6.6 9.7 11.4q0 .6 -.6 .6H3.9q-.6 0 -.6 -.6C3 6.6 3.7 2.6 6.5 0z" fill="url(#${body})"/>
    ${pilot}
    ${blast}
  </g>`
}

const drawBird = (game: Game, body: string) => {
  const beat = Math.sin(game.ticks * 0.28)
  // 날개는 몸에서 길게 뻗어 위아래로 크게 친다
  const wing = (lift: number, tip: number) => `M6.6 5.7Q${num(tip - 3.5)} ${num(5.7 - lift * 5)} ${tip} ${num(5.6 - lift * 4.6)}Q${num(tip - 2)} 5.9 11 6.1z`

  return `<path d="${wing(beat * 0.85, 11.5)}" fill="${SUB}"/>
    <path d="M1.8 5.4Q5 4.7 9 5Q13 5.3 15 5.8Q12 6.9 8 6.9Q4.5 6.9 1.8 5.4z" fill="url(#${body})"/>
    <circle cx="2.7" cy="4.9" r="1.2" fill="url(#${body})"/>
    <path d="M1.7 4.5L0 5L1.7 5.4z" fill="${SUB}"/>
    <path d="M14.4 5.6L17 4.7L16.3 5.9L17 7.1z" fill="url(#${body})"/>
    <path d="${wing(beat, 13.5)}" fill="url(#${body})"/>`
}

const drawPlane = (game: Game, body: string) => {
  const blade = Math.abs(Math.cos(game.ticks * 1.1)) * 2.6

  return `<path d="M17.2 2.8L18.2 0h2l-.2 3z" fill="${SUB}"/>
    <rect x="1" y="2.4" width="20" height="2.4" rx="1.2" fill="url(#${body})"/>
    <path d="M8 4.4L13.4 4.4L10.6 7H8.8z" fill="${SUB}"/>
    <rect x=".3" y="${num(3.6 - blade)}" width=".6" height="${num(blade * 2)}" rx=".3" fill="${SUB}"/>
    ${[4.6, 6.6, 8.6, 10.6, 12.6, 14.6].map(x => `<circle cx="${x}" cy="3.2" r=".42" fill="${body === 'lead' ? '#fff' : INK}" opacity="0.75"/>`).join('')}`
}

const drawUfo = (game: Game, body: string) => {
  const lit = Math.floor(game.ticks / 7) % 3

  return `<ellipse cx="10.5" cy="3.8" rx="5" ry="3.8" fill="${body === 'lead' ? '#d8d8dd' : '#8b8b93'}"/>
    <ellipse cx="9" cy="2.6" rx="1.6" ry="1" fill="#fff" opacity="0.65"/>
    <ellipse cx="10.5" cy="6.2" rx="10.5" ry="2.6" fill="url(#${body})"/>
    ${[3, 6.75, 10.5, 14.25, 18].map((x, i) => `<circle cx="${x}" cy="6.4" r=".75" fill="${body === 'lead' ? '#fff' : INK}" opacity="${i % 3 === lit ? 1 : 0.3}"/>`).join('')}`
}

const blob = (w: number, h: number) =>
  `M${num(w * 0.3)} 0Q${num(w * 0.62)} ${num(-h * 0.06)} ${num(w * 0.82)} ${num(h * 0.14)}Q${w} ${num(h * 0.36)} ${num(w * 0.97)} ${num(h * 0.62)}Q${num(w * 0.92)} ${num(h * 0.92)} ${num(w * 0.6)} ${h}Q${num(w * 0.26)} ${num(h * 1.02)} ${num(w * 0.08)} ${num(h * 0.76)}Q${num(-w * 0.03)} ${num(h * 0.5)} ${num(w * 0.08)} ${num(h * 0.24)}Q${num(w * 0.15)} ${num(h * 0.05)} ${num(w * 0.3)} 0z`

const drawRock = (game: Game, body: string, w: number, h: number) => {
  const crater = body === 'lead' ? '#5d5d64' : '#b4b4bb'

  return `<g class="calm-still" transform="rotate(${num((game.ticks * 0.9) % 360)} ${w / 2} ${h / 2})">
    <path d="${blob(w, h)}" fill="url(#${body})"/>
    <circle cx="${num(w * 0.34)}" cy="${num(h * 0.36)}" r="${num(h * 0.15)}" fill="${crater}"/>
    <circle cx="${num(w * 0.68)}" cy="${num(h * 0.6)}" r="${num(h * 0.11)}" fill="${crater}"/>
  </g>`
}

const drawPlanet = () => `<circle cx="17.5" cy="17.5" r="17.5" fill="url(#mate)"/>
  <g clip-path="url(#planet-clip)" fill="#a9a9b1" opacity="0.55">
    <rect y="6" width="35" height="2.4"/><rect y="13" width="35" height="4"/><rect y="22" width="35" height="1.8"/><rect y="27.5" width="35" height="3"/>
  </g>`

const drawMoon = () => `<circle cx="13.5" cy="13.5" r="13.5" fill="url(#mate)"/>
  <circle cx="9" cy="9" r="3" fill="#c4c4cc"/><circle cx="18.5" cy="15" r="3.2" fill="#c4c4cc"/><circle cx="11" cy="20" r="2.1" fill="#c4c4cc"/>`

const drawRinged = () => `<g transform="rotate(-12 20.5 11.5)">
    <ellipse cx="20.5" cy="11.5" rx="19.6" ry="4.2" fill="none" stroke="#a9a9b1" stroke-width="1.7"/>
    <circle cx="20.5" cy="11.5" r="11" fill="url(#mate)"/>
    <path d="M.9 11.5a19.6 4.2 0 0 0 39.2 0" fill="none" stroke="#e8e8ec" stroke-width="1.7"/>
  </g>`

const drawFlare = (game: Game) => {
  const spin = (game.ticks * 3) % 360

  return `<g class="calm-still" transform="rotate(${spin} 6.5 6.5)">
    ${[0, 45, 90, 135, 180, 225, 270, 315].map(angle => `<rect x="6.1" y=".1" width=".8" height="2.4" rx=".4" fill="#ffffff" transform="rotate(${angle} 6.5 6.5)"/>`).join('')}
  </g><circle cx="6.5" cy="6.5" r="4.4" fill="url(#flare)"/>`
}

const drawObstacle = (game: Game, obstacle: Obstacle, body: string) => {
  const { width, height } = framesOf(obstacle.kind)[0]!
  const painters: Record<Kind, () => string> = {
    bird: () => drawBird(game, body),
    plane: () => drawPlane(game, body),
    ufo: () => drawUfo(game, body),
    asteroid: () => drawRock(game, body, width, height),
    rock: () => drawRock(game, body, width, height),
    planet: drawPlanet,
    moon: drawMoon,
    ringed: drawRinged,
    flare: () => drawFlare(game),
  }
  const isFlipped = obstacle.drift > 0 && (obstacle.kind === 'bird' || obstacle.kind === 'plane')
  const flip = isFlipped ? ` translate(${width} 0) scale(-1 1)` : ''

  return `<g transform="translate(${num(obstacle.x * SCALE)} ${num(obstacle.y * SCALE)}) scale(${SCALE})${flip}">${painters[obstacle.kind]()}</g>`
}

const drawStars = (game: Game, light: number) => {
  const count = Math.round((1 - light) * 46)
  const dots: string[] = []
  for (let i = 0; i < count; i += 1) {
    const x = (Math.imul(i + 1, 2654435761) >>> 25) % WIDTH
    const y = ((Math.imul(i + 7, 40503) >>> 4) + game.scroll * (0.12 + (i % 3) * 0.1)) % HEIGHT
    const twinkle = 0.35 + 0.55 * Math.abs(Math.sin(game.ticks * 0.03 + i))
    dots.push(`<circle cx="${x * SCALE}" cy="${num(y * SCALE)}" r="${i % 5 === 0 ? 1.8 : 1.1}" fill="#fff" opacity="${num(twinkle * (1 - light))}"/>`)
  }

  return dots.join('')
}

const drawClouds = (game: Game, zone: number, isLightSky: boolean) => {
  if (zone > 1) return ''
  const fill = isLightSky ? '#e6e6ea' : '#8b8b93'

  return [0, 1, 2, 3].map(i => {
    const span = HEIGHT + 60
    const y = ((i * 47 + 8 + game.scroll * 0.55) % span) - 20
    const x = ((i * 37 + 9) % (WIDTH + 12)) - 10

    return `<g transform="translate(${x * SCALE} ${num(y * SCALE)})" fill="${fill}" opacity="0.75">
      <rect x="0" y="16" width="130" height="24" rx="12"/><circle cx="46" cy="18" r="18"/><circle cx="82" cy="14" r="22"/>
    </g>`
  }).join('')
}

// 빠를수록 길고 많은 줄이 스쳐 지나가서 속도가 눈에 보인다
const drawSpeedLines = (game: Game, isLightSky: boolean) => {
  const extra = game.speed - 1.1
  if (extra <= 0 || game.status !== 'flying') return ''
  const count = Math.min(14, Math.round(extra * 9))
  const length = 24 + extra * 46
  const stroke = isLightSky ? INK : '#ffffff'

  return Array.from({ length: count }, (_, i) => {
    const x = ((Math.imul(i + 3, 2654435761) >>> 25) % WIDTH) * SCALE
    const y = ((i * 37 + game.scroll * 2.4) % (HEIGHT + 20)) * SCALE - 60

    return `<rect x="${x}" y="${num(y)}" width="1.6" height="${num(length)}" rx=".8" fill="${stroke}" opacity="0.16"/>`
  }).join('')
}

const drawSun = (game: Game, zone: number) => {
  if (zone !== 4) return ''
  const progress = Math.min(1, (game.score - ZONE_STARTS.sun) / (GOAL - ZONE_STARTS.sun))
  const radius = (8 + progress * 40) * SCALE
  const centerY = (-(8 + progress * 40) + progress * (8 + progress * 40 + 22)) * SCALE
  const rays = Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * 360 + game.ticks * 0.3
    const length = i % 2 === 0 ? 46 : 26

    return `<rect x="-2" y="${num(-radius - 14 - length)}" width="4" height="${length}" rx="2" fill="#ffffff" opacity="0.85" transform="rotate(${num(angle)})"/>`
  }).join('')

  return `<g id="sun-body" transform="translate(${SCENE_WIDTH / 2} ${num(centerY)})">
    <circle r="${num(radius * 1.55)}" fill="url(#glow)"/>${rays}<circle r="${num(radius)}" fill="url(#sun)"/>
  </g>`
}

// 출발지는 사무실 바닥과 같은 모양의 판이다
const drawGround = (game: Game) => {
  const top = (GROUND_TOP + game.scroll) * SCALE
  if (top > SCENE_HEIGHT + 40) return ''

  return `<g>
    <rect x="28" y="${num(top + 14)}" width="${SCENE_WIDTH - 56}" height="210" rx="22" fill="#000" opacity="0.1" filter="url(#tiny)"/>
    <rect x="22" y="${num(top + 10)}" width="${SCENE_WIDTH - 44}" height="210" rx="22" fill="#e1e1e6"/>
    <rect x="22" y="${num(top)}" width="${SCENE_WIDTH - 44}" height="210" rx="22" fill="#f4f4f6"/>
    <ellipse cx="${SCENE_WIDTH / 2}" cy="${num(top + 8)}" rx="62" ry="10" fill="#d8d8dd"/>
  </g>`
}

const card = (x: number, y: number, w: number, h: number) => `
  <rect x="${x}" y="${y + 3}" width="${w}" height="${h}" rx="14" fill="#000" opacity="0.13" filter="url(#tiny)"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff"/>`

const padded = (value: number) => String(Math.min(value, 9999))

// 긴 번역 문장은 카드 안에 들어가도록 글자를 줄인다
const fitSize = (text: string, room: number, size: number) => num(Math.min(size, room / textWidth(text)))

// 사무실 말풍선과 같은 카드: 굵은 제목과 회색 보조 문구
const statusCard = (game: Game, locale: Locale) => {
  const best = Math.max(game.best, game.score)
  const title = translate(locale, zoneHeadline(game.score))
  const detail = translate(locale, `고도 ${padded(game.score)} · 최고 ${padded(best)}`)

  return `${card(14, 14, 300, 62)}
    <text x="30" y="41" font-size="${fitSize(title, 268, 17)}" font-weight="700" letter-spacing="-0.2" fill="${INK}">${title}</text>
    <text x="30" y="62" font-size="${fitSize(detail, 268, 14)}" fill="${SUB}">${detail}</text>`
}

const centerCard = (locale: Locale, source: string, sourceDetail: string) => {
  const title = translate(locale, source)
  const detail = translate(locale, sourceDetail)
  const w = 340
  const x = (SCENE_WIDTH - w) / 2
  const y = 270

  return `${card(x, y, w, 84)}
    <text x="${SCENE_WIDTH / 2}" y="${y + 36}" text-anchor="middle" font-size="${fitSize(title, 308, 20)}" font-weight="700" letter-spacing="-0.2" fill="${INK}">${title}</text>
    <text x="${SCENE_WIDTH / 2}" y="${y + 62}" text-anchor="middle" font-size="${fitSize(detail, 308, 14)}" fill="${SUB}">${detail}</text>`
}

const messageCard = (game: Game, locale: Locale) => {
  if (game.status === 'waiting') return centerCard(locale, '출발 준비가 끝났어요', '스페이스나 클릭으로 발사해요')
  if (game.status === 'crashed') return centerCard(locale, '부딪혔어요', '스페이스나 클릭으로 다시 출발해요')
  if (game.status === 'arrived') return centerCard(locale, '태양에 도착했어요!', '연결이 돌아오면 사무실로 돌아가요')

  return ''
}

// 오른쪽 세로 막대: 땅에서 태양까지 어디쯤 왔는지 보여 준다
const progressRail = (game: Game, isLightSky: boolean) => {
  const top = 96
  const bottom = SCENE_HEIGHT - 28
  const y = bottom - (bottom - top) * Math.min(1, game.score / GOAL)
  const rail = isLightSky ? INK : '#ffffff'

  return `<rect x="${SCENE_WIDTH - 21}" y="${top}" width="4" height="${bottom - top}" rx="2" fill="${rail}" opacity="0.14"/>
    <circle cx="${SCENE_WIDTH - 19}" cy="${top}" r="6" fill="${rail}" opacity="0.4"/>
    <circle cx="${SCENE_WIDTH - 19}" cy="${num(y)}" r="6.5" fill="${rail}"/>`
}

export const renderGame = (game: Game, locale: Locale = 'ko') => {
  const { top, bottom, isLightSky } = paletteOf(game.score)
  const zone = zoneOf(game.score)
  const light = Number.parseInt(bottom.slice(1, 3), 16) / 255
  const body = isLightSky ? 'lead' : 'mate'

  const source = `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${locale}" width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" viewBox="0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}" font-family="'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif">
  ${DEFS}
  <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
  <rect width="${SCENE_WIDTH}" height="${SCENE_HEIGHT}" fill="url(#sky)"/>
  ${drawStars(game, light)}
  ${drawClouds(game, zone, isLightSky)}
  ${drawSun(game, zone)}
  <g class="calm-hidden">${drawSpeedLines(game, isLightSky)}</g>
  ${drawGround(game)}
  ${game.obstacles.map(one => drawObstacle(game, one, body)).join('')}
  ${drawShip(game, body, isLightSky)}
  ${progressRail(game, isLightSky)}
  ${statusCard(game, locale)}
  ${messageCard(game, locale)}
</svg>`

  return { source, width: SCENE_WIDTH, height: SCENE_HEIGHT }
}
