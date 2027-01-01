# Watcher solves real open issues · لسه مفتوحة

**[Download Watcher free](https://www.ecusoftai.com/download-watcher.html)** (Windows and Linux) · **[حمّل Watcher مجانًا](https://www.ecusoftai.com/ar/download-watcher.html)** (ويندوز ولينكس)

Full runs of [Watcher](https://huggingface.co/spaces/ECUSOFTAI/Watcher), an AI agent for your own computer, on real issues that are still open in open source projects. Each folder holds one issue: the chat, every command, the patch and the tests, including what went wrong and what is not solved.

تجارب Watcher كاملة على مشاكل حقيقية لسه مفتوحة في مشاريع مفتوحة المصدر. كل فولدر فيه مشكلة واحدة: الشات، والأوامر، والحل، والاختبارات، واللي لسه ما اتحلش.

## #2 · Watcher adds dependency arrows to Mermaid Gantt charts (mermaid #3290)

One request in plain Arabic. Watcher read the issue and the source, wrote the arrows, opened the chart in a browser, saw that the arrowheads were missing and fixed them.

**Status:** the patch works in our copy. It is not part of Mermaid.

![Gantt chart with dependency arrows](mermaid-3290/after.png)

| | |
|---|---|
| Issue | [mermaid-js/mermaid#3290](https://github.com/mermaid-js/mermaid/issues/3290), open since August 2022 |
| Video, 3:40 | [YouTube](https://youtu.be/rX9FH5OSZZI) |
| Model | GPT-6-Luna through a ChatGPT account, thinking High |
| Work time | about 3 hours in 4 rounds |
| Model requests | 472 |
| Input tokens | 39.5M, 89% read from the cache |
| Output tokens | 133K |
| Gantt tests | 811 pass |

### Get the code

**[Download dependency-arrows.patch](https://github.com/ecusoftai/still-open/raw/main/mermaid-3290/dependency-arrows.patch)**

```sh
git clone https://github.com/mermaid-js/mermaid && cd mermaid
git checkout 8816152
git apply /path/to/dependency-arrows.patch
corepack pnpm install --frozen-lockfile
```

Turn it on for one chart (it is off by default):

```
%%{init: {"gantt": {"displayDependencies": true}}}%%
```

### Files in `mermaid-3290`

- `chat.md`: the chat from the first message to the last, in Arabic.
- `steps.jsonl`: 252 tool calls in order, with round, time, tool, status and input. Browser steps and tool outputs are not included.
- `dependency-arrows.patch`: the change, against `develop` at `8816152` (Mermaid 13.0.0).
- `dependency-house.mmd`, `house-before.svg`, `house-after.svg`, `before.png`, `after.png`: the example, a 15-task house build, with the option off and on.
- `dependency-target-above.mmd`, `dependency-target-above.svg`: a small chart where the later task sits in a row above.

### What went wrong on the way

- The first picture had lines but no arrowheads. Watcher saw it and fixed it.
- One arrow was hidden behind other tasks. We saw it in the picture and sent it back; the arrows are now drawn over the bars and under the text.
- We reviewed the code and found two faults: with the option off, a linked task was written differently than before, and an arrow to a task in a row above came from the wrong side. Watcher fixed both and added tests.
- Its first new arrow shape was worse than the old one. We wrote that to it while it was working; it changed course without stopping.
- The type check, the linter and a doubled line in two files had to be put right at the end. We sent the list, Watcher fixed it, and the checks are clean.
- The full test run of the project did not finish on our computer, so only the parts the change touches were tested.

The code was written by an AI agent and checked by running it. It is under the MIT license, like Mermaid. Thanks to the Mermaid team.

## #1 · Watcher fixes Arabic in the VS Code terminal (xterm.js #701)

One request in plain Arabic. Watcher read the source, wrote the patch and the tests, ran them, set up VSCodium and compared the pictures.

**Status, January 1, 2027:** the patch works in our copy of VSCodium and was sent to the xterm.js team; we are waiting for their answer. It is not part of xterm.js.

![before and after in VSCodium](xtermjs-701/before-after-vscodium.png)

| | |
|---|---|
| Issue | [xtermjs/xterm.js#701](https://github.com/xtermjs/xterm.js/issues/701), open since June 2017 |
| Our comment | [with the patch and the list of open points](https://github.com/xtermjs/xterm.js/issues/701#issuecomment-8276191143) |
| Video, 3:45 | [YouTube](https://youtu.be/Tthcy8tAfPs) |
| Model | Claude Opus 5.5, thinking High |
| Work time | about 3 hours in 5 rounds |
| Model requests | 292 |
| Input tokens | 33.4M, 94% read from the cache |
| Output tokens | 397K |
| Cost | about $30 (about $140 at the same prices without the cache) |

The numbers are for the main model. Two vision models that looked at screenshots are not counted.

### Get the code

**[Download arabic-bidi.patch](https://github.com/ecusoftai/still-open/raw/main/xtermjs-701/arabic-bidi.patch)**

```sh
git clone https://github.com/xtermjs/xterm.js && cd xterm.js
git checkout 196f7bc
git apply /path/to/arabic-bidi.patch
npm ci && npm run build && npm run esbuild
```

### Files in `xtermjs-701`

- `chat.md`: the chat from the first message to the last. The owner writes in Arabic. The long English parts are notes the agent wrote for itself when the chat was shortened.
- `steps.jsonl`: 251 tool calls in order, with round, time, tool, status and input. Tool outputs are not included.
- `arabic-bidi.patch`: 13 files, against xterm.js 6.0.0 (`196f7bc`).
- `tests/`, `compare.mjs`, `shot.mjs`, `dump.mjs`, `demo.html`: the test page and the checks. Paths point to `/home/user/arabic-terminal`; change them to your own folder.
- `gen_bidi_data.py`: builds the tables from the Unicode 18 data files, which you download from unicode.org.

### What went wrong on the way

- After round 1 the agent reported success, but the DOM renderer was hiding letters and its own test did not see it. The owner found it in the picture.
- Rounds 2 and 3 stopped on faults in Watcher itself. Both are fixed.
- Inside VSCodium a closing quote after Arabic text was drawn in the wrong place. Fixed in round 4.
- A file name in `ls` output was reversed. Fixed in round 5.

### What is not solved

Wrapped lines, links, programs that already write visual order (no BDSM support), a visible kashida in some words, and one spacing case in the DOM renderer. It was tested on a virtual screen with software rendering, not on a real graphics card.

### Credit

[A2M33's xterm-addon-bidi](https://github.com/A2M33/xterm-addon-bidi) came first and covers much of this. Thanks to the xterm.js team.

The code was written by an AI agent and checked by running it. It is under the MIT license, like xterm.js.

[Website](https://www.ecusoftai.com) · [YouTube](https://www.youtube.com/@WatcherAgent) · [Hugging Face](https://huggingface.co/datasets/ECUSOFTAI/still-open) · [Facebook](https://www.facebook.com/profile.php?id=61554274564874)
