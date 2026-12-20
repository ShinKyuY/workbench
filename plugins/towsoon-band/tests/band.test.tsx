import { expect, mock, test, type Mounted } from 'claude-code/testing'

const FOOTER = {
  plugin: 'towsoon-band',
  component: 'SessionMode',
  props: { modes: [] as readonly string[] },
  surface: 'terminal',
} as const

type Footer = Mounted<'terminal', 'SessionMode'>

// A transparent 1x1 PNG, base64: what a mocked fs.read hands the plugin.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg=='

// The sprite whose wrapper Box shows; the others stay mounted, hidden.
async function shown(ui: Footer): Promise<number | undefined> {
  const boxes = await ui.findAll({ type: 'Box' })
  const box = boxes.find(b => b.key?.startsWith('sprite-') && b.props.display === 'flex')
  return box?.key === undefined ? undefined : Number(box.key.slice('sprite-'.length))
}

// The pet's column within its strip.
async function petColumn(ui: Footer): Promise<unknown> {
  return (await ui.find({ type: 'Box', key: 'pet' }))?.props.marginLeft
}

// The sprite showing, and the pet's column.
async function pose(ui: Footer): Promise<unknown[]> {
  return [await shown(ui), await petColumn(ui)]
}

// The keys of the mounted Images, in mount order.
async function imageKeys(ui: Footer): Promise<unknown[]> {
  return (await ui.findAll({ type: 'Image' })).map(image => image.key)
}

test('wakes up waving, 12 columns by 6 rows, at the right end of its strip', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  expect(await shown(ui)).toBe(24)
  expect((await ui.find({ type: 'Image' }))?.props).toMatchObject({ columns: 12, rows: 6 })
  const boxes = await ui.findAll({ type: 'Box' })
  expect(boxes.some(box => box.props.width === 34 && box.props.marginRight === 1)).toBe(true)
  expect(await petColumn(ui)).toBe(22)

  await ui.unmount()
})

test('keeps the session mode labels above the pet', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount({ ...FOOTER, props: { modes: ['focus', 'memory paused'] } })

  expect(await ui.find({ type: 'Text', text: 'focus & memory paused' })).toBeDefined()

  await ui.unmount()
})

test('sends each frame as inline PNG bytes when the file reads', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('fs.read', () => ({ value: { base64: PNG } }))
  const ui = await $.ui.mount(FOOTER)

  expect((await ui.find({ type: 'Image' }))?.props.source).toEqual({ png: PNG })

  await ui.unmount()
})

test('waves three times, then idles at the Codex pace', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  await clock.advance(140)
  expect(await shown(ui)).toBe(25)
  // Three waves: (140 * 3 + 280) * 3 ms, the first 140 already gone.
  await clock.advance(2100 - 140)
  expect(await shown(ui)).toBe(0)
  await clock.advance(1680)
  expect(await shown(ui)).toBe(1)

  await ui.unmount()
})

test('rests, then walks left across its strip and back, when nothing else plays', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  // The waves end at 2100 ms, and the pet rests at the strip's right end.
  await clock.advance(2100)
  expect(await pose(ui)).toEqual([0, 22])
  // Then the left run row, its frames held 1.5 times as long as the app's, a column every 398 ms.
  await clock.advance(3000)
  expect(await pose(ui)).toEqual([16, 22])
  await clock.advance(398)
  expect(await pose(ui)).toEqual([18, 21])
  // Twenty-two columns on it rests at the left end, then takes the right run row back.
  await clock.advance(22 * 398 - 398)
  expect(await pose(ui)).toEqual([0, 0])
  await clock.advance(3000)
  expect(await pose(ui)).toEqual([8, 0])
  await clock.advance(22 * 398)
  expect(await pose(ui)).toEqual([0, 22])

  await ui.unmount()
})

