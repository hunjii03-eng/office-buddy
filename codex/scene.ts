import type { Activity, Mode, Outfit, Scene, Station } from '../types'
import { textWidth, translate, widthOf } from './i18n.ts'
import type { Locale } from './i18n.ts'

// 바닥 격자 좌표: x는 오른쪽 아래, y는 왼쪽 아래, z는 위로 간다
type Point = readonly [number, number]

const SPOTS: Record<Station, { at: Point; via: Point[]; face: number }> = {
  desk: { at: [4.9, 6.4], via: [], face: 1 },
  library: { at: [1.9, 4], via: [[3.4, 6.4]], face: -1 },
  archive: { at: [3.2, 1.9], via: [[3.4, 6.4]], face: 1 },
  server: { at: [7.5, 2], via: [[7, 6.4]], face: 1 },
  workshop: { at: [3.3, 8.2], via: [], face: -1 },
  meeting: { at: [6.6, 8.3], via: [], face: 1 },
  front: { at: [5.2, 8.6], via: [], face: 0 },
  door: { at: [9.1, 3.7], via: [[7, 6.4]], face: 1 },
  bed: { at: [2.2, 2.1], via: [[3.4, 6.4]], face: -1 },
}

const SECONDS_PER_CELL = 0.22
const U = 28
const INK = '#191919'
const SUB = '#8b8b93'
const FACE_TOP = '#ffffff'
const FACE_LEFT = '#f0f0f3'
const FACE_RIGHT = '#e1e1e6'
export const INITIAL: Scene = {
  station: 'desk',
  from: 'desk',
  mode: 'idle',
  headline: '잠깐 쉬고 있어요',
  tag: '',
  isCarrying: false,
  gathered: 0,
  say: '',
  outfit: 'plain',
  isTakingLong: false,
}

export const LONG_WAIT_LINE = '잠시만 더 기다려주세요'
const NOT_WORKING: readonly Mode[] = ['idle', 'ask', 'report', 'error', 'home', 'phone', 'sleep']

export type Presence = 'online' | 'busy' | 'away' | 'offline'

// 색만으로 구분하지 않도록 상태마다 점 안의 무늬도 다르다
const PRESENCE: Record<Presence, { label: string; color: string; glyph: string }> = {
  online: { label: '온라인', color: '#3f9142', glyph: '<path d="M-2 0.1L-0.6 1.6L2.1 -1.5" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  busy: { label: '작업 중', color: '#c4314b', glyph: '' },
  away: { label: '자리 비움', color: '#e0a100', glyph: '<path d="M0 -2.2V0.3L1.7 1.4" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>' },
  offline: { label: '오프라인', color: '#8b8b93', glyph: '<circle r="2.4" fill="#fff"/>' },
}

// 일하는 동안은 작업 중, 자면 자리 비움, 퇴근하면 오프라인, 나머지는 바로 말을 걸 수 있는 온라인이다
export const presenceOf = ({ mode }: Pick<Scene, 'mode'>): Presence => {
  if (mode === 'sleep') return 'away'
  if (mode === 'home' || mode === 'phone') return 'offline'

  return NOT_WORKING.includes(mode) ? 'online' : 'busy'
}

export const presenceLabel = (presence: Presence) => PRESENCE[presence].label

export const presenceDot = (presence: Presence) =>
  `<circle r="6" fill="#fff"/><circle r="4.6" fill="${PRESENCE[presence].color}"/>${PRESENCE[presence].glyph}`

// 사용자의 답을 기다리거나 일이 끝난 뒤에는 기다려 달라고 하지 않는다
export const showsLongWait = (scene: Scene) => scene.isTakingLong && !NOT_WORKING.includes(scene.mode)

export const activityFor = (tool: string, input: Record<string, unknown>): Activity => {
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : '')
  const fileName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? ''

  switch (tool) {
    case 'WebSearch':
      return { station: 'library', mode: 'search', headline: '자료를 찾고 있어요', tag: text('query') }
    case 'WebFetch': {
      const host = /^[a-z]+:\/\/([^/]+)/i.exec(text('url'))?.[1] ?? '웹'
      return { station: 'library', mode: 'search', headline: '글을 가져오고 있어요', tag: host }
    }
    case 'Read':
      return { station: 'archive', mode: 'read', headline: '파일을 읽고 있어요', tag: fileName(text('file_path')) }
    case 'Grep':
    case 'Glob':
      return { station: 'archive', mode: 'read', headline: '문서를 뒤져보고 있어요', tag: text('pattern') }
    case 'Skill':
    case 'ToolSearch':
      return { station: 'archive', mode: 'read', headline: '매뉴얼을 보고 있어요', tag: text('skill') || text('query') }
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return {
        station: 'workshop',
        mode: 'edit',
        headline: '파일을 고치고 있어요',
        tag: fileName(text('file_path') || text('notebook_path')),
      }
    case 'Bash':
    case 'PowerShell':
      return {
        station: 'server',
        mode: 'run',
        headline: '명령을 실행하고 있어요',
        tag: text('description') || text('command').split(/\s+/)[0] || '',
      }
    case 'Agent':
      return { station: 'meeting', mode: 'delegate', headline: '동료에게 일을 맡기고 있어요', tag: text('description') }
    case 'AskUserQuestion':
      return { station: 'desk', mode: 'ask', headline: '답을 기다리고 있어요', tag: '' }
  }

  if (tool.includes('Browser') || tool.includes('chrome')) {
    return { station: 'library', mode: 'search', headline: '웹페이지를 살펴보고 있어요', tag: tool.split('__').pop() ?? '' }
  }

  return { station: 'archive', mode: 'read', headline: `${tool.split('__').pop()} 도구를 쓰고 있어요`, tag: '' }
}

