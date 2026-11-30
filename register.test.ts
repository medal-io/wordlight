import { expect, mock, test } from 'claude-code/testing'

type World = {
  selection?: { text: string; requestId?: string }
  commands: string[]
  failReads: number
  isCrayonOff: boolean
}

/** Stands in for the engine and records what the mod lets through. */
async function start($: any, on: any, changes: Partial<World> = {}) {
  const world: World = { commands: ['crayon'], failReads: 0, isCrayonOff: false, ...changes }
  const drawn = new Map<string, string>()
  const shown: unknown[] = []
  const clock = mock.clock(on)
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.list', () => ({ value: world.commands.map(name => ({ name })) }))
  on('ui.selection', () => {
    if (world.failReads-- > 0) throw new Error('no answer')
    return { value: world.selection }
  })
  on('ui.status', (_: any, e: any) => (shown.push(e), { value: undefined }))
  on('ui.toast', (_: any, e: any) => (shown.push(e), { value: undefined }))
  on('ui.log', (_: any, e: any) => (shown.push(e), { value: undefined }))
  on('state.get', { plugin: 'crayon' }, () => ({
    value: { value: world.isCrayonOff ? { isEnabled: false } : undefined, version: 0 },
  }))
  on('ui.render', (_: any, e: any, next: any) => (drawn.set(e.requestId, e.props.text), next(e)))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const row = (requestId: string, text: string) =>
    $.ui.mount({
      plugin: 'wordlight',
      component: 'AssistantMessage',
      surface: 'terminal',
      requestId,
      props: { text, isFirstOfReply: true },
    })
  return { world, drawn, shown, clock, row }
}

test('marks every reply when the word is selected in a reply', async ($, on) => {
  const { world, drawn, clock, row } = await start($, on)
  await row('a', 'port one')
  await row('b', 'two port')
  world.selection = { text: 'port', requestId: 'a' }
  await clock.advance(300)
  expect(drawn.get('a')).toBe('<hl>port</hl> one')
  expect(drawn.get('b')).toBe('two <hl>port</hl>')
  world.selection = undefined
  await clock.advance(300)
  expect(drawn.get('a')).toBe('port one')
})

test('ignores a selection that is not in one of the replies', async ($, on) => {
  const { world, drawn, clock, row } = await start($, on)
  await row('a', 'port one')
  for (const requestId of [undefined, 'tool-row']) {
    world.selection = { text: 'port', requestId }
    await clock.advance(300)
    expect(drawn.get('a')).toBe('port one')
  }
})

test('never puts the selected text on screen by itself', async ($, on) => {
  const { world, shown, clock, row } = await start($, on)
  await row('a', 'hunter2')
  world.selection = { text: 'hunter2', requestId: 'a' }
  await clock.advance(900)
  expect(JSON.stringify(shown).includes('hunter2')).toBe(false)
})

test('carries on after the selection cannot be read', async ($, on) => {
  const { world, drawn, clock, row } = await start($, on, { failReads: 2 })
  await row('a', 'port')
  world.selection = { text: 'port', requestId: 'a' }
  await clock.advance(900)
  expect(drawn.get('a')).toBe('<hl>port</hl>')
})

test('adds no tags when crayon is not loaded', async ($, on) => {
  const { world, drawn, clock, row } = await start($, on, { commands: [] })
  await row('a', 'port')
  world.selection = { text: 'port', requestId: 'a' }
  await clock.advance(300)
  expect(drawn.get('a')).toBe('port')
})

test('adds no tags when crayon is switched off', async ($, on) => {
  const { world, drawn, clock, row } = await start($, on, { isCrayonOff: true })
  await row('a', 'port')
  world.selection = { text: 'port', requestId: 'a' }
  await clock.advance(300)
  expect(drawn.get('a')).toBe('port')
})

test('highlights again after the saved word is cleared', async ($, on) => {
  // `/clear` starts a new session with empty state while the mod keeps running.
  let isCleared = false
  on('state.get', { plugin: 'wordlight' }, async (_, e, next) => {
    const held: any = await next(e)
    return isCleared ? { value: { ...held.value, value: undefined } } : held
  })
  on('state.set', { plugin: 'wordlight' }, (_, e, next) => ((isCleared = false), next(e)))
  const { world, drawn, clock, row } = await start($, on)
  await row('a', 'port')
  world.selection = { text: 'port', requestId: 'a' }
  await clock.advance(300)
  isCleared = true
  await clock.advance(300)
  expect(isCleared).toBe(false)
  expect(drawn.get('a')).toBe('<hl>port</hl>')
})
