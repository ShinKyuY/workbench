import type { EngineInterface, ImageSource, Register, Timer } from 'claude-code'

// A port of the Codex pet (the ChatGPT app's avatar mascot, and codex-rs/tui/src/pets):
// the spritesheet is an 8-column grid of 192x208 cells, assets/frame_NNN.png is cell row * 8 + column,
// and the pet is drawn 90px tall in the footer's right column, beside the status line, walking a strip there when idle.
const GRID_COLUMNS = 8
const FRAME_WIDTH = 192
const FRAME_HEIGHT = 208
const TARGET_HEIGHT_PX = 90
const TERMINAL_ROW_HEIGHT_PX = 15
// A cell's width over its height, as the person's terminal draws them; COLS keeps the picture's shape with it.
const CELL_ASPECT = 0.45
const ROWS = Math.max(1, Math.round(TARGET_HEIGHT_PX / TERMINAL_ROW_HEIGHT_PX))
const COLS = Math.max(1, Math.round(ROWS / ((FRAME_HEIGHT / FRAME_WIDTH) * CELL_ASPECT)))
// Columns kept clear between the pet's strip and the footer's right edge.
const MARGIN_RIGHT_COLUMNS = 1

type Frame = { sprite: number; ms: number }
// Frames played in order, looping.
type Animation = readonly Frame[]
// The sprite showing, the pet's column within its strip, and how long until either changes.
type Shown = { sprite: number; x: number; delayMs: number | null }

// Row 0 at the app's base pace held six times as long.
const IDLE: Animation = [
  { sprite: 0, ms: 1680 },
  { sprite: 1, ms: 660 },
  { sprite: 2, ms: 660 },
  { sprite: 3, ms: 840 },
  { sprite: 4, ms: 840 },
  { sprite: 5, ms: 1920 },
]

// One sheet row, each frame `ms` long but the last.
function rowFrames(row: number, count: number, ms: number, lastMs: number): Animation {
  return Array.from({ length: count }, (_, column) => ({
    sprite: row * GRID_COLUMNS + column,
    ms: column === count - 1 ? lastMs : ms,
  }))
}

// One sheet row played three times; the pet idles after it.
function stateAnimation(row: number, count: number, ms: number, lastMs: number): Animation {
  const primary = rowFrames(row, count, ms, lastMs)
  return [...primary, ...primary, ...primary]
}

// The app's mascot states: `waving` when the pet first wakes, `running` while a turn works,
// `waiting` on a question or a permission ask, `review` once a turn answers, `failed` when one errors.
type Kind = 'waving' | 'running' | 'waiting' | 'review' | 'failed'

const ANIMATIONS: Record<Kind, Animation> = {
  waving: stateAnimation(3, 4, 140, 280),
  running: stateAnimation(7, 6, 120, 220),
  waiting: stateAnimation(6, 6, 150, 260),
  review: stateAnimation(8, 6, 150, 280),
  failed: stateAnimation(5, 8, 140, 240),
}

// Sheet rows 9 and 10: the pet looking 16 ways, 22.5 degrees apart, clockwise from straight up; the pet
// turns to the pointer over it with them.
const LOOK_FIRST_SPRITE = 9 * GRID_COLUMNS
const LOOK_DIRECTIONS = 16

// Idle, the pet rests at the right end of its strip, walks to the left end, rests, and walks back, on the
// run rows the app plays while the pet is dragged, row 2 heading left and row 1 heading right, each frame
// held 1.5 times as long as the app holds it, so the pet walks rather than runs.
const RUN_LEFT = rowFrames(2, 8, 180, 330)
const RUN_RIGHT = rowFrames(1, 8, 180, 330)
// The strip's width beyond the pet's own, crossed a column at a time, four columns to a pass of a run row.
const WALK_COLUMNS = 22
const WALK_STEP_MS = 398
const WALK_MS = WALK_COLUMNS * WALK_STEP_MS
// The rest at each end: the first three idle frames.
const REST_MS = 3000