export const isGathering = (mode: Mode) => mode === 'search' || mode === 'read'

// 할 일이 없으면 구석 침대에 가서 잔다. 새 일이 들어오면 다른 활동으로 바뀌면서 일어나 걸어 나온다
export const SLEEPING: Activity = { station: 'bed', mode: 'sleep', headline: '할 일이 없어서 자고 있어요', tag: '' }

// 책상에서 쉬고 있을 때만 잔다. 멈춘 직후나 보고서를 들고 있을 때는 깨어 있는다
export const isResting = (scene: Scene) => scene.mode === 'idle' && scene.station === 'desk' && scene.headline === INITIAL.headline

export const fallAsleep = (scene: Scene): Scene => (isResting(scene) ? advance(scene, SLEEPING) : scene)

export const advance = (scene: Scene, next: Activity, patch: Partial<Scene> = {}): Scene => {
  const isSame = scene.station === next.station && scene.mode === next.mode && scene.tag === next.tag
  if (isSame) return { ...scene, headline: next.headline, ...patch }

  // next가 INITIAL이어도 복장은 벗겨지지 않는다
  return { ...scene, ...next, outfit: scene.outfit, from: scene.station, isCarrying: false, say: '', ...patch }
}

export const logLine = (activity: Activity) =>
  `${activity.headline}${activity.tag ? ` · ${activity.tag}` : ''}`

