import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { mark, toTerm } from './mark'

const word = atom({ plugin: 'wordlight', key: 'word' } as const, '')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    let shown: string | undefined
    let isBusy = false

    // The mod API has no "selection changed" event, so ask a few times a second.
    $.clock.every(300, () => {
      if (isBusy) return
      isBusy = true
      void (async () => {
        const term = toTerm((await $.ui.selection())?.text)
        if (term !== shown) {
          shown = term
          await update($, word, () => term)
          $.ui.status(term === '' ? undefined : `wordlight: ${term}`)
        }
      })().finally(() => {
        isBusy = false
      })
    })

    return next(e)
  })

  // Rewrites the reply's text and passes it on; crayon draws the tag.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const term = await read($, word)
    const text = mark(e.props.text, term)
    return text === e.props.text ? next(e) : next({ ...e, props: { ...e.props, text } })
  })
}