// The weather where the session runs: wttr.in places the session by its IP address (Claude Code has no
// location of its own), and answers World Weather Online condition codes, grouped here into four looks.
// Sheet rows 11 to 14 hold one weather each, its eight frames looping while the pet rests.
type Weather = 'clear' | 'cloudy' | 'snow' | 'rain'
const WEATHER_URL = 'https://wttr.in/?format=j1'
const WEATHER_REFRESH_MS = 30 * 60_000
// A failed fetch is tried again this soon, rather than at the next refresh.
const WEATHER_RETRY_MS = 60_000
const WEATHER_FRAME_MS = 375
const WEATHER_ANIMATIONS: Record<Weather, Animation> = {
  clear: rowFrames(11, GRID_COLUMNS, WEATHER_FRAME_MS, WEATHER_FRAME_MS),
  cloudy: rowFrames(12, GRID_COLUMNS, WEATHER_FRAME_MS, WEATHER_FRAME_MS),
  snow: rowFrames(13, GRID_COLUMNS, WEATHER_FRAME_MS, WEATHER_FRAME_MS),
  rain: rowFrames(14, GRID_COLUMNS, WEATHER_FRAME_MS, WEATHER_FRAME_MS),
}
const WEATHER_SPRITES = Object.values(WEATHER_ANIMATIONS).flatMap(frames => frames.map(frame => frame.sprite))
const WEATHER_LABEL: Record<Weather, string> = { clear: '맑음', cloudy: '흐림', snow: '눈', rain: '비' }
// Each weather's own colour for its label: sun yellow, cloud grey, snow pale blue, rain blue.
const WEATHER_COLOR: Record<Weather, string> = { clear: '#ffd040', cloudy: '#b0b0b0', snow: '#cfe8ff', rain: '#4fb8ff' }
// The place name's own colour, a soft violet no scale uses.
const PLACE_COLOR = '#c9a8ff'
// The country the place name stays hidden in, as wttr.in names it.
const HOME_COUNTRY = 'South Korea'
const SNOW_CODES = new Set([179, 182, 185, 227, 230, 323, 326, 329, 332, 335, 338, 350, 368, 371, 374, 377, 392, 395])
const RAIN_CODES = new Set([176, 200, 263, 266, 281, 284, 293, 296, 299, 302, 305, 308, 311, 314, 317, 320, 353, 356, 359, 362, 365, 386, 389])

function weatherKind(code: number): Weather {
  if (code === 113) return 'clear'
  if (SNOW_CODES.has(code)) return 'snow'
  if (RAIN_CODES.has(code)) return 'rain'
  return 'cloudy'
}

// What wttr.in answers, as far as it is read here.
type Day = { maxtempC?: string; mintempC?: string; totalSnow_cm?: string; hourly?: Array<{ chanceofrain?: string }> }
type WttrResponse = {
  current_condition?: Array<{
    temp_C?: string
    weatherCode?: string
    FeelsLikeC?: string
    humidity?: string
    windspeedKmph?: string
    precipMM?: string
  }>
  nearest_area?: Array<{ country?: Array<{ value?: string }> }>
  weather?: Day[]
}

// Today's outlook beside the current reading: the day's temperatures, snow, and the chance of rain in
// the 3-hour forecast slot six hours from now.
type Outlook = {
  feelsLikeC?: number
  humidity?: number
  windKmph?: number
  precipMM?: number
  maxC?: number
  minC?: number
  snowCm?: number
  rainIn6h?: number
}
// One answer from wttr.in: the weather's look, the temperature, the country when abroad, and the outlook.
type Reading = { kind: Weather; tempC: number; place?: string; outlook: Outlook }

// The chance of rain shows only once it is worth an umbrella.
const RAIN_CHANCE_SHOWN_FROM = 35
// Humidity shows only once the air turns damp.
const HUMIDITY_SHOWN_FROM = 50
// The feels-like temperature shows only when it is this many degrees or more off the reading.
const FEELS_LIKE_SHOWN_FROM = 3
// Wind by speed, Beaufort-wise: a breeze under 12 km/h in sky blue, moderate to 29 in amber, strong from
// 30 in orange-red.
const WIND_MODERATE_KMPH = 12
const WIND_STRONG_KMPH = 30
function wind(kmph: number): { label: string; color: string } {
  if (kmph < WIND_MODERATE_KMPH) return { label: '약', color: '#a8e4ff' }
  if (kmph < WIND_STRONG_KMPH) return { label: '중', color: '#ffb020' }
  return { label: '강', color: '#ff3800' }
}