test('a state stops the walk where it is, and the walk goes on from there', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  on('classic.PermissionRequest', () => ({}))
  const ui = await $.ui.mount(FOOTER)

  // The waves, the rest, then five columns of the walk left.
  await clock.advance(2100 + 3000 + 5 * 398)
  expect(await petColumn(ui)).toBe(17)

  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} })
  await clock.settle()
  expect(await pose(ui)).toEqual([48, 17])

  // The waiting row plays three times, (150 * 5 + 260) * 3 ms, and the walk picks up mid-stride.
  await clock.advance(3030)
  expect(await pose(ui)).toEqual([18, 17])
  await clock.advance(398)
  expect(await petColumn(ui)).toBe(16)

  await ui.unmount()
})

test('keeps every drawn sprite mounted, so a repeat sends no new picture', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  await clock.advance(700)
  const keys = await imageKeys(ui)
  expect(keys.slice(0, 4)).toEqual(['towsoon-24', 'towsoon-25', 'towsoon-26', 'towsoon-27'])
  // A whole rest-and-walk cycle on, every sprite mounted then is still mounted, in the same order.
  await clock.advance(2 * (3000 + 22 * 398))
  expect((await imageKeys(ui)).slice(0, keys.length)).toEqual(keys)

  await ui.unmount()
})

test('mounts the run row before the walk starts, so its first frames do not draw blank', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  // A second before the walk left, the pet still rests, with the whole left run row already mounted.
  await clock.advance(2100 + 3000 - 1000)
  expect(await pose(ui)).toEqual([1, 22])
  const left = [16, 17, 18, 19, 20, 21, 22, 23].map(s => `towsoon-${s}`)
  expect(await imageKeys(ui)).toEqual(expect.arrayContaining(left))

  await ui.unmount()
})

test('a permission ask plays the waiting row, and the next finished call runs again', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  on('classic.PermissionRequest', () => ({}))
  on('tool.call', () => ({ deny: 'test' }))
  const ui = await $.ui.mount(FOOTER)

  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} })
  await clock.settle()
  expect(await shown(ui)).toBe(48)
  await clock.advance(150)
  expect(await shown(ui)).toBe(49)

  await $.tool.call({ tool: 'Bash', command: 'true' })
  await clock.settle()
  expect(await shown(ui)).toBe(56)

  await ui.unmount()
})

test('turns to face the pointer as soon as it arrives, without a jump', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  // The pointer sits up and to the right.
  await ui.pointer({ type: 'enter', x: 11, y: 0, in: 'pointer' })
  await clock.settle()
  expect(await shown(ui)).toBe(74)

  await ui.pointer({ type: 'move', x: 5, y: 0, in: 'pointer' })
  await clock.settle()
  expect(await shown(ui)).toBe(72)

  await ui.pointer({ type: 'move', x: 0, y: 0, in: 'pointer' })
  await clock.settle()
  expect(await shown(ui)).toBe(86)

  await ui.unmount()
})

test('starts the state over once the pointer leaves', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  const ui = await $.ui.mount(FOOTER)

  await clock.advance(3000)
  await ui.pointer({ type: 'enter', x: 8, y: 2, in: 'pointer' })
  await clock.advance(900)
  await ui.pointer({ type: 'leave', x: 8, y: 2, in: 'pointer' })
  await clock.settle()
  expect(await shown(ui)).toBe(24)

  await ui.unmount()
})

