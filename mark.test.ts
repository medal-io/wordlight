import { expect, test } from 'claude-code/testing'

import { mark, toTerm } from './hooks/mark'

test('marks whole words only, ignoring case', () => {
  expect(mark('Port and port, not report.', 'port')).toBe('<hl>Port</hl> and <hl>port</hl>, not report.')
})

test('leaves code, tags and link targets alone', () => {
  const text = '`port` <ok>port</ok> [x](https://a.dev/port)\n```\nport\n```'
  expect(mark(text, 'port')).toBe('`port` <ok><hl>port</hl></ok> [x](https://a.dev/port)\n```\nport\n```')
  expect(mark('<ok>fine</ok>', 'ok')).toBe('<ok>fine</ok>')
})

test('treats special characters and Arabic as plain text', () => {
  expect(mark('v1.2 and v1x2', 'v1.2')).toBe('<hl>v1.2</hl> and v1x2')
  expect(mark('كلمة هنا', 'كلمة')).toBe('<hl>كلمة</hl> هنا')
})

test('ignores selections that are not worth highlighting', () => {
  for (const bad of [undefined, '', 'a', '--', 'two\nlines', 'x'.repeat(61)]) {
    expect(toTerm(bad)).toBe('')
  }
  expect(toTerm('  widget ')).toBe('widget')
})