const num = (v: unknown): number | undefined => {
  const n = Number(v)
  return typeof v === 'string' && v.trim() !== '' && Number.isFinite(n) ? n : undefined
}

// The chance of rain in the forecast slot `hoursAhead` hours from the local hour `hour` today: the
// slots are 3 hours each, eight a day, running into tomorrow's list past midnight.
function rainChance(days: Day[], hour: number, hoursAhead: number): number | undefined {
  const slot = Math.floor((hour + hoursAhead) / 3)
  const day = days[Math.floor(slot / 8)]
  return num(day?.hourly?.[slot % 8]?.chanceofrain)
}

type Stops = ReadonlyArray<{ c: number; rgb: [number, number, number] }>

// The temperature's colour, blended between these stops by degree: pure blue at -15 °C and below, sky
// blues up to a cool 23 °C, then cream, amber, deep orange at 30 °C, and pure red at 38 °C and above.
// No green anywhere.
const TEMP_STOPS: Stops = [
  { c: -15, rgb: [0x00, 0x00, 0xff] },
  { c: 0, rgb: [0x2a, 0x7f, 0xff] },
  { c: 10, rgb: [0x4f, 0xb8, 0xff] },
  { c: 18, rgb: [0x7f, 0xd4, 0xff] },
  { c: 23, rgb: [0xa8, 0xe4, 0xff] },
  { c: 24, rgb: [0xff, 0xf2, 0xc0] },
  { c: 27, rgb: [0xff, 0xb0, 0x20] },
  { c: 30, rgb: [0xff, 0x6a, 0x00] },
  { c: 34, rgb: [0xff, 0x38, 0x00] },
  { c: 38, rgb: [0xff, 0x00, 0x00] },
]

// The colour `value` lands on along `stops`, blended between the two it falls between, clamped to the ends.
function blendColor(stops: Stops, value: number): string {
  const first = stops[0]!
  const last = stops[stops.length - 1]!
  const c = Math.min(last.c, Math.max(first.c, value))
  let lower = first
  let upper = last
  for (let i = 1; i < stops.length; i++) {
    if (c <= stops[i]!.c) {
      lower = stops[i - 1]!
      upper = stops[i]!
      break
    }
  }
  const t = upper.c === lower.c ? 0 : (c - lower.c) / (upper.c - lower.c)
  const hex = (i: number) => Math.round(lower.rgb[i]! + (upper.rgb[i]! - lower.rgb[i]!) * t).toString(16).padStart(2, '0')
  return `#${hex(0)}${hex(1)}${hex(2)}`
}

const temperatureColor = (tempC: number) => blendColor(TEMP_STOPS, tempC)
// Humidity, dry cream to a damp blue; the chance of rain, grey when none to blue when certain.
const HUMIDITY_STOPS: Stops = [{ c: 0, rgb: [0xff, 0xf2, 0xc0] }, { c: 50, rgb: [0xa8, 0xe4, 0xff] }, { c: 100, rgb: [0x2a, 0x7f, 0xff] }]
const RAIN_STOPS: Stops = [{ c: 0, rgb: [0xb0, 0xb0, 0xb0] }, { c: 50, rgb: [0x7f, 0xd4, 0xff] }, { c: 100, rgb: [0x2a, 0x7f, 0xff] }]

// A run of the band's line: its text, and its colour where a value is coloured by its scale (the
// label colour otherwise).
type Segment = { text: string; color?: string }

// The outlook after the temperature: today's low~high first, unlabelled, then labels plain, each value
// in its scale's colour, one space apart like the rest of the line.
function outlookSegments(o: Outlook, tempC: number): Segment[] {
  const out: Segment[] = []
  const item = (label: string, value: string, color: string) => {
    out.push({ text: ` ${label} ` }, { text: value, color })
  }
  if (o.maxC !== undefined && o.minC !== undefined) {
    out.push(
      { text: ' ' },
      { text: `${o.minC}`, color: temperatureColor(o.minC) },
      { text: '~' },
      { text: `${o.maxC}°`, color: temperatureColor(o.maxC) },
    )
  }
  if (o.feelsLikeC !== undefined && Math.abs(o.feelsLikeC - tempC) >= FEELS_LIKE_SHOWN_FROM) {
    item('체감', `${o.feelsLikeC}°`, temperatureColor(o.feelsLikeC))
  }
  if (o.humidity !== undefined && o.humidity >= HUMIDITY_SHOWN_FROM) item('습도', `${o.humidity}%`, blendColor(HUMIDITY_STOPS, o.humidity))
  if (o.windKmph !== undefined) {
    const { label, color } = wind(o.windKmph)
    item('바람', label, color)
  }
  if (o.rainIn6h !== undefined && o.rainIn6h >= RAIN_CHANCE_SHOWN_FROM) item('강수', `${o.rainIn6h}%`, blendColor(RAIN_STOPS, o.rainIn6h))
  if (o.snowCm) out.push({ text: ` 눈 ${o.snowCm}cm` })
  return out
}

