// A highlight tag inside code, a link or a tag shows as raw text or breaks it.
// So: first find every part to leave alone, then mark only outside those parts.
// When in doubt (for example text still streaming), leave it alone.

type Range = [start: number, end: number]

const WORD = '\\p{L}\\p{N}\\p{M}_'
const EDGES = new RegExp(`^[^${WORD}]+|[^${WORD}]+$`, 'gu')
const ONE_WORD = new RegExp(`^[${WORD}]+(?:[.\\-'’][${WORD}]+)*$`, 'u')

/** The selection as a search term, or '' unless it is a single word. */
export function toTerm(selected: string | undefined): string {
  if ((selected ?? '').length > 200) return ''
  const term = (selected ?? '').trim().replace(EDGES, '')
  const isWord = ONE_WORD.test(term) && /[\p{L}\p{N}]/u.test(term)
  return isWord && term.length >= 2 && term.length <= 60 ? term : ''
}

/** Index just past the `>` ending the tag at `from`; the end if unfinished. */
function tagEnd(text: string, from: number): number {
  // These three may hold a ">" and end only at their own closer.
  const opener = ['<!--', '<![CDATA[', '<?'].find(o => text.startsWith(o, from))
  if (opener !== undefined) {
    const close = opener === '<!--' ? '-->' : opener === '<?' ? '?>' : ']]>'
    const at = text.indexOf(close, from + 2)
    return at === -1 ? text.length : at + close.length
  }
  let quote = ''
  let last = ''
  let isValue = false // inside a value written without quotes
  let bracket = -1 // the first one passed over
  const isElement = /[A-Za-z/]/.test(text[from + 1] ?? '')
  for (let i = from + 1; i < text.length; i++) {
    const c = text[i]!
    if (quote !== '') {
      if (c === quote) quote = ''
    } else if ((c === '"' || c === "'") && last === '=') quote = c
    else if (c === '>') return i + 1
    // A tag cannot hold these here, so this was only a "<" in the text. Hand
    // what follows back to be read.
    else if (isElement && (c === '<' || (!isValue && last !== '=' && (c === '[' || c === ']'))))
      return bracket === -1 ? i : bracket
    else if (bracket === -1 && (c === '[' || c === ']')) bracket = i
    if (/\s/.test(c)) isValue = false
    else {
      isValue ||= last === '='
      last = c
    }
  }
  return text.length
}

/** Index just past the backtick run of exactly `length` after `from`, or -1. */
function codeEnd(text: string, from: number, length: number): number {
  const runs = /`+/g
  runs.lastIndex = from
  for (let run = runs.exec(text); run; run = runs.exec(text)) {
    if (run[0].length === length) return run.index + length
  }
  return -1
}

/**
 * For each `[`, the index just past its `]`. A bracket written inside code or a
 * tag does not count.
 */
function brackets(text: string): Map<number, number> {
  const found = new Map<number, number>()
  const waiting: number[] = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') i++
    else if (c === '`') {
      let length = 1
      while (text[i + length] === '`') length++
      const end = codeEnd(text, i + length, length)
      i = (end === -1 ? i + length : end) - 1
    } else if (c === '<' && /[A-Za-z/!?]/.test(text[i + 1] ?? '')) i = tagEnd(text, i) - 1
    else if (c === '[') waiting.push(i)
    else if (c === ']' && waiting.length > 0) found.set(waiting.pop()!, i + 1)
  }
  return found
}

/**
 * Index just past the `)` ending a link written as `(address "title")`, with
 * `from` at the `(`. Anything that does not read as one gives the text's end.
 */
function linkEnd(text: string, from: number): number {
  let i = from + 1
  const skipSpace = () => {
    while (/\s/.test(text[i] ?? '')) i++
  }
  /** Moves past the next unescaped `close`; false when there is none. */
  const skipPast = (close: string) => {
    for (i++; i < text.length; i++) {
      if (text[i] === '\\') i++
      else if (text[i] === close) return ++i > 0
    }
    return false
  }
  skipSpace()
  if (text[i] === '<') {
    if (!skipPast('>')) return text.length
  } else {
    for (let depth = 0; i < text.length && !/\s/.test(text[i]!); i++) {
      if (text[i] === '\\') i++
      else if (text[i] === '(') depth++
      else if (text[i] === ')' && depth-- === 0) break
    }
  }
  skipSpace()
  const quote = text[i]
  if (quote === '"' || quote === "'" || quote === '(') {
    if (!skipPast(quote === '(' ? ')' : quote)) return text.length
    skipSpace()
  }
  return text[i] === ')' ? i + 1 : text.length
}

