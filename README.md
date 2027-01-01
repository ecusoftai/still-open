# Watcher solves real open issues · لسه مفتوحة

**[Download Watcher free](https://www.ecusoftai.com/download-watcher.html)** (Windows and Linux) · **[حمّل Watcher مجانًا](https://www.ecusoftai.com/ar/download-watcher.html)** (ويندوز ولينكس)

Full runs of [Watcher](https://huggingface.co/spaces/ECUSOFTAI/Watcher), an AI agent for your own computer, on real issues that are still open in open source projects. Each folder holds one issue: the chat, every command, the patch and the tests, including what went wrong and what is not solved.

تجارب Watcher كاملة على مشاكل حقيقية لسه مفتوحة في مشاريع مفتوحة المصدر. كل فولدر فيه مشكلة واحدة: الشات، والأوامر، والحل، والاختبارات، واللي لسه ما اتحلش.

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