// The whole weather line: the country when abroad, the weather with the amount fallen riding on its
// label, the temperature, then the outlook. While it rains, the humidity, damp anyway, stays off the line.
function weatherSegments({ kind, tempC, place, outlook }: Reading): Segment[] {
  const { precipMM } = outlook
  return [
    ...(place ? [{ text: `${place} `, color: PLACE_COLOR }] : []),
    { text: precipMM ? `${WEATHER_LABEL[kind]} ${precipMM}mm ` : `${WEATHER_LABEL[kind]} `, color: WEATHER_COLOR[kind] },
    { text: `${tempC}°C`, color: temperatureColor(tempC) },
    ...outlookSegments(kind === 'rain' ? { ...outlook, humidity: undefined } : outlook, tempC),
  ]
}

const weather = {
  reading: undefined as Reading | undefined,
  retry: undefined as Timer | undefined,
  started: false,
  // Whether every weather frame is on disk; the pet idles in its own row otherwise, so a half-copied
  // set never shows another weather's frames or an empty cell.
  framesReady: false,
  // Whether the session's theme is a dark one (`/config` theme starts with "dark"): the label
  // draws near-white on dark, and dim on light.
  dark: true,
}

function framePath($: EngineInterface, sprite: number): string {
  return `${$.plugin.root}/assets/frame_${String(sprite).padStart(3, '0')}.png`
}

async function checkWeatherFrames($: EngineInterface) {
  try {
    const present = await Promise.all(WEATHER_SPRITES.map(sprite => $.fs.exists(framePath($, sprite))))
    weather.framesReady = present.every(Boolean)
    if (!weather.framesReady) $.ui.log(`weather frames ${WEATHER_SPRITES[0]}-${WEATHER_SPRITES[WEATHER_SPRITES.length - 1]} incomplete; idling without them`, { to: 'debug' })
  } catch (err) {
    weather.framesReady = false
    $.ui.log(`checking weather frames failed: ${String(err)}`, { to: 'debug' })
  }
}

function applyTheme(value: unknown) {
  if (typeof value === 'string') weather.dark = value.startsWith('dark')
}

async function readTheme($: EngineInterface) {
  try {
    applyTheme((await $.config.list()).find(r => r.key === 'theme')?.value)
  } catch (err) {
    $.ui.log(`reading the theme failed: ${String(err)}`, { to: 'debug' })
  }
}

