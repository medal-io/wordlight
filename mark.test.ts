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

// Cases from the pre-release review: each of these must come back unchanged.
const untouched: Array<[string, string, string]> = [
  ["a link with brackets in its address", "[x](https://e.test/a_(x)/port)", "port"],
  ["a link inside a table", "| [x](https://e.test/a_(b)/port) |", "port"],
  ["a reference link definition", "[docs]: ./port/readme.md", "port"],
  ["a reference link that points at a label", "[see][port]\n\n[port]: ./x", "port"],
  ["double-backtick code", "``port``", "port"],
  ["double-backtick code holding a backtick", "`` a ` port ``", "port"],
  ["inline code over two lines", "`a\nport`", "port"],
  ["indented code", "    port = 1", "port"],
  ["tab-indented code", "\tport = 1", "port"],
  ["a longer fence holding a shorter one", "````\n```\nport\n````", "port"],
  ["a fence inside a quote", "> ```\n> port\n> ```", "port"],
  ["a fence still streaming", "```sh\nport", "port"],
  ["inline code still streaming", "`port", "port"],
  ["a tag still streaming", "<a href=\"port", "port"],
  ["a quoted > inside a tag", "<a title=\"foo > bar\">", "bar"],
  ["text already highlighted", "<hl>port</hl>", "port"],
  ["a www address", "www.example.test/port", "port"],
  ["an email address", "me@port.test", "port"],
  ["an HTML entity", "a &amp; b", "amp"],
  ["an ordered list number", "10. first", "10"],
  ["an accent written as a separate mark", "café", "cafe"],
  ["an Arabic word with a vowel mark", "كتبَ", "كتب"],
]

for (const [name, text, term] of untouched) {
  test(`leaves ${name} alone`, () => {
    expect(mark(text, term)).toBe(text)
  })
}

test("still marks prose around protected parts", () => {
  expect(mark("port `port` port", "port")).toBe("<hl>port</hl> `port` <hl>port</hl>")
  expect(mark("```\nx\n```\nport", "port")).toBe("```\nx\n```\n<hl>port</hl>")
  expect(mark("a < b, then port", "port")).toBe("a < b, then <hl>port</hl>")
  expect(mark("- port\n1. port\n| port |", "port")).toBe("- <hl>port</hl>\n1. <hl>port</hl>\n| <hl>port</hl> |")
  expect(mark("a stray ` mark\n\nport", "port")).toBe("a stray ` mark\n\n<hl>port</hl>")
  expect(mark("\\` port", "port")).toBe("\\` <hl>port</hl>")
})

test("accepts one word only and trims punctuation around it", () => {
  expect(toTerm("mark.ts,")).toBe("mark.ts")
  expect(toTerm("(wl-copy)")).toBe("wl-copy")
  for (const bad of ["two words", "a*b", "[x](y)", "a|b", "pass:word@host"]) {
    expect(toTerm(bad)).toBe("")
  }
})

// Cases from the second review.
const alsoUntouched: Array<[string, string, string]> = [
  ["code that starts a list item", "-     port", "port"],
  ["a link title on its own line", "[x]: /url\n  \"port\"", "port"],
  ["a script element", "<script>port()</script>", "port"],
  ["a pre element with a blank line", "<pre>\n\nport\n</pre>", "port"],
]

for (const [name, text, term] of alsoUntouched) {
  test(`leaves ${name} alone`, () => {
    expect(mark(text, term)).toBe(text)
  })
}

test("stays quick on a very long unfinished tag", () => {
  const text = "<a=" + "\"\"=".repeat(40000) + "port"
  const before = performance.now()
  mark(text, "port")
  expect(performance.now() - before < 500).toBe(true)
})

const heavy: Array<[string, string]> = [
  ["many open square brackets", "[".repeat(40000)],
  ["a long run with no spaces", "a".repeat(60000)],
  ["a long dotted run", "a.".repeat(40000)],
  ["many open angle brackets", "<a".repeat(40000)],
  ["many backtick runs", "` `` ".repeat(10000)],
]