// 말풍선 폭에 맞게 줄을 나눈다
export const wrapText = (text: string, perLine: number, maxLines: number) => {
  const lines: string[] = []
  let current = ''
  let used = 0
  for (const ch of text) {
    if (used + widthOf(ch) > perLine) {
      // 낱말 중간이면 앞의 빈칸에서 끊는다. 빈칸이 너무 앞에 있으면 그 자리에서 끊는다
      const space = ch === ' ' ? current.length : current.lastIndexOf(' ')
      const keepsWord = space > current.length / 2
      lines.push(keepsWord ? current.slice(0, space) : current)
      current = keepsWord ? current.slice(space).trimStart() : ''
      used = textWidth(current)
      if (ch === ' ' && current === '') continue
    }
    current += ch
    used += widthOf(ch)
  }
  if (current !== '') lines.push(current)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, -1)}…`

  return kept
}

// 터미널 색상 코드, 제어문자, 반쯤 잘린 이모지는 XML에 들어가면 그림 전체를 깨뜨린다
const UNDRAWABLE = /\u001b\[[0-9;?]*[ -/]*[@-~]|[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udfff]/gu

const escapeXml = (text: string) =>
  text.replace(UNDRAWABLE, '').replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)

// 글자 수가 아니라 폭으로 자른다: 영문은 한글보다 좁아서 더 많이 들어간다
const clip = (text: string, max: number) => {
  if (textWidth(text) <= max) return text
  let kept = ''
  for (const ch of text) {
    if (textWidth(kept + ch) > max - 1) break
    kept += ch
  }

  return `${kept}…`
}

// 오른쪽 끝을 원점으로 그리는 상태 이름표
export const presencePill = (presence: Presence, locale: Locale) => {
  const label = translate(locale, PRESENCE[presence].label)
  const w = 34 + textWidth(label) * 12

  return `<rect x="${-w}" y="0" width="${w}" height="26" rx="13" fill="#f4f4f6"/>
  <g transform="translate(${-w + 14} 13)">${presenceDot(presence)}</g>
  <text x="${-w + 24}" y="17.2" font-size="12" font-weight="600" fill="${INK}">${escapeXml(label)}</text>`
}

const iso = (x: number, y: number, z = 0): Point => [320 + (x - y) * U, 140 + ((x + y) * U) / 2 - z * U]

const points = (list: Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

// 면과 같은 색의 둥근 선을 둘러서 모서리를 부드럽게 만든다
const face = (list: Point[], fill: string, round = 2) =>
  `<polygon points="${points(list)}" fill="${fill}" stroke="${fill}" stroke-width="${round}" stroke-linejoin="round"/>`

const line = (a: Point, b: Point, color: string, width: number, extra = '', body = '') =>
  `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}>${body}</line>`

const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) =>
  face([iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)], FACE_LEFT) +
  face([iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)], FACE_RIGHT) +
  face([iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)], FACE_TOP)

const castShadow = (x0: number, y0: number, x1: number, y1: number, reach = 0.5) =>
  `<polygon points="${points([iso(x0 + reach, y0, 0), iso(x1 + reach, y0, 0), iso(x1 + reach, y1 + reach, 0), iso(x0, y1 + reach, 0), iso(x0, y1, 0)])}" fill="#000" opacity="0.07" filter="url(#soft)"/>`

const after = (seconds: number, body: string) =>
  `<g opacity="0"><set attributeName="opacity" to="1" begin="${seconds}s" fill="freeze"/>${body}</g>`

const pulse = (dur: string, begin = '0s') =>
  `<animate attributeName="opacity" values="0.15;1;0.15" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>`

const plate = () => {
  const corners: Point[] = [iso(0, 0), iso(10, 0), iso(10, 10), iso(0, 10)]
  const lowered = corners.map(([x, y]) => [x, y + 9] as const)
  const shadow = corners.map(([x, y]) => [x, y + 22] as const)

  return `<polygon points="${points(shadow)}" fill="#000" opacity="0.08" filter="url(#wide)"/>
  ${face(lowered, '#e6e6ea', 22)}
  ${face(corners, '#f7f7f9', 22)}`
}

const library = () => {
  const tones = ['#d9d9de', '#bdbdc4', '#ececf0', '#9b9ba3', '#d9d9de', '#c8c8ce']
  let books = ''
  for (let row = 0; row < 3; row += 1) {
    const base = 0.14 + row * 0.9
    // 빈칸을 남겨서 빽빽해 보이지 않게 한다
    for (let i = 0; i < 12; i += 1) {
      if ((i * 3 + row * 5) % 7 === 0) continue
      const y = 2.2 + i * 0.3
      const top = base + 0.5 + ((i * 5 + row * 3) % 4) * 0.05
      books += face([iso(0.7, y, base), iso(0.7, y + 0.2, base), iso(0.7, y + 0.2, top), iso(0.7, y, top)], tones[(i + row * 2) % tones.length], 1)
    }
  }

  return castShadow(0, 2, 0.7, 6) + box(0, 2, 0.7, 6, 0, 2.8) + books
}

const archive = () => {
  let handles = ''
  for (const z of [0.35, 1, 1.65]) handles += line(iso(3, 0.8, z), iso(3.4, 0.8, z), '#b4b4bb', 2)

  return castShadow(2.2, 0, 4.2, 0.8) + box(2.2, 0, 4.2, 0.8, 0, 2) + handles
}

const server = () => {
  let slots = ''
  for (const z of [0.5, 1.2, 1.9]) slots += line(iso(6.7, 0.9, z), iso(8.3, 0.9, z), '#d0d0d6', 3)

  return castShadow(6.4, 0, 8.6, 0.9) + box(6.4, 0, 8.6, 0.9, 0, 2.6) + slots
}

const workbench = () =>
  castShadow(1, 7.4, 2.4, 8.8, 0.3) + box(1.15, 8.45, 1.3, 8.6, 0, 0.82) + box(2.1, 8.45, 2.25, 8.6, 0, 0.82) + box(1, 7.4, 2.4, 8.8, 0.82, 0.94)

const door = () =>
  box(9.75, 3, 10, 4.4, 0, 2.7) + `<circle cx="${iso(9.75, 3.3, 1.2)[0]}" cy="${iso(9.75, 3.3, 1.2)[1]}" r="1.6" fill="#8e8e96"/>`

// 뒤쪽 구석의 침대: 머리맡은 벽 쪽, 개어 둔 이불은 발치에 있다
const bed = () =>
  castShadow(0.1, 0.1, 2, 1.7, 0.3) +
  box(0.1, 0.1, 2, 1.7, 0, 0.35) +
  box(0.15, 0.15, 1.95, 1.65, 0.35, 0.58) +
  box(0.1, 0.1, 0.28, 1.7, 0.35, 1.15) +
  box(0.4, 0.45, 0.85, 1.35, 0.58, 0.72) +
  face([iso(1.5, 0.15, 0.58), iso(1.95, 0.15, 0.58), iso(1.95, 1.65, 0.58), iso(1.5, 1.65, 0.58)], '#d0d0d6', 1) +
  face([iso(1.5, 1.65, 0.5), iso(1.95, 1.65, 0.5), iso(1.95, 1.65, 0.62), iso(1.5, 1.65, 0.62)], '#bdbdc4', 1)

// 침대에 누운 A: 베개 위의 머리, 덮은 이불, 천천히 떠오르는 z
const sleeper = (mark: string) => {
  const [hx, hy] = iso(0.62, 0.9, 0.86)
  const blanket = face([iso(0.95, 0.15, 0.74), iso(1.97, 0.15, 0.7), iso(1.97, 1.67, 0.7), iso(0.95, 1.67, 0.74)], '#c8c8ce', 2) +
    face([iso(0.95, 1.67, 0.4), iso(1.97, 1.67, 0.4), iso(1.97, 1.67, 0.7), iso(0.95, 1.67, 0.74)], '#b4b4bb', 2) +
    face([iso(1.97, 0.15, 0.4), iso(1.97, 1.67, 0.4), iso(1.97, 1.67, 0.7), iso(1.97, 0.15, 0.7)], '#a9a9b1', 2) +
    line(iso(0.98, 0.2, 0.75), iso(0.98, 1.62, 0.75), '#e6e6ea', 2.4)
  const zs = [0, 1, 2].map(i => `<text x="${hx + 14 + i * 9}" y="${hy - 14 - i * 11}" font-size="${10 + i * 3}" font-weight="700" fill="${SUB}">z
      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.2;0.7;1" dur="2.4s" begin="${i * 0.6}s" repeatCount="indefinite"/>
      <animateTransform attributeName="transform" type="translate" values="0 4;0 -4" dur="2.4s" begin="${i * 0.6}s" repeatCount="indefinite"/></text>`).join('')

  return `<g>
    <animateTransform attributeName="transform" type="translate" values="0 0;0 -0.8;0 0" dur="3.2s" repeatCount="indefinite"/>
    <circle cx="${hx}" cy="${hy}" r="9" fill="url(#head)"/>
    <path d="M${hx - 9} ${hy - 1}a9 9 0 0 1 14 -7q-6 1 -14 7z" fill="#55555c"/>
    <path d="M${hx - 4} ${hy + 2}q2 1.6 4 0M${hx + 2} ${hy + 3.5}q2 1.6 4 0" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>
    ${blanket}
    <g class="office-dot" transform="translate(${hx - 9} ${hy + 7}) scale(0.8)">${mark}</g>
  </g>${zs}`
}

const meetingTable = () => {
  const [x, y] = iso(8, 7.2, 0.94)

  return `<ellipse cx="${x + 6}" cy="${y + 34}" rx="34" ry="15" fill="#000" opacity="0.07" filter="url(#soft)"/>
  <rect x="${x - 4}" y="${y}" width="8" height="27" rx="3" fill="${FACE_RIGHT}"/>
  <ellipse cx="${x}" cy="${y + 3}" rx="38" ry="19" fill="${FACE_RIGHT}"/>
  <ellipse cx="${x}" cy="${y}" rx="38" ry="19" fill="${FACE_TOP}"/>`
}

const desk = (scene: Scene) => {
  const stack = Array.from({ length: Math.min(scene.gathered, 5) }, (_, i) =>
    box(5.42, 4.4, 5.74, 4.86, 1 + i * 0.1, 1.08 + i * 0.1),
  ).join('')

  return (
    castShadow(4.2, 4.2, 5.8, 5.8, 0.3) +
    box(4.3, 5.55, 4.45, 5.7, 0, 0.9) + box(5.55, 5.55, 5.7, 5.7, 0, 0.9) + box(5.55, 4.3, 5.7, 4.45, 0, 0.9) +
    box(4.2, 4.2, 5.8, 5.8, 0.9, 1) +
    stack +
    box(4.5, 5, 5.3, 5.5, 1, 1.04) +
    face([iso(4.5, 5, 1.04), iso(5.3, 5, 1.04), iso(5.3, 5, 1.68), iso(4.5, 5, 1.68)], '#2c2c30', 2.5)
  )
}

const LOOKS: Record<Outfit, { legs: string; shoes: string; body: string; extra: string; head: string }> = {
  suit: {
    legs: '#2c2c30',
    shoes: '#111',
    body: 'lead',
    // 흰 셔츠, 넥타이, 옷깃
    extra: `<polygon points="-5,-33 5,-33 0,-20" fill="#fff"/><polygon points="-1.6,-31 1.6,-31 2,-23 0,-20 -2,-23" fill="#191919"/>
      <path d="M-5.5 -33L0 -19.5L5.5 -33" fill="none" stroke="#55555c" stroke-width="1.2"/>`,
    // 한쪽으로 넘긴 머리
    head: `<path d="M-11 -43a11 11 0 0 1 22 -1q-1.5 -4 -4.5 -5.5q-8 1 -17.5 6.5z" fill="#191919"/>`,
  },
  casual: {
    legs: '#8e8e96',
    shoes: '#fff',
    body: 'mate',
    // 후드 모자, 끈, 앞주머니
    extra: `<path d="M-8 -33q8 7 16 0" fill="none" stroke="#a9a9b1" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M-2.5 -29v5M2.5 -29v5" stroke="#8e8e96" stroke-width="0.9" stroke-linecap="round"/>
      <path d="M-6 -14l1.5 -5h9l1.5 5z" fill="none" stroke="#a9a9b1" stroke-width="1"/>`,
    // 뒤로 쓴 모자
    head: `<path d="M-11 -46a11 11 0 0 1 22 0q-11 -4 -22 0z" fill="#3c3c42"/><rect x="-16" y="-48" width="8" height="3" rx="1.5" fill="#3c3c42"/>`,
  },
  plain: {
    legs: '#b4b4bb',
    shoes: '#8e8e96',
    body: 'mate',
    extra: '',
    head: `<path d="M-11 -46a11 11 0 0 1 22 0q-11 -6 -22 0z" fill="#55555c"/>`,
  },
}

// 쉬는 동안 되풀이하는 동작: 가만히 있다가 좌우를 둘러보고, 기지개를 켠 뒤 제자리로 돌아온다
const REST_SECONDS = 12
const restLoop = (attribute: string, times: string, values: string, begin: number) =>
  `<animate attributeName="${attribute}" values="${values}" keyTimes="${times}" dur="${REST_SECONDS}s" begin="${begin}s" repeatCount="indefinite"/>`
const LOOK_AROUND = { times: '0;0.2;0.24;0.36;0.4;0.52;0.56;1', values: '0 0;0 0;-3 0;-3 0;3 0;3 0;0 0;0 0' }
const STRETCH_TIMES = '0;0.64;0.7;0.82;0.88;1'

// 팔은 평소 몸 뒤에 숨어 있다가 기지개를 켤 때만 머리 위로 올라온다
const stretchingArms = (color: string, begin: number) => [-1, 1].map(side =>
  `<line x1="${side * 8}" y1="-27" x2="${side * 7}" y2="-22" stroke="${color}" stroke-width="4.4" stroke-linecap="round">${
    restLoop('x2', STRETCH_TIMES, [7, 7, 17, 17, 7, 7].map(n => n * side).join(';'), begin)}${
    restLoop('y2', STRETCH_TIMES, '-22;-22;-52;-52;-22;-22', begin)}</line>`).join('')

const figure = (x: number, y: number, outfit: Outfit, look: number, legA: string, legB: string, moves: string, held = '', hasCase = false, restsFrom?: number, mark = '') => {
  const style = LOOKS[outfit]
  const briefcase = hasCase ? `<rect x="11" y="-17" width="12" height="9" rx="1.5" fill="#191919"/><path d="M14.5 -17v-2h5v2" fill="none" stroke="#191919" stroke-width="1.2"/>` : ''

  return `
  <g transform="translate(${x} ${y})">
    <ellipse cx="1" cy="2" rx="12" ry="5.5" fill="#000" opacity="0.14" filter="url(#tiny)"/>
    <g>
      ${moves}
      ${line([-4, -12], [-4, -2], style.legs, 4.4, '', legA)}
      ${line([4, -12], [4, -2], style.legs, 4.4, '', legB)}
      <ellipse cx="-4.5" cy="0" rx="3.6" ry="2" fill="${style.shoes}" stroke="#8e8e96" stroke-width="0.5"/>
      <ellipse cx="4.5" cy="0" rx="3.6" ry="2" fill="${style.shoes}" stroke="#8e8e96" stroke-width="0.5"/>
      ${restsFrom === undefined ? '' : stretchingArms(style.legs, restsFrom)}
      <rect x="-10.5" y="-33" width="21" height="24" rx="9" fill="url(#${style.body})"/>
      ${style.extra}
      ${briefcase}
      ${held}
      <circle cx="0" cy="-43" r="11" fill="url(#head)"/>
      ${style.head}
      <g fill="${INK}"><circle cx="${look * 2 - 3.4}" cy="-43" r="1.4"/><circle cx="${look * 2 + 3.4}" cy="-43" r="1.4"/>
        <animate attributeName="opacity" values="1;1;0;1" keyTimes="0;0.93;0.96;1" dur="3.6s" repeatCount="indefinite"/>${restsFrom === undefined ? '' : `<animateTransform attributeName="transform" type="translate" values="${LOOK_AROUND.values}" keyTimes="${LOOK_AROUND.times}" dur="${REST_SECONDS}s" begin="${restsFrom}s" repeatCount="indefinite"/>`}</g>
      ${mark === '' ? '' : `<g class="office-dot" transform="translate(-10.5 -35) scale(0.8)">${mark}</g>`}
    </g>
  </g>`
}

const routeBetween = (from: Station, to: Station): Point[] => {
  const start = SPOTS[from]
  const end = SPOTS[to]
  // 같은 통로를 쓰는 곳끼리는 바로 가고, 나머지는 책상을 돌아서 간다
  if (start.via.length > 0 && start.via[0][0] === end.via[0]?.[0]) return [start.at, end.at]

  return [start.at, ...start.via, SPOTS.desk.at, ...[...end.via].reverse(), end.at].filter(
    (point, i, all) => i === 0 || point !== all[i - 1],
  )
}

const walkOf = (scene: Scene) => {
  if (scene.from === scene.station) return { seconds: 0, values: '', keyTimes: '' }
  const route = routeBetween(scene.from, scene.station)
  const lengths = route.slice(1).map((point, i) => Math.hypot(point[0] - route[i][0], point[1] - route[i][1]))
  const total = lengths.reduce((sum, length) => sum + length, 0)
  let walked = 0
  const keyTimes = [0, ...lengths.map(length => (walked += length) / total)]
  keyTimes[keyTimes.length - 1] = 1

  return {
    seconds: Number((total * SECONDS_PER_CELL).toFixed(2)),
    values: route.map(([x, y]) => iso(x, y).map(n => n.toFixed(1)).join(' ')).join(';'),
    keyTimes: keyTimes.map(t => t.toFixed(3)).join(';'),
  }
}

const character = (scene: Scene) => {
  const walk = walkOf(scene)
  const [x, y] = iso(...SPOTS[scene.station].at)
  const swing = (angle: number, pivot: number) =>
    walk.seconds > 0
      ? `<animateTransform attributeName="transform" type="rotate" values="${angle} ${pivot} -12;${-angle} ${pivot} -12;${angle} ${pivot} -12" dur="0.36s" repeatDur="${walk.seconds}s"/>`
      : ''
  const moves = scene.mode === 'report'
    ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -8;0 0" dur="0.45s" begin="${walk.seconds}s" repeatCount="2" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.3 0 0.3 1;0.5 0 0.7 1"/>`
    : scene.mode === 'write' || scene.mode === 'edit'
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1;0 0" dur="0.28s" begin="${walk.seconds}s" repeatCount="indefinite"/>`
      : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.2;0 0" dur="2s" repeatCount="indefinite"/>`
  const held = scene.isCarrying ? `<rect x="-6" y="-27" width="15" height="11" rx="2" fill="#fff"/>` : ''
  const hasCase = scene.outfit === 'suit' && !scene.isCarrying && scene.station !== 'desk' && scene.mode !== 'report'
  const drawn = figure(0, 0, scene.outfit, SPOTS[scene.station].face, swing(20, -4), swing(-20, 4), moves, held, hasCase, scene.mode === 'idle' ? walk.seconds : undefined, presenceDot(presenceOf(scene)))
  // 퇴근하면 문까지, 잘 때는 침대 옆까지 걸어가서 사라진다
  const leaves = scene.mode === 'home' || scene.mode === 'sleep' ? `<set attributeName="opacity" to="0" begin="${walk.seconds}s" fill="freeze"/>` : ''

  if (walk.seconds === 0) return `<g transform="translate(${x} ${y})">${leaves}${drawn}</g>`

  return `<g transform="translate(${walk.values.split(';')[0]})">
    <animateTransform attributeName="transform" type="translate" values="${walk.values}" keyTimes="${walk.keyTimes}" dur="${walk.seconds}s" fill="freeze"/>
    ${leaves}${drawn}
  </g>`
}