// The terminal the session is drawn in. CLAUDE_CODE_FORCE_TERMINAL_IMAGES, which Rex needs, sends the
// picture to every terminal, and one without the kitty graphics protocol draws it as rows of boxes, so
// the pet stays off there. A background session's own environment does not name the terminal: it runs
// under the daemon's pty and whichever terminal attaches relays it. The pty takes the attached
// terminal's size, so the `claude` clients on a terminal of that size are the ones attached, and their
// environment names it. A session run in the terminal itself is its own client.
const TERMINAL_CHECK_MS = 3000
// The whole scan lists every process, so it runs when the pty's size changes, and this often besides,
// for a terminal of the same size taking over.
const TERMINAL_SCAN_MS = 30_000
// $1 and $2: the pty and its size at the last scan, empty to scan regardless. Prints `same`, or
// `tty <pty> <rows> <columns>` and a `client <environment>` line per client attached.
const TERMINAL_SCRIPT = `
if [ -n "$1" ] && [ "$(stty size <"/dev/$1" 2>/dev/null)" = "$2" ]; then echo same; exit 0; fi
ps axeww -o pid=,ppid=,tty=,command= | awk -v me="$PPID" '
{ pp[$1] = $2; tt[$1] = $3
  if (($4 == "claude" || $4 ~ /\\/claude$/) && $5 !~ /^(bg-|--bg-|daemon$)/) {
    env = ""
    for (i = 5; i <= NF; i++) if ($i ~ /^(TERM|TERM_PROGRAM|KITTY_WINDOW_ID|TMUX)=/) env = env " " $i
    client[$1] = env
  } }
END {
  p = me
  for (k = 0; k < 4 && (tt[p] == "" || tt[p] ~ /^\\?/); k++) p = pp[p]
  print tt[p]
  if (p in client) { print tt[p] client[p]; exit }
  for (c in client) if (tt[c] !~ /^\\?/ && tt[c] != tt[p]) print tt[c] client[c]
}' | {
  read -r tty || exit 0
  size=$(stty size <"/dev/$tty" 2>/dev/null) || exit 0
  echo "tty $tty $size"
  while read -r t env; do
    [ "$(stty size <"/dev/$t" 2>/dev/null)" = "$size" ] && echo "client $env"
  done
  exit 0
}
`
// A client's environment on a terminal that draws the picture: Rex, Ghostty, kitty or iTerm2, or inside
// tmux, where the engine's own check holds.
const DRAWS_PICTURES = / (TMUX=|KITTY_WINDOW_ID=|TERM_PROGRAM=(rex|ghostty|kitty|iTerm\.app)( |$)|TERM=xterm-(kitty|ghostty)( |$))/

const terminal = {
  tty: '',
  size: '',
  scannedAt: 0,
  // Whether the attached terminal draws the picture: true until a scan finds only clients on one that
  // does not, so a scan that fails or finds no client leaves the pet on.
  draws: true,
  first: undefined as Promise<void> | undefined,
}

async function checkTerminal($: EngineInterface) {
  try {
    const now = await $.clock.now()
    const whole = terminal.tty === '' || now - terminal.scannedAt >= TERMINAL_SCAN_MS
    const { stdout } = await $.process.run(['sh', '-c', TERMINAL_SCRIPT, 'sh', whole ? '' : terminal.tty, terminal.size], { timeoutMs: 5000 })
    const lines = stdout.split('\n')
    if (lines[0] === 'same') return
    const [, tty = '', ...size] = (lines.find(line => line.startsWith('tty ')) ?? '').split(' ')
    terminal.tty = tty
    terminal.size = size.join(' ')
    terminal.scannedAt = now
    const clients = lines.filter(line => line.startsWith('client'))
    const draws = clients.length === 0 || clients.some(line => DRAWS_PICTURES.test(line))
    if (draws === terminal.draws) return
    terminal.draws = draws
    $.ui.invalidate('ui.render')
  } catch (err) {
    $.ui.log(`checking the terminal failed: ${String(err)}`, { to: 'debug' })
  }
}

const pet = {
  kind: undefined as Kind | undefined,
  // When the current animation started, ms since the epoch; 0 until the first drawing.
  since: 0,
}

// Where the pointer rests over the pet, in the region's cells.
const pointer = { over: false, x: 0, y: 0 }

// Idle time the walk has used up, banked whenever a state or the pointer interrupts it, so the pet stops
// where it is and walks on from there.
let walked = 0

let pending: Timer | undefined
// Each sprite's picture, read once.
const sources = new Map<number, ImageSource>()
// Every sprite drawn so far, or due within PRELOAD_MS, stays mounted, hidden, so the terminal receives its
// picture once and before it first shows; a frame change then only swaps which one shows, and no image bytes
// cross the session's terminal relay. A sprite mounted only as it shows draws blank until its picture lands.
const mounted: number[] = []
// Longer than any one frame (IDLE's 1920 ms), so the drawing before a sprite's first shows it is
// already mounted, at least a second ahead.
const PRELOAD_MS = 3000

function durationMs(animation: Animation): number {
  return animation.reduce((sum, frame) => sum + frame.ms, 0)
}

// The frame showing at `elapsedMs` into `animation`, looping, and how long until the next one.
function frameAt(animation: Animation, elapsedMs: number): { sprite: number; delayMs: number } {
  let remaining = elapsedMs % durationMs(animation)
  for (const frame of animation) {
    if (remaining < frame.ms) return { sprite: frame.sprite, delayMs: frame.ms - remaining }
    remaining -= frame.ms
  }
  throw new Error(`no frame ${elapsedMs} ms into a ${animation.length}-frame animation`)
}

