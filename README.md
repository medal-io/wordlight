# wordlight

A Claude Code mod. Select a word in one of Claude's replies and every copy of
that word in the replies is highlighted.

## Removing the highlight

Clicking elsewhere or typing removes the blue selection, but **not** the
highlight (Esc did not remove it either): Claude Code keeps reporting your last selection to mods. To remove it:

- double-click a word in one of your own messages,
- select something else (selecting another word moves the highlight to it), or
- send your next message. Claude Code's documentation says running a command
  does this too.

### Optional shortcut

Claude Code has a `selection:clear` action with no default key. To clear both the
selection and the highlight with <kbd>Alt+U</kbd>, add this entry to the
`bindings` list in `~/.claude/keybindings.json` (`meta` is the Alt key). If that
list already has a `Scroll` entry, add only the `meta+u` line to it:

```json
{ "context": "Scroll", "bindings": { "meta+u": "selection:clear" } }
```

Press it **while the selection is still visible**: after a click or typing has
removed the selection, the key does nothing. Tested in `tmux`; your terminal or
desktop may use Alt+U for something else. wordlight does not change your keys.

## Needs

- Claude Code 2.1.332 or later (the version it was built on; mods are new and
  their API may change).
- The fullscreen terminal view (`/tui fullscreen`). Not tried elsewhere.
- The [crayon](https://github.com/jonpojonpo/cc-crayon) mod, installed and on.
  wordlight adds crayon's `<hl>` tag and crayon draws it. `plugin.json` lists
  crayon as a dependency, which also makes wordlight run before it: the other
  way round, crayon draws the reply first and nothing is highlighted. With crayon
  missing or disabled, Claude Code does not load wordlight; after `/crayon off`,
  wordlight adds nothing.

## Install

Install and enable crayon first, at the same scope you will use for wordlight.
At the prompt of a Claude Code terminal session (these two lines are from
crayon's own instructions):

```
/plugin marketplace add jonpojonpo/cc-crayon
/plugin install crayon@cc-crayon
```

Then install wordlight:

```
/plugin install wordlight --marketplace medal-io/wordlight
```

Answer `y` to add the marketplace, then choose a scope. Or from a shell:

```
claude plugin install wordlight --marketplace medal-io/wordlight
```

Remove it with `claude plugin uninstall wordlight`.

## What it matches

- One word of about 2 to 60 characters, holding at least one letter or digit.
  Underscores, and dots, hyphens and apostrophes inside it, are part of the word
  (`snake_case`, `mark.ts`, `wl-copy`).
- Whole words only, ignoring letter case: `mark` does not match `mark.ts`.
  Accents and Arabic vowel marks must match exactly. Text typed in different
  Unicode forms, and pairs such as `ß` and `SS`, do not match each other.
- Only Claude's replies: not your messages, command output or tool results.

It leaves code, links, tags, comments, `<pre>` and `<script>` blocks, and web or
email addresses alone. When unsure it skips the text, so some words stay
unhighlighted (for example in indented list lines, or after a backtick that is
never closed).

**Known limit:** wordlight uses its own small Markdown scanner, not a full
parser. Unusual or broken Markdown (such as unmatched `*` or `~`, or unfinished
tags) can still look wrong while a word is highlighted. Remove the highlight (see
above) to see the reply as normal.

## Privacy

While it runs, wordlight reads your current mouse selection about three times a
second. It acts only on a single word selected inside a reply, keeps it in the
session's memory, and does not save it to disk, send it anywhere, or show it
in the status line or a log.

## Development

```
claude plugin validate .
claude plugin test .
```

## License

MIT, see [LICENSE](LICENSE).