const card = (x: number, y: number, w: number, h: number) => `
  <rect x="${x}" y="${y + 3}" width="${w}" height="${h}" rx="${h / 2}" fill="#000" opacity="0.13" filter="url(#tiny)"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/>`

const speech = (x: number, y: number, w: number, words: string, begin: string) =>
  `<g>${card(x, y, w, 20)}<text x="${x + w / 2}" y="${y + 14}" text-anchor="middle" font-size="10" font-weight="600" fill="${INK}">${words}</text>${pulse('2s', begin)}</g>`

const badge = (x: number, y: number, glyph: string, begin: number) => `
  <g transform="translate(${x} ${y})"><g>
    <animateTransform attributeName="transform" type="scale" values="0;1.15;1" keyTimes="0;0.7;1" dur="0.35s" begin="${begin}s" fill="freeze"/>
    <circle r="13" fill="${INK}"/>
    <text y="5.5" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">${glyph}</text>
  </g></g>`

const overlays: Record<Mode, (x: number, y: number, begin: number, locale: Locale) => string> = {
  idle: () => {
    const [x, y] = iso(4.45, 4.5, 1)

    return `<rect x="${x - 4}" y="${y - 9}" width="9" height="9" rx="2.5" fill="#d0d0d6"/>
    <path d="M${x} ${y - 12}q-3-4 0-8t0-8" stroke="#c8c8ce" stroke-width="1.5" stroke-linecap="round" fill="none"><animate attributeName="opacity" values="0.1;1;0.1" dur="2.6s" repeatCount="indefinite"/></path>`
  },
  // 생각하는 동안에는 머리 옆에 생각 구름을 띄우고 점 세 개가 차례로 깜빡인다
  think: (x, y) => `
    <circle cx="${x + 14}" cy="${y - 39}" r="1.7" fill="#fff" stroke="#d0d0d6" stroke-width="1"/>
    <circle cx="${x + 18.5}" cy="${y - 45}" r="2.6" fill="#fff" stroke="#d0d0d6" stroke-width="1"/>
    <rect x="${x + 21}" y="${y - 63}" width="32" height="16" rx="8" fill="#000" opacity="0.12" filter="url(#tiny)"/>
    <rect x="${x + 21}" y="${y - 65}" width="32" height="16" rx="8" fill="#fff" stroke="#e1e1e6" stroke-width="1"/>
    ${[0, 1, 2].map(i => `<circle cx="${x + 29 + i * 8}" cy="${y - 57}" r="2" fill="${INK}">${pulse('1.2s', `${i * 0.2}s`)}</circle>`).join('')}`,
  search: (x, y) => {
    const [bx, by] = iso(0.7, 4, 1.6)

    return `<rect x="${bx - 6}" y="${by - 8}" width="12" height="16" rx="2" fill="${INK}">
      <animateTransform attributeName="transform" type="translate" values="0 0;${x - 10 - bx} ${y - 22 - by};${x - 10 - bx} ${y - 22 - by}" keyTimes="0;0.7;1" calcMode="spline" keySplines="0.4 0 0.2 1;0 0 1 1" dur="1.6s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur="1.6s" repeatCount="indefinite"/>
    </rect>`
  },
  read: (x, y) => `
    <rect x="${x + 15}" y="${y - 37}" width="24" height="19" rx="3" fill="#000" opacity="0.13" filter="url(#tiny)"/>
    <rect x="${x + 15}" y="${y - 40}" width="24" height="19" rx="3" fill="#fff"/>
    <path d="M${x + 19} ${y - 35}h16M${x + 19} ${y - 30}h16M${x + 19} ${y - 25}h10" stroke="#c8c8ce" stroke-width="1.5" stroke-linecap="round"/>
    <g fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"><circle cx="${x + 23}" cy="${y - 32}" r="5"/><path d="M${x + 27} ${y - 28}l5 5"/>
      <animateTransform attributeName="transform" type="translate" values="0 0;9 3;0 6;0 0" dur="2s" repeatCount="indefinite"/></g>`,
  edit: () =>
    line(iso(1.3, 8.1, 0.94), iso(2.1, 8.1, 0.94), INK, 2, 'stroke-dasharray="30" stroke-dashoffset="30"', '<animate attributeName="stroke-dashoffset" values="30;0;0" keyTimes="0;0.7;1" dur="1.4s" repeatCount="indefinite"/>'),
  run: () => [0.5, 1.2, 1.9].flatMap((z, row) => [0, 1, 2].map(col => {
    const [x, y] = iso(6.8 + col * 0.3, 0.9, z)

    return `<circle cx="${x}" cy="${y}" r="1.8" fill="${INK}">${pulse(`${0.5 + ((row + col) % 3) * 0.25}s`)}</circle>`
  })).join(''),
  delegate: (_x, _y, _begin, locale) => {
    const [bx, by] = iso(8.9, 5.9)

    return speech(bx - 16, by - 80, 32, escapeXml(translate(locale, '네!')), '1s')
  },
  ask: (x, y, begin) => badge(x - 28, y - 30, '?', begin),
  write: () => [0, 1, 2, 3].map(i => {
    const z = 1.54 - i * 0.12
    const end = 5.2 - (i % 2) * 0.2

    return line(iso(4.6, 5, z), iso(end, 5, z), '#fff', 1.2, 'stroke-dasharray="20" stroke-dashoffset="20"', `<animate attributeName="stroke-dashoffset" values="20;0;0" keyTimes="0;0.5;1" dur="2.4s" begin="${i * 0.4}s" repeatCount="indefinite"/>`)
  }).join(''),
  // A가 보고서를 두 손으로 내민다
  report: (x, y) => `
    <g>
      <animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="1.8s" repeatCount="indefinite"/>
      <rect x="${x + 12}" y="${y - 37}" width="30" height="38" rx="3" fill="#000" opacity="0.16" filter="url(#tiny)"/>
      <rect x="${x + 12}" y="${y - 40}" width="30" height="38" rx="3" fill="#fff"/>
      <rect x="${x + 17}" y="${y - 35}" width="14" height="3" rx="1.5" fill="${INK}"/>
      <path d="M${x + 17} ${y - 26}h20M${x + 17} ${y - 20}h20M${x + 17} ${y - 14}h12" stroke="#c8c8ce" stroke-width="1.5" stroke-linecap="round"/>
    </g>`,
  error: (x, y, begin) => badge(x - 28, y - 30, '!', begin),
  home: () => '',
  sleep: () => sleeper(presenceDot('away')),
  phone: (x, y) => `
    <rect x="${x + 11}" y="${y - 52}" width="6" height="14" rx="2" fill="${INK}"/>
    ${[0, 1].map(i => `<path d="M${x + 21 + i * 5} ${y - 52}q4 7 0 14" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round">${pulse('1s', `${i * 0.2}s`)}</path>`).join('')}`,
}