test('leaves the footer to the engine off the terminal', async ($, on) => {
  on('ui.render', { component: 'SessionMode' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({ ...FOOTER, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeDefined()

  await ui.unmount()
})

// What wttr.in answers for an overcast 25 °C: code 122 lands in the cloudy frames, 96 to 103.
const SLOTS = (chance: string) => Array.from({ length: 8 }, (_, i) => ({ time: String(i * 300), chanceofrain: chance }))
const overcast = () => ({
  current_condition: [{ temp_C: '25', weatherCode: '122', FeelsLikeC: '24', humidity: '40', windspeedKmph: '8', precipMM: '0.0' }],
  nearest_area: [{ country: [{ value: 'Japan' }] }],
  weather: [
    { maxtempC: '28', mintempC: '17', totalSnow_cm: '0.0', hourly: SLOTS('20') },
    { maxtempC: '27', mintempC: '16', totalSnow_cm: '0.0', hourly: SLOTS('20') },
  ],
})
const OVERCAST = JSON.stringify(overcast())
// wttr.in answering `text`, and wttr.in down.
const reply = (text: string) => ({ value: { ok: true, status: 200, headers: {}, text } })
const UNAVAILABLE = { value: { ok: false, status: 503, headers: {}, text: '' } }

test('shows the weather and temperature, and rests in the weather frames', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  on('fs.exists', () => ({ value: true }))
  on('http.fetch', () => reply(OVERCAST))
  const ui = await $.ui.mount(FOOTER)

  expect((await ui.find({ type: 'Text', text: 'Japan ' }))?.props.color).toBe('#c9a8ff')
  expect((await ui.find({ type: 'Text', text: '흐림 ' }))?.props.color).toBe('#b0b0b0')
  // The outlook follows on the same line, today's low~high first, each value in its own colour, one
  // space apart; no rain or snow today, so neither amount shows, and 8 km/h is a breeze.
  for (const text of ['17', '~', '28°', ' 바람 ', '약']) {
    expect(await ui.find({ type: 'Text', text })).toBeDefined()
  }
  // 40% humidity stays off the line; it shows from 50%.
  expect(await ui.find({ type: 'Text', text: ' 습도 ' })).toBeUndefined()
  // Feeling 24 °C at 25 °C is within 3 degrees, so the feels-like stays off the line.
  expect(await ui.find({ type: 'Text', text: ' 체감 ' })).toBeUndefined()
  // A 20% chance of rain stays off the line; it shows from 35%.
  expect(await ui.find({ type: 'Text', text: ' 강수 ' })).toBeUndefined()
  // 17 °C is sky blue on the temperature scale; the breeze is sky blue.
  expect((await ui.find({ type: 'Text', text: '17' }))?.props.color).toBe('#79d1ff')
  expect((await ui.find({ type: 'Text', text: '약' }))?.props.color).toBe('#a8e4ff')
  expect(await ui.find({ type: 'Text', text: '20%' })).toBeUndefined()
  // 25 °C sits near the warm end: a yellow-orange, not the label's white.
  const temp = await ui.find({ type: 'Text', text: '25°C' })
  expect(temp?.props.color).toMatch(/^#[0-9a-f]{6}$/)
  expect(temp?.props.color).not.toBe('#e8e8e8')
  // The waves end at 2100 ms, and the rest plays the cloudy frames instead of the idle row.
  await clock.advance(2100)
  expect(await shown(ui)).toBe(96)
  await clock.advance(375)
  expect(await shown(ui)).toBe(97)

  await ui.unmount()
})

test('leaves the country off the line in South Korea', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const home = overcast()
  home.nearest_area = [{ country: [{ value: 'South Korea' }] }]
  on('http.fetch', () => reply(JSON.stringify(home)))
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: '흐림 ' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'South Korea ' })).toBeUndefined()

  await ui.unmount()
})

test('idles as before when the weather does not load', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  on('http.fetch', () => UNAVAILABLE)
  const ui = await $.ui.mount(FOOTER)

  await clock.advance(2100)
  expect(await shown(ui)).toBe(0)
  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeUndefined()

  await ui.unmount()
})

test('tries a failed weather fetch again a minute later', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  let calls = 0
  on('http.fetch', () => (++calls === 1 ? UNAVAILABLE : reply(OVERCAST)))
  const ui = await $.ui.mount(FOOTER)

  await clock.advance(59_000)
  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeUndefined()
  await clock.advance(1_000)
  expect(calls).toBe(2)
  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeDefined()

  await ui.unmount()
})

