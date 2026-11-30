// Parts left untouched: fenced code, inline code, tags, link targets, bare URLs.
// A highlight tag inside any of these would show as raw text or break it.
const SKIP = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|<[^<>\n]*>|\]\([^)\n]*\)|https?:\/\/\S+)/g

/** The selection as a search term, or '' when it is not worth highlighting. */
export function toTerm(selected: string | undefined): string {
  const term = (selected ?? '').trim()
  const isUsable =
    term.length >= 2 && term.length <= 60 && !/[\n<>`]/.test(term) && /[\p{L}\p{N}]/u.test(term)
  return isUsable ? term : ''
}

/** Wraps every copy of `term` in crayon's highlight tag, ignoring case. */
export function mark(text: string, term: string): string {
  if (term === '') return text
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // A whole word matches whole words only: "port" must not light up "report".
  const start = /^[\p{L}\p{N}_]/u.test(term) ? '(?<![\\p{L}\\p{N}_])' : ''
  const end = /[\p{L}\p{N}_]$/u.test(term) ? '(?![\\p{L}\\p{N}_])' : ''
  const match = new RegExp(start + escaped + end, 'giu')
  return text
    .split(SKIP)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(match, found => `<hl>${found}</hl>`)))
    .join('')
}