const bubble = (scene: Scene, x: number, y: number, isCompact: boolean, locale: Locale) => {
  const scale = isCompact ? 0.62 : 1
  const waiting = showsLongWait(scene) ? [translate(locale, LONG_WAIT_LINE)] : []
  const room = (isCompact ? 1 : 3) - waiting.length
  const detail = [...waiting, ...(room > 0 ? wrapText(translate(locale, scene.say || scene.tag), 22, room) : [])]
  const w = 290 * scale
  const lineHeight = 17 * scale
  const h = (20 + 18 + detail.length * 17) * scale
  const [minX, maxX, minY] = [10, 630, 12]
  // 노트북과 동료를 가리지 않도록 말풍선을 A의 왼쪽으로 민다
  const leansLeft = scene.station === 'desk' || scene.station === 'meeting' || scene.station === 'front'
  // 잘 때는 침대를 가리지 않도록 오른쪽 옆에 둔다
  const isAsleep = scene.mode === 'sleep'
  const left = isCompact ? 215 : Math.min(Math.max(isAsleep ? x + 40 : leansLeft ? x - w + 30 : x - w / 2, minX), maxX - w)
  const top = isCompact ? 288 : Math.max(isAsleep ? y - 70 - h / 2 : y - 62 - h, minY)
  const textX = left + 14 * scale
  const tailX = Math.min(Math.max(x, left + 14), left + w - 14)
  const bottom = isCompact ? top : top + h
  // 옆에 둔 말풍선은 꼬리를 왼쪽으로 내민다
  const tail = isAsleep
    ? `<polygon points="${left + 1},${top + h / 2 - 7 * scale} ${left + 1},${top + h / 2 + 7 * scale} ${left - 8 * scale},${top + h / 2}" fill="#fff"/>`
    : `<polygon points="${tailX - 7 * scale},${bottom - 1} ${tailX + 7 * scale},${bottom - 1} ${tailX},${bottom + 8 * scale}" fill="#fff"/>`
  const texts = detail
    .map((text, i) => `<text x="${textX}" y="${top + (39 + i * 17) * scale}" font-size="${12 * scale}" fill="${i < waiting.length ? INK : SUB}">${escapeXml(text)}</text>`)
    .join('')

  return `
    <rect x="${left}" y="${top + 3}" width="${w}" height="${h}" rx="${14 * scale}" fill="#000" opacity="0.13" filter="url(#tiny)"/>
    <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="${14 * scale}" fill="#fff"/>
    ${tail}
    <text x="${textX}" y="${top + 21 * scale}" font-size="${13 * scale}" font-weight="700" letter-spacing="-0.2" fill="${INK}">${escapeXml(clip(translate(locale, scene.headline), 22))}</text>
    ${texts}`
}