/** How two spellings of a reference link's label are compared. */
function asLabel(label: string): string {
  return label.replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n').replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Parts to leave alone inside one paragraph; `code` also gets its code spans. */
function inline(text: string, labels: Set<string>): { skip: Range[]; code: Range[] } {
  const found: Range[] = []
  const code: Range[] = []
  for (const run of text.matchAll(/[^\s<>`]+/g)) {
    const isAddress = /:\/\/|www\.|@[^@]*\.[A-Za-z]{2}/i.test(run[0])
    if (isAddress) found.push([run.index, run.index + run[0].length])
  }
  const squares = brackets(text)
  const sticky = (pattern: RegExp, at: number) => {
    pattern.lastIndex = at
    return pattern.exec(text)?.[0]
  }
  /** Is the text inside these brackets the label of a link definition? */
  const isDefined = (open: number, close: number) =>
    close - open <= 1001 && labels.has(asLabel(text.slice(open + 1, close - 1)))
  let i = 0
  while (i < text.length) {
    const c = text[i]!
    let end = -1
    if (c === '\\' && /[!-/:-@[-`{-~]/.test(text[i + 1] ?? '')) {
      end = i + 2
    } else if (c === '`') {
      const length = sticky(/`+/y, i)!.length
      end = codeEnd(text, i + length, length)
      if (end === -1) end = text.length
      code.push([i, end])
    } else if (c === '<' && /[A-Za-z/!?]/.test(text[i + 1] ?? '')) {
      const highlight = sticky(/<(?:hl|mark|highlight)(?=[\s>])/iy, i)
      if (highlight) {
        // Through its own closing tag; failing that, through the short `</>`.
        const named = new RegExp(`</${highlight.slice(1)}\\s*>`, 'gi')
        named.lastIndex = i
        if (named.exec(text)) end = named.lastIndex
        else {
          const short = text.indexOf('</>', i)
          end = short === -1 ? text.length : short + 3
        }
      } else end = tagEnd(text, i)
    } else if (c === '[') {
      const label = squares.get(i)
      if (label !== undefined) {
        const next = text[label]
        if (next === '(') end = linkEnd(text, label)
        else if (next === '[') {
          const second = squares.get(label)
          if (second === undefined) end = text.length
          else {
            // "[x][]" takes its label from the first brackets.
            const isShort = second === label + 2
            if (isDefined(isShort ? i : label, isShort ? label : second)) end = second
          }
        } else if (isDefined(i, label)) end = label
      }
    } else if (c === '&') {
      const entity = sticky(/&#?\w+;/y, i)
      if (entity) end = i + entity.length
    }
    if (end === -1) i++
    else {
      found.push([i, end])
      i = end
    }
  }
  return { skip: found, code }
}

/** Is `at` inside one of these ranges? They are sorted and do not overlap. */
function isInside(ranges: Range[], at: number): boolean {
  let low = 0
  let high = ranges.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (ranges[middle]![1] <= at) low = middle + 1
    else high = middle
  }
  return low < ranges.length && ranges[low]![0] <= at
}

/** How many columns these characters fill from the start of a line. */
function width(start: string): number {
  let columns = 0
  for (const c of start) columns += c === '\t' ? 4 - (columns % 4) : 1
  return columns
}

/** Every part of a markdown text that must not get a highlight tag. */
function protectedRanges(text: string): Range[] {
  const found: Range[] = []
  const labels = new Set<string>()
  const definitions = new Set<number>() // where each definition's line starts
  // Any mix of quote and list marks may come first. Each turn of the loop must
  // take a mark, so the spaces before it can be split only one way.
  const definition = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*[ \t]*\[((?:\\[^]|[^\[\]\\]){1,999})\]:/gm
  for (const match of text.matchAll(definition)) {
    if (/\n[ \t>]*\n/.test(match[1]!)) continue
    labels.add(asLabel(match[1]!))
    definitions.add(match.index)
    found.push([match.index, match.index + match[0].length])
  }

  const code: Range[] = []
  let fence = ''
  let fenceDepth = 0 // how many `>` quote marks the fence sits under
  let fenceIndent = 0
  let itemIndent = 0 // for a fence opened beside a list mark: where it starts
  let isDefinition = false
  let paragraph: Range | undefined
  const flush = () => {
    if (!paragraph) return
    const [start, end] = paragraph
    const parts = inline(text.slice(start, end), labels)
    for (const [from, to] of parts.skip) found.push([start + from, start + to])
    for (const [from, to] of parts.code) code.push([start + from, start + to])
    paragraph = undefined
  }
  let offset = 0
  for (const line of text.split('\n')) {
    const start = offset
    const end = start + line.length
    offset = end + 1
    const quotes = /^(?: {0,3}>[ \t]?)*/.exec(line)![0]
    const depth = quotes.split('>').length - 1
    const body = line.slice(quotes.length)
    // A fence inside a quote ends where the quote ends.
    if (fence !== '' && depth < fenceDepth) fence = ''
    // One opened in a list item ends at the first line left of that item.
    // A deeper `>` is code in that fence, so then count the spaces before it.
    const indented = depth === fenceDepth ? body : fenceDepth === 0 ? line : undefined
    const before = indented === undefined ? undefined : /^[ \t]*(?=\S)/.exec(indented)?.[0]
    if (fence !== '' && before !== undefined && width(before) < itemIndent) fence = ''
    // Further in than 3 spaces it is not taken as a fence.
    const opening = /^( {0,3}(?:(?:[-*+]|\d+[.)])[ \t]+)?)(`{3,}(?=[^`]*$)|~{3,})/.exec(body)
    const isDeep = width(/^[ \t]*/.exec(body)![0]) >= 4
    if (fence !== '') {
      found.push([start, end])
      code.push([start, end])
      const closer = /^(\s*)(`{3,}|~{3,})\s*$/.exec(body)
      const isClosing =
        closer &&
        depth === fenceDepth &&
        width(closer[1]!) <= fenceIndent + 3 &&
        closer[2]![0] === fence[0] &&
        closer[2]!.length >= fence.length
      if (isClosing) fence = ''
    } else if (opening) {
      flush()
      fence = opening[2]!
      fenceDepth = depth
      fenceIndent = width(opening[1]!)
      itemIndent = /[^ ]/.test(opening[1]!) ? fenceIndent : 0
      found.push([start, end])
      code.push([start, end])
    } else if (body.trim() === '') {
      flush()
      isDefinition = false
    } else if (paragraph && isDeep && !isDefinition) {
      // This may continue the paragraph or be code, so leave it alone, but
      // keep it with the paragraph: a link or code span may run through it.
      found.push([start, end])
      paragraph = [paragraph[0], end]
    } else if (
      // Indented code, code that starts a list item, and a link definition
      // with whatever follows it (its title may be on the next lines).
      isDefinition ||
      definitions.has(start) ||
      isDeep ||
      /^\s*(?:[-*+]|\d+[.)])(?: {5}|\t)/.test(body)
    ) {
      flush()
      const isIndentedCode = !isDefinition && !definitions.has(start)
      if (isIndentedCode) code.push([start, end])
      isDefinition ||= definitions.has(start)
      found.push([start, end])
    } else {
      const marker = /^(?:[ \t]*(?:>|(?:[-*+]|\d+[.)])(?=\s)))+/.exec(body)?.[0]
      if (marker) found.push([end - body.length, end - body.length + marker.length])
      paragraph = [paragraph?.[0] ?? start, end]
      // A heading is one line: what follows is not part of it.
      if (/^ {0,3}#{1,6}(?:\s|$)/.test(body)) flush()
    }
  }
  flush()

  // Comments and raw HTML run across blank lines. One written as code is text.
  code.sort((a, b) => a[0] - b[0])
  const raw = /<!--|<!\[CDATA\[|<\?|<(script|style|pre|textarea|code)(?=[\s/>])/gi
  for (let open = raw.exec(text); open; open = raw.exec(text)) {
    if (text[open.index - 1] === '\\' || isInside(code, open.index)) continue
    const closer = open[1]
      ? `</${open[1]}\\s*>`
      : open[0] === '<!--' ? '-->' : open[0] === '<?' ? '\\?>' : '\\]\\]>'
    const close = new RegExp(closer, 'gi')
    close.lastIndex = raw.lastIndex
    const end = close.exec(text) ? close.lastIndex : text.length
    found.push([open.index, end])
    raw.lastIndex = end
  }
  return found
}

/** Wraps copies of `term` in crayon's highlight tag, ignoring letter case. */
export function mark(text: string, term: string): string {
  if (term === '') return text
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Whole words only: "port" must not light up "report", "port.ts" or a letter
  // that carries an extra mark. Stars inside a word are left too, as a tag
  // beside them would stop them working as emphasis.
  const match = new RegExp(
    `(?<![${WORD}]|[${WORD}](?:[.\\-'’]|[*~]+))${escaped}(?![${WORD}]|(?:[.\\-'’]|[*~]+)[${WORD}])`,
    'giu',
  )
  // The cheap check first: most replies do not hold the word at all.
  if (text.search(match) === -1) return text
  // Both lists run forwards, so one walk through the ranges is enough.
  const skip = protectedRanges(text).sort((a, b) => a[0] - b[0])
  let next = 0
  let skippedTo = 0 // the furthest end among ranges starting before the hit ends
  let result = ''
  let done = 0
  for (const hit of text.matchAll(match)) {
    const start = hit.index
    const end = start + hit[0].length
    while (next < skip.length && skip[next]![0] < end) {
      skippedTo = Math.max(skippedTo, skip[next++]![1])
    }
    // A tag right after a backslash would be escaped and shown as text.
    if (skippedTo > start || text[start - 1] === '\\') continue
    result += `${text.slice(done, start)}<hl>${hit[0]}</hl>`
    done = end
  }
  return result + text.slice(done)
}
