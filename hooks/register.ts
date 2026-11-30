import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { mark, toTerm } from './mark'

const word = atom({ plugin: 'wordlight', key: 'word' } as const, '')

export const register: Register = on => {
  // The rows that are replies. A selection anywhere else (your prompt, command
  // output, a pane, several rows at once) is ignored.
  const replies = new Set<string>()

  on('session.start', async ($, e, next) => {
    let isBusy = false
    let hasWarned = false

    const check = async () => {
      const selected = await $.ui.selection()
      const isInReply = selected?.requestId !== undefined && replies.has(selected.requestId)
      let term = isInReply ? toTerm(selected.text) : ''
      // Without crayon the tag would show as raw text, so add none.
      if (term !== '' && !(await $.command.list()).some(c => c.name === 'crayon')) term = ''
      // Compared with what is saved, not with a copy: `/clear` empties the saved
      // word, and a save that failed is tried again.
      if (term !== (await read($, word))) await update($, word, () => term)
    }

    // The mod API has no "selection changed" event, so ask a few times a second.
    $.clock.every(300, () => {
      if (isBusy) return
      isBusy = true
      void check()
        .catch(() => {
          // The message holds nothing from the selection.
          if (!hasWarned) $.ui.log('wordlight: could not check the selection; it will keep trying')
          hasWarned = true
        })
        .finally(() => {
          isBusy = false
        })
    })

    return next(e)
  })

  // Rewrites the reply's text and passes it on; crayon draws the tag.
  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    replies.add(e.requestId)
    const term = await read($, word)
    if (term === '') return next(e)
    // `/crayon off` hands replies back to Claude Code, which would show the tag.
    // Another mod's setting: its type is not part of this mod's contract.
    const crayon = await $.state.get({ plugin: 'crayon', key: 'prefs' } as never)
    if ((crayon as { value?: { isEnabled?: boolean } }).value?.isEnabled === false) return next(e)
    const text = mark(e.props.text, term)
    return text === e.props.text ? next(e) : next({ ...e, props: { ...e.props, text } })
  })
}
