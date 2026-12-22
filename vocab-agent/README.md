# What's that called? From a terminal

The same picture dictionary as https://cburr1844.github.io/vocab/, for people who like typing.
One file. Nothing to install, no account, no key. It needs [Node](https://nodejs.org) 18 or newer.

## Try it

```bash
curl -O https://cburr1844.github.io/vocab-agent/vocab.mjs
node vocab.mjs find "box that pops up in the middle"
```

It answers with the real name, what it is, an everyday comparison and a sentence to paste into your AI.

## Everything it does

| You type | You get |
| --- | --- |
| `node vocab.mjs find "blurry lights behind a person"` | the word, and a few that are close |
| `node vocab.mjs show bokeh` | everything about one word |
| `node vocab.mjs pack modal toast` | one message for your AI, from several words |
| `node vocab.mjs check` | a check of every word in the library |
| `node vocab.mjs draft "Bottom sheet"` | a blank form for a new word |
| `node vocab.mjs add my-word.json` | a check of your new word. Nothing is saved |
| `node vocab.mjs add my-word.json --save` | your word, kept in `drafts/` next to the tool |

Add `--json` to `find`, `show` or `check` when another program reads the answer.

## Rules it keeps

1. It never changes or deletes a finished word.
2. It never accepts a new word without a source: an https address that explains it.
3. `add` only checks. It saves when you say `--save`, and then only as a draft.
4. A person reads the draft and opens its source before the word joins the library.

## Add a missing word

1. `node vocab.mjs draft "Your word" > my-word.json`
2. Fill in the form.
3. `node vocab.mjs add my-word.json` until it says it is ready.
4. Put the file in `vocab-agent/drafts/` and open a pull request.

`check-words.yml` is a ready GitHub Action. It checks the library and every new word in `vocab-agent/drafts/` on each pull request that changes one of these two folders.
