# wordlight

Select a word in Claude Code (fullscreen terminal) and every copy of it in
Claude's replies is highlighted. Ignores upper/lower case. Skips code, tags and
web addresses. User messages and tool output are not highlighted.

Needs the crayon mod, turned on: wordlight adds its `<hl>` tag and crayon draws it.

Check it: `claude plugin validate .` and `claude plugin test .`

Remove: `claude plugin uninstall wordlight`, or delete the folder if you copied it
into `~/.claude/skills/`.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install wordlight --marketplace medal-io/wordlight
```

Answer `y` to add the marketplace, then choose a scope.

From a shell:

```
claude plugin install wordlight --marketplace medal-io/wordlight
```

This repository is private: only invited people can install it, and their
computer needs a GitHub login for git (an SSH key, or `gh auth login` then
`gh auth setup-git`).