// How long a state's own row plays before the pet idles: three passes, none without a state.
function primaryMs(kind: Kind | undefined): number {
  return kind ? durationMs(ANIMATIONS[kind]) : 0
}

// Resting at column `x`, `t` into the rest: in the weather's frames once known and on disk, idle before.
function restFrame(x: number, t: number): Shown {
  const animation = weather.reading && weather.framesReady ? WEATHER_ANIMATIONS[weather.reading.kind] : IDLE
  const { sprite, delayMs } = frameAt(animation, t)
  return { sprite, x, delayMs: Math.min(delayMs, REST_MS - t) }
}

// Walking from column `from`, a column per step in the direction `step`, `t` into the walk.
function walkFrame(run: Animation, from: number, step: number, t: number): Shown {
  const { sprite, delayMs } = frameAt(run, t)
  const toNextStep = WALK_STEP_MS - (t % WALK_STEP_MS)
  return { sprite, x: from + step * Math.floor(t / WALK_STEP_MS), delayMs: Math.min(delayMs, toNextStep) }
}

// The walk `ms` into the pet's idle time: rest at the right end, walk left, rest at the left end, walk right.
function walkAt(ms: number): Shown {
  let t = ms % (2 * (REST_MS + WALK_MS))
  if (t < REST_MS) return restFrame(WALK_COLUMNS, t)
  t -= REST_MS
  if (t < WALK_MS) return walkFrame(RUN_LEFT, WALK_COLUMNS, -1, t)
  t -= WALK_MS
  if (t < REST_MS) return restFrame(0, t)
  return walkFrame(RUN_RIGHT, 0, 1, t - REST_MS)
}

// The idle time walked since the current state's row ended: none while it plays, while the pointer is
// over the pet, or before the first drawing.
function idleStretch(now: number): number {
  if (pet.since === 0 || pointer.over) return 0
  return Math.max(0, now - pet.since - primaryMs(pet.kind))
}

// Starts `kind`'s animation at `now`, banking the walk so far.
function begin(now: number, kind: Kind | undefined) {
  walked += idleStretch(now)
  pet.kind = kind
  pet.since = now
}

// The look frame facing (x, y) from the pet's centre, as the app picks it; none within a pixel of it.
function lookSprite(x: number, y: number): number | null {
  const dx = (x - COLS / 2) * CELL_ASPECT
  const dy = y - ROWS / 2
  if (Math.hypot(dx, dy) * TERMINAL_ROW_HEIGHT_PX <= 1) return null
  const degrees = (Math.atan2(dx, -dy) * (180 / Math.PI) + 360) % 360
  return LOOK_FIRST_SPRITE + (Math.round(degrees / (360 / LOOK_DIRECTIONS)) % LOOK_DIRECTIONS)
}

function currentFrame(now: number): Shown {
  const elapsed = now - pet.since
  const primary = primaryMs(pet.kind)
  const walk = walkAt(walked + idleStretch(now))
  if (!pointer.over && elapsed >= primary) return walk
  if (pointer.over) {
    const look = lookSprite(pointer.x, pointer.y)
    if (look !== null) return { sprite: look, x: walk.x, delayMs: null }
  }
  // The state's own row; once it has played, with the pointer right over the pet's centre, the idle row.
  const playing = pet.kind && elapsed < primary ? frameAt(ANIMATIONS[pet.kind], elapsed) : frameAt(IDLE, elapsed - primary)
  return { ...playing, x: walk.x }
}
// The sprites shown from `now` to PRELOAD_MS on, if no state or pointer interrupts, the one showing first.
function upcomingSprites(now: number): number[] {
  const sprites: number[] = []
  for (let t = now; t <= now + PRELOAD_MS; ) {
    const { sprite, delayMs } = currentFrame(t)
    if (!sprites.includes(sprite)) sprites.push(sprite)
    if (delayMs === null) break
    t += delayMs
  }
  return sprites
}