test('colours the temperature from blue when cold to red when hot', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('http.fetch', () => reply(JSON.stringify({ current_condition: [{ temp_C: '-15', weatherCode: '338' }], weather: [{ hourly: SLOTS('60') }, { hourly: SLOTS('60') }] })))
  const ui = await $.ui.mount(FOOTER)

  expect((await ui.find({ type: 'Text', text: '눈 ' }))?.props.color).toBe('#cfe8ff')
  // A 60% chance of rain shows, a single space in like every item.
  expect(await ui.find({ type: 'Text', text: ' 강수 ' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: '60%' }))?.props.color).toMatch(/^#[0-9a-f]{6}$/)
  const cold = await ui.find({ type: 'Text', text: '-15°C' })
  expect(cold?.props.color).toBe('#0000ff')

  await ui.unmount()
})

test('idles in its own row while any weather frame is missing', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  on('fs.exists', (_$, e) => ({ value: !String(e.path).endsWith('frame_119.png') }))
  on('http.fetch', () => reply(OVERCAST))
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeDefined()
  await clock.advance(2100)
  expect(await shown(ui)).toBe(0)

  await ui.unmount()
})

test('loads the weather even when a turn starts before the footer is first drawn', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('turn.start', () => ({ turnId: 't' }))
  on('http.fetch', () => reply(OVERCAST))
  await $.turn.start({ text: 'hi', turnId: 't' })
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeDefined()

  await ui.unmount()
})

test('shows the feels-like only when it is 3 degrees or more off the reading', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const body = overcast()
  body.current_condition[0]!.FeelsLikeC = '22'
  on('http.fetch', () => reply(JSON.stringify(body)))
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: ' 체감 ' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: '22°' }))?.props.color).toMatch(/^#[0-9a-f]{6}$/)

  await ui.unmount()
})

test('puts the rain amount on the weather label and drops the humidity while it rains', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const body = overcast()
  body.current_condition[0]!.weatherCode = '296'
  body.current_condition[0]!.precipMM = '8.3'
  body.current_condition[0]!.humidity = '87'
  on('http.fetch', () => reply(JSON.stringify(body)))
  const ui = await $.ui.mount(FOOTER)

  expect((await ui.find({ type: 'Text', text: '비 8.3mm ' }))?.props.color).toBe('#4fb8ff')
  expect(await ui.find({ type: 'Text', text: ' 비 8.3mm' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: ' 습도 ' })).toBeUndefined()

  await ui.unmount()
})

test('puts the amount fallen on the label whatever the weather', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const body = overcast()
  body.current_condition[0]!.precipMM = '0.4'
  body.current_condition[0]!.humidity = '87'
  on('http.fetch', () => reply(JSON.stringify(body)))
  const ui = await $.ui.mount(FOOTER)

  expect((await ui.find({ type: 'Text', text: '흐림 0.4mm ' }))?.props.color).toBe('#b0b0b0')
  expect(await ui.find({ type: 'Text', text: ' 비 0.4mm' })).toBeUndefined()
  // Only rain drops the humidity.
  expect(await ui.find({ type: 'Text', text: ' 습도 ' })).toBeDefined()

  await ui.unmount()
})

test('shows the humidity only from 50%', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const body = overcast()
  body.current_condition[0]!.humidity = '50'
  on('http.fetch', () => reply(JSON.stringify(body)))
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: ' 습도 ' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: '50%' }))?.props.color).toMatch(/^#[0-9a-f]{6}$/)

  await ui.unmount()
})

// What the terminal scan prints: the session's pty and its size, then a line per client attached.
const scan = (...clients: string[]) => ({
  value: {
    exitCode: 0,
    stdout: ['tty ttys001 38 99', ...clients.map(env => `client ${env}`)].join('\n') + '\n',
    stderr: '',
    isStdoutTruncated: false,
    isStderrTruncated: false,
  },
})

test('keeps the pet off a terminal that cannot draw it, the weather line staying', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('http.fetch', () => reply(OVERCAST))
  on('process.run', () => scan('TERM=xterm-256color'))
  const ui = await $.ui.mount(FOOTER)

  expect(await imageKeys(ui)).toEqual([])
  expect(await ui.find({ type: 'Text', text: '25°C' })).toBeDefined()

  await ui.unmount()
})