for (const [name, text] of heavy) {
  test(`stays quick on ${name}`, () => {
    const before = performance.now()
    mark(`${text} port`, "port")
    expect(performance.now() - before < 500).toBe(true)
  })
}

// Cases from the third review.
const third: Array<[string, string, string]> = [
  ["a fence line indented too far to close it", "```\n    ```\nport\n```", "port"],
  ["a quoted fence line inside a plain fence", "```\n> ```\nport\n```", "port"],
  ["a bracket in a link title", "[click](https://a.test \"a) port\")", "port"],
  ["an address in angle brackets", "[click](<)>port)", "port"],
  ["a code bracket closing a link label", "[a `]` b](/port)", "port"],
  ["a code bracket opening a link label", "[`[` a](/port)", "port"],
  ["a reference label over two lines", "[foo\nport]\n\n[foo port]: /x", "port"],
  ["a reference label with extra spaces", "[foo  port]\n\n[foo port]: /x", "port"],
  ["a definition label over two lines", "[foo\nport]: /x", "port"],
  ["a comment with a blank line", "<!-- note\n\nport -->", "port"],
  ["a CDATA block with a blank line", "<![CDATA[\n\nport\n]]>", "port"],
  ["a highlight holding a short closing tag", "<mark>a </> port</mark>", "port"],
  ["a highlight tag in capitals", "<HL>port</HL>", "port"],
  ["stars inside a word", "foo*port*bar", "port"],
  ["the start of a dotted name", "mark.ts", "mark"],
  ["the start of a word with an apostrophe", "don\x27t", "don"],
  ["the end of a hyphenated word", "wl-copy", "copy"],
]

for (const [name, text, term] of third) {
  test(`leaves ${name} alone`, () => {
    expect(mark(text, term)).toBe(text)
  })
}

test("marks a word before final punctuation", () => {
  expect(mark("port. port- \x27port\x27", "port")).toBe("<hl>port</hl>. <hl>port</hl>- \x27<hl>port</hl>\x27")
})

test("is not misled by tags written as code", () => {
  expect(mark("`a <pre>`\n\nport", "port")).toBe("`a <pre>`\n\n<hl>port</hl>")
  expect(mark("```\n<!--\n```\nport", "port")).toBe("```\n<!--\n```\n<hl>port</hl>")
})

test("ends a quoted fence where the quote ends", () => {
  expect(mark("> ```\n> x\n\nport", "port")).toBe("> ```\n> x\n\n<hl>port</hl>")
})

test("matches letters that differ only by case form", () => {
  expect(mark("ΟΣΑ", "οςα")).toBe("<hl>ΟΣΑ</hl>")
})

test("does not accept underscores alone", () => {
  expect(toTerm("___")).toBe("")
})

test("stays quick with very many tags and matches", () => {
  const text = "<a> ".repeat(30000) + "port ".repeat(30000)
  const before = performance.now()
  mark(text, "port")
  expect(performance.now() - before < 500).toBe(true)
})

// Found by comparing with a real Markdown parser.
test('leaves a word right after a backslash alone', () => {
  expect(mark('a\\port', 'port')).toBe('a\\port')
  expect(mark('a\\\\ port', 'port')).toBe('a\\\\ <hl>port</hl>')
})

test('leaves a link definition inside a list item alone', () => {
  expect(mark('1. [x]: port', 'port')).toBe('1. [x]: port')
  expect(mark('- [x]: ./port', 'port')).toBe('- [x]: ./port')
  expect(mark('- [ ] port', 'port')).toBe('- [ ] <hl>port</hl>')
})

// From the final outside review; each was checked against a real Markdown parser.
test('reads brackets before an inline link as plain text', () => {
  expect(mark('[x][link](/port)', 'port')).toBe('[x][link](/port)')
  expect(mark('[x][link](/a) port', 'port')).toBe('[x][link](/a) <hl>port</hl>')
})

test('lets an indented line continue a paragraph', () => {
  for (const text of [
    '`code\n    mid\nport`',
    '[click\n    mid\nmore](/port)',
    '<hl>foo\n    mid\nport</hl>',
  ]) expect(mark(text, 'port')).toBe(text)
})