// Reads a sprite's PNG bytes to send inline: bytes draw wherever the terminal draws images, while a
// `{ file }` source needs one that reads files on this machine. The file path stands in when the read
// fails, and stays, so a missing frame is not read again on every redraw.
async function loadSource($: EngineInterface, sprite: number) {
  const path = framePath($, sprite)
  try {
    const { base64 } = await $.fs.read(path, { as: 'bytes' })
    sources.set(sprite, { png: base64 })
  } catch (err) {
    $.ui.log(`read ${path} failed: ${String(err)}`, { to: 'debug' })
    sources.set(sprite, { file: path, format: 'png' })
  }
}

async function refreshWeather($: EngineInterface) {
  weather.retry?.cancel()
  weather.retry = undefined
  try {
    const { ok, status, text } = await $.http.fetch(WEATHER_URL)
    if (!ok) throw new Error(`HTTP ${status}`)
    const data = JSON.parse(text) as WttrResponse
    const current = data.current_condition?.[0]
    const country = data.nearest_area?.[0]?.country?.[0]?.value?.trim()
    const code = num(current?.weatherCode)
    const tempC = num(current?.temp_C)
    if (code === undefined || tempC === undefined) throw new Error(`unexpected body: ${text.slice(0, 80)}`)
    const days = data.weather ?? []
    const today = days[0]
    const hour = new Date(await $.clock.now()).getHours()
    weather.reading = {
      kind: weatherKind(code),
      tempC,
      place: country && country !== HOME_COUNTRY ? country : undefined,
      outlook: {
        feelsLikeC: num(current?.FeelsLikeC),
        humidity: num(current?.humidity),
        windKmph: num(current?.windspeedKmph),
        precipMM: num(current?.precipMM),
        maxC: num(today?.maxtempC),
        minC: num(today?.mintempC),
        snowCm: num(today?.totalSnow_cm),
        rainIn6h: rainChance(days, hour, 6),
      },
    }
    $.ui.invalidate('ui.render')
  } catch (err) {
    $.ui.log(`weather fetch failed: ${String(err)}; retrying in ${WEATHER_RETRY_MS / 1000}s`, { to: 'debug' })
    weather.retry = $.clock.after(WEATHER_RETRY_MS, () => void refreshWeather($))
  }
}

function scheduleRedraw($: EngineInterface, delayMs: number | null) {
  pending?.cancel()
  pending = undefined
  if (delayMs === null) return
  pending = $.clock.after(delayMs, () => $.ui.invalidate('ui.render'))
}

async function setState($: EngineInterface, kind: Kind | undefined) {
  begin(await $.clock.now(), kind)
  $.ui.invalidate('ui.render')
}

// Whether the band draws at all: the `enabled` setting, and /towsoon on|off for the session when /config refuses.
let enabled = true

// Saves `enabled` the way /config does, which reloads the module with it. The reason when it could not.
async function persist($: EngineInterface, value: boolean): Promise<string | undefined> {
  try {
    // The row's key as /config names it (a skills-dir copy may carry its source), else the plain one.
    const rows = await $.config.list().catch(() => [])
    const row = rows.find(r => r.provider.plugin.split('@')[0] === 'towsoon-band' && r.key.endsWith('.enabled'))
    const r = await $.config.set({ key: row?.key ?? 'towsoon-band.enabled', value })
    return 'deny' in r ? String(r.deny) : undefined
  } catch (err) {
    return String(err)
  }
}