// 움직임 줄이기를 켠 사람에게 보여 줄 그림: 움직임을 모두 빼고 끝난 모습으로 둔다
const stillOf = (body: string) =>
  body
    .replace(/<g opacity="0"><set [^>]*\/>/g, '<g>')
    .replace(/<(?:animateTransform|animate|set)\b[^>]*\/>/g, '')
    .replace(/stroke-dashoffset="[^"]*"/g, 'stroke-dashoffset="0"')

// 스타일을 쓸 수 없는 곳에서는 display="none"이 남아 움직이는 그림만 보인다
const MOTION_STYLE = '<style>@media (prefers-reduced-motion: reduce){.office-moving{display:none}.office-still{display:inline}}</style>'

const layers = (scene: Scene, locale: Locale, isStill: boolean) => {
  const { seconds } = walkOf(scene)
  const [x, y] = iso(...SPOTS[scene.station].at)
  const isCompact = scene.mode === 'write'
  const world = isCompact
    ? ''
    : `${plate()}${bed()}${library()}${archive()}${server()}${door()}${workbench()}${scene.mode === 'delegate' ? after(seconds, figure(...iso(8.9, 5.9), 'plain', -1, '', '', '')) : ''}${meetingTable()}`
  const body = `${world}
  ${desk(scene)}
  ${isStill && (scene.mode === 'home' || scene.mode === 'sleep') ? '' : character(scene)}
  ${after(seconds, overlays[scene.mode](x, y, seconds, locale))}
  ${after(seconds, bubble(scene, x, y, isCompact, locale))}
  <g transform="${isCompact ? 'translate(399 201) scale(0.62)' : 'translate(628 14)'}"><g class="office-presence">${presencePill(presenceOf(scene), locale)}</g></g>`

  return isStill ? stillOf(body) : body
}

export const renderScene = (scene: Scene, locale: Locale = 'ko') => {
  // 답변을 쓰는 동안에는 노트북 앞만 조그맣게 보여준다
  const isCompact = scene.mode === 'write'
  const view = isCompact ? '205 195 200 125' : '0 0 640 450'
  const [width, height] = isCompact ? [320, 200] : [640, 450]
  const defs = `<defs>
    <linearGradient id="lead" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#3c3c42"/><stop offset="1" stop-color="#1b1b1e"/></linearGradient>
    <linearGradient id="mate" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f4f4f6"/><stop offset="1" stop-color="#cfcfd5"/></linearGradient>
    <radialGradient id="head" cx="0.38" cy="0.3" r="0.85"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c4c4cc"/></radialGradient>
    <filter id="tiny" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5"/></filter>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="wide" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>`

  const source = `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${locale}" width="${width}" height="${height}" viewBox="${view}" font-family="'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif">
  ${defs}
  <rect width="640" height="450" fill="#fff"/>
  ${MOTION_STYLE}
  <g class="office-moving">${layers(scene, locale, false)}</g>
  <g class="office-still" display="none">${layers({ ...scene, from: scene.station }, locale, true)}</g>
</svg>`

  return { source, width, height }
}