for (const env of ['TERM_PROGRAM=rex TERM=xterm-256color', 'TERM_PROGRAM=ghostty TERM=xterm-ghostty', 'TERM_PROGRAM=iTerm.app TERM=xterm-256color', 'TERM=xterm-kitty KITTY_WINDOW_ID=1']) {
  test(`draws the pet on ${env}`, async ($, on) => {
    mock.clock(on, { now: 1_000 })
    on('process.run', () => scan(env))
    const ui = await $.ui.mount(FOOTER)

    expect(await shown(ui)).toBe(24)

    await ui.unmount()
  })
}

test('draws the pet when one of two terminals of the same size can', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  on('process.run', () => scan('TERM=xterm-256color', 'TERM_PROGRAM=rex TERM=xterm-256color'))
  const ui = await $.ui.mount(FOOTER)

  expect(await shown(ui)).toBe(24)

  await ui.unmount()
})

test('follows the session to another terminal at the next scan, and skips the scan while the size holds', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000 })
  let client = 'TERM=xterm-256color'
  const asked: string[] = []
  on('process.run', (_$, e) => {
    asked.push(String(e.argv[4]))
    // The pty the plugin names is still the size it was: nothing to scan.
    return e.argv[4] === 'ttys001' && client === 'TERM=xterm-256color' ? { value: { ...scan().value, stdout: 'same\n' } } : scan(client)
  })
  const ui = await $.ui.mount(FOOTER)
  expect(await imageKeys(ui)).toEqual([])

  await clock.advance(3000)
  expect(asked).toEqual(['', 'ttys001'])
  expect(await imageKeys(ui)).toEqual([])

  client = 'TERM_PROGRAM=rex TERM=xterm-256color'
  await clock.advance(3000)
  expect((await imageKeys(ui)).length).toBeGreaterThan(0)

  await ui.unmount()
})

test('turned off in the settings, leaves the footer to the engine and scans nothing', { options: { enabled: false } }, async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const runs: unknown[] = []
  on('process.run', e => {
    runs.push(e)
    return scan('TERM_PROGRAM=rex TERM=xterm-256color')
  })
  on('ui.render', { component: 'SessionMode' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount(FOOTER)

  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeDefined()
  expect(await imageKeys(ui)).toEqual([])
  expect(runs).toEqual([])

  await ui.unmount()
})

test('/towsoon off hides the pet, /towsoon toggles it back, and both save through /config', async ($, on) => {
  mock.clock(on, { now: 1_000 })
  const sets: unknown[] = []
  on('config.set', ($, e) => {
    sets.push({ key: e.key, value: e.value })
    return { value: e.value } as never
  })
  const ui = await $.ui.mount(FOOTER)
  expect(await shown(ui)).toBe(24)

  const off = await $.command.run({ command: 'towsoon', args: 'off' } as never)
  expect(off.text).toBe('towsoon-band off.')
  expect(await imageKeys(ui)).toEqual([])

  const toggled = await $.command.run({ command: 'towsoon', args: '' } as never)
  expect(toggled.text).toBe('towsoon-band on.')
  expect(await shown(ui)).toBeDefined()

  expect(sets).toEqual([
    { key: 'towsoon-band.enabled', value: false },
    { key: 'towsoon-band.enabled', value: true },
  ])
  await ui.unmount()
})

test('a setting /config refuses still holds for the session, and says so', async ($, on) => {
  on('config.set', () => ({ deny: 'locked by policy' }) as never)
  const off = await $.command.run({ command: 'towsoon', args: 'off' } as never)
  expect(off.text).toBe('towsoon-band off. (this session only: locked by policy)')
})

test('/towsoon with another argument shows the usage', async ($, on) => {
  const r = await $.command.run({ command: 'towsoon', args: 'maybe' } as never)
  expect(r.text).toBe('Usage: /towsoon [on|off]')
})