export const register: Register = (on, options) => {
  enabled = options.enabled !== false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'towsoon',
      description: 'Turns the towsoon pet and weather footer on or off: /towsoon on|off, no argument toggles',
      argumentHint: '[on|off]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: 'towsoon' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg !== '' && arg !== 'on' && arg !== 'off') return { text: 'Usage: /towsoon [on|off]' }
    const value = arg === 'on' ? true : arg === 'off' ? false : !enabled
    enabled = value
    $.ui.invalidate('ui.render')
    const why = await persist($, value)
    return { text: `towsoon-band ${value ? 'on' : 'off'}.` + (why === undefined ? '' : ` (this session only: ${why})`) }
  })

  // The theme changes in /config; the label's colours follow the value written.
  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const result = await next(e)
    applyTheme(result.value)
    $.ui.invalidate('ui.render')
    return result
  })

  on('turn.start', async ($, e, next) => {
    await setState($, 'running')
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const kind = e.reason === 'error' || e.reason === 'refusal' ? 'failed' : e.reason === 'aborted' ? undefined : 'review'
    await setState($, kind)
    return next(e)
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    await setState($, 'waiting')
    return next(e)
  })

  // A question waits on the person; once a call finishes after a wait, the turn is working again.
  on('tool.call', async ($, e, next) => {
    if (e.tool === 'AskUserQuestion') await setState($, 'waiting')
    const result = await next(e)
    if (pet.kind === 'waiting') await setState($, 'running')
    return result
  })

  // What pointer.tsx posts from over the pet.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { over?: unknown; x?: unknown; y?: unknown } | null
    if (typeof data !== 'object' || data === null || typeof data.over !== 'boolean') return next(e)

    if (!data.over) {
      if (pointer.over) {
        const now = await $.clock.now()
        // The app starts the state's animation over once the pointer leaves.
        begin(now, pet.kind)
        pointer.over = false
        $.ui.invalidate('ui.render')
      }
      return next(e)
    }

    const wasOver = pointer.over
    const before = lookSprite(pointer.x, pointer.y)
    if (!wasOver) {
      const now = await $.clock.now()
      walked += idleStretch(now)
      pointer.over = true
    }
    if (typeof data.x === 'number') pointer.x = data.x
    if (typeof data.y === 'number') pointer.y = data.y
    if (!wasOver || lookSprite(pointer.x, pointer.y) !== before) $.ui.invalidate('ui.render')
    return next(e)
  })

  on('ui.render', { component: 'SessionMode', surface: 'terminal' }, async ($, e, next) => {
    // Off, the footer is the engine's own, and the band fetches and scans nothing.
    if (!enabled) return next(e)
    const now = await $.clock.now()
    if (pet.since === 0) begin(now, 'waving')
    if (!weather.started) {
      weather.started = true
      void readTheme($).then(() => $.ui.invalidate('ui.render'))
      void checkWeatherFrames($).then(() => $.ui.invalidate('ui.render'))
      void refreshWeather($)
      $.clock.every(WEATHER_REFRESH_MS, () => void (enabled && refreshWeather($)))
      $.clock.every(TERMINAL_CHECK_MS, () => void (enabled && checkTerminal($)))
    }
    // The first drawing waits for the first scan, so the picture never reaches a terminal that cannot draw it.
    terminal.first ??= checkTerminal($)
    await terminal.first
    const line = weather.reading ? weatherSegments(weather.reading) : []
    // The text no scale colours: near-white on a dark theme, dim on a light one.
    const plain = weather.dark ? { color: '#e8e8e8' } : { dimColor: true }
    const { Box, Text, Image, Client } = $.ui.resolve(e)
    const labels = (
      <Box>
        {e.props.modes.length > 0 && <Text dimColor>{e.props.modes.join(' & ')}</Text>}
        {line.length > 0 && e.props.modes.length > 0 && <Text dimColor>{'  '}</Text>}
        {line.map(seg => (
          <Text {...(seg.color ? { color: seg.color } : plain)}>{seg.text}</Text>
        ))}
      </Box>
    )
    if (!terminal.draws) {
      scheduleRedraw($, null)
      return (
        <Box flexDirection="column" alignItems="flex-end">
          {labels}
        </Box>
      )
    }
    const { sprite, x, delayMs } = currentFrame(now)
    scheduleRedraw($, delayMs)
    const upcoming = upcomingSprites(now)
    await Promise.all(upcoming.filter(s => !sources.has(s)).map(s => loadSource($, s)))
    for (const s of upcoming) if (!mounted.includes(s)) mounted.push(s)

    return (
      <Box flexDirection="column" alignItems="flex-end">
        {labels}
        <Box width={WALK_COLUMNS + COLS} height={ROWS} marginRight={MARGIN_RIGHT_COLUMNS}>
          <Box key="pet" width={COLS} height={ROWS} marginLeft={x}>
            {mounted.map(s => (
              <Box key={`sprite-${s}`} display={s === sprite ? 'flex' : 'none'}>
                <Image key={`towsoon-${s}`} source={sources.get(s)!} columns={COLS} rows={ROWS} alt="🐰" />
              </Box>
            ))}
            <Box position="absolute" top={0} left={0}>
              <Client key="pointer" module="./pointer.tsx" width={COLS} height={ROWS} />
            </Box>
          </Box>
        </Box>
      </Box>
    )
  })
}