test('still leaves indented code under a heading alone', () => {
  expect(mark('# Title\n    port\n\nport', 'port')).toBe('# Title\n    port\n\n<hl>port</hl>')
})

test('is not fooled by > in a comment inside link text', () => {
  for (const comment of ['<!-- a > b ] -->', '<? a > b ] ?>', '<![CDATA[ a > b ] ]]>']) {
    const text = `[click ${comment} c](/port)`
    expect(mark(text, 'port')).toBe(text)
  }
})

test('ends a list item fence where the list item ends', () => {
  const text = '- ```\n  code\n```\nport\n```'
  expect(mark(text, 'port')).toBe(text)
  expect(mark('- ```\n  port\n\n  port\n  ```\nport', 'port'))
    .toBe('- ```\n  port\n\n  port\n  ```\n<hl>port</hl>')
  expect(mark('- ```\n  code\nport', 'port')).toBe('- ```\n  code\n<hl>port</hl>')
})

test('leaves a link definition behind mixed list and quote marks alone', () => {
  for (const text of ['- > [x]: /port', '- - [x]: /port', '> - > 1. [x]: /port'])
    expect(mark(text, 'port')).toBe(text)
})

test('stays quick with a long run of list marks', () => {
  const text = `${'-    '.repeat(20000)}port\n${'> -  '.repeat(20000)}port`
  const before = performance.now()
  mark(text, 'port')
  expect(performance.now() - before < 500).toBe(true)
})

test('does not end a fence early after an indented list mark', () => {
  // Four spaces in: this line is paragraph text, so no list item starts here.
  const text = 'x\n    - ```\nport `a`'
  expect(mark(text, 'port')).toBe(text)
})

test('keeps a list item fence open over code that starts with >', () => {
  for (const text of ['- ```\n  > port\n  port\n  ```', '> - ```\n>   > port\n>   port\n>   ```'])
    expect(mark(text, 'port')).toBe(text)
})

// From the second outside review.
test('does not open a fence on a line that is indented code', () => {
  for (const mark3 of ['```', '~~~']) {
    const text = `    ${mark3}\n\n${mark3}\nport\n${mark3}`
    expect(mark(text, 'port')).toBe(text)
  }
})

test('is not fooled by a < in text before a link', () => {
  for (const text of ['If i<n, see [a > b](/port)', '[a<b](url "a > port")'])
    expect(mark(text, 'port')).toBe(text)
  expect(mark('[a<b](/x) port', 'port')).toBe('[a<b](/x) <hl>port</hl>')
})

test('leaves the numbers of nested ordered lists alone', () => {
  for (const text of ['- 10. port', '1. 10. port', '> - 10) port'])
    expect(mark(text, '10')).toBe(text)
  expect(mark('- 10. has 10', '10')).toBe('- 10. has <hl>10</hl>')
})

test('counts a tab after a list mark as reaching the next tab stop', () => {
  const text = '-\t```\n\tcode\n\t```\n\n```\nport\n```'
  expect(mark(text, 'port')).toBe(text)
})

test('allows brackets where a real tag may hold them', () => {
  for (const text of ['<a href=](/port)>', '<a data=x[0] title="port">', '<!x ](/port)>'])
    expect(mark(text, 'port')).toBe(text)
})

test('reads again from the first bracket when it was not a tag after all', () => {
  const text = '<a href=[x\n](/port)'
  expect(mark(text, 'port')).toBe(text)
})

// Spaces then a tab reach column 4 too, so the line is indented code.
test('leaves code indented with spaces and a tab alone', () => {
  for (const text of [' \tport', '  \tport', '   \tport', 'text\n\n \tport = 1'])
    expect(mark(text, 'port')).toBe(text)
  expect(mark('   port', 'port')).toBe('   <hl>port</hl>')
})

test('keeps a paragraph whole across a line indented with a tab', () => {
  const text = '`a\n \tb\nport`'
  expect(mark(text, 'port')).toBe(text)
})
