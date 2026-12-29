# Lock In

**[Website](https://luxry-xy.github.io/Lock-In/) · [Download](https://github.com/luxry-xy/Lock-In/releases/latest) · [Guide](https://luxry-xy.github.io/Lock-In/guide.html)**

![Lock In dashboard](docs/img/dashboard.webp)

**Lock In turns your new tab into a calm study planner.** Every new tab opens to a big clock and a search bar. Scroll down and your day fades in: what to work on right now, today's tasks, your schedule and what's due.

I kept losing track of time after school and ending up studying at 2 AM, so I designed a schedule I'd actually follow, and built it with Claude one request at a time. It's free and open source.

## What it does

- **Type a task with a time** like `math hw 5-6` and it lands on your schedule. Tasks without a time fill your next free block.
- **Coming up:** your Google Calendar as a day, week, month or year. Drag things to another day or stretch them over several.
- **Study plans** for tests that fit the type of class, with every session on your schedule.
- **Locked:** a study room with ready-made notes for 60+ classes, a calculator that shows its steps, and flashcards from your own notes.
- **A schedule that adjusts:** drag any block to move it, and class time shifts around your study sessions.
- **Study files:** plans you save in a folder (say, from an AI chat) show up in Lock In by themselves.
- **Reminders** that show up in your schedule and pop up when they're due.
- **Quick add** from any site with ⌘B / Ctrl+B.
- **Lock in mode:** a focus timer that can block the sites you pick.
- **Easy start:** every task gets a tiny first step and a button that only asks for 5 minutes.
- **Bedtime and balance:** set a bedtime and Lock In keeps today's work done before it, and tells you what can wait.
- **Make it yours:** move or hide sections, add your own tabs, light or dark, any accent color, your own background, and a black hole (or neutron star) you can swap for your own scene.
- **On your phone (optional):** add Lock In to your iPhone's Home Screen and check things off from there.
- **Default or Advanced:** Default shows the basics, Advanced shows everything.
- **Inbox (optional):** your recent emails sorted into groups, read through your own Google script.

## Install

Download the zip for your browser from the [latest release](https://github.com/luxry-xy/Lock-In/releases/latest) and unzip it somewhere permanent, like Documents.

| Browser | File | How |
|---|---|---|
| Chrome, Arc, Vivaldi, Brave, Edge | `lock-in-chrome.zip` (or `-brave` / `-edge`) | Extensions page → turn on **Developer mode** → **Load unpacked** → pick the folder |
| Opera, Opera GX | `lock-in-opera.zip` | Same as Chrome, at `opera://extensions` |
| Firefox | `lock-in-firefox.zip` | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `manifest.json` |

Step-by-step pictures for every browser are on the [website](https://luxry-xy.github.io/Lock-In/#install). To update, replace the files in the same folder. Your data stays.

## Get started

Open a new tab and follow the short setup. Then:

1. **Add your classes and blocks** in ⚙︎ Settings → Planner (the setup tour does this for you).
2. **Optional:** connect Google sync in ⚙︎ Settings → Sync, so what's due stays matched up with Google Tasks and your planner backs itself up.
3. **Want more?** Switch to **Advanced** at the top of Settings to see everything.

The [guide](https://luxry-xy.github.io/Lock-In/guide.html) walks through each step.

## Build it yourself

You need Python 3, and nothing else to install.

```bash
python3 build.py            # every browser, into dist/
python3 build.py firefox    # or one: chrome, brave, edge, opera, firefox
```

Shared code is in `src/`, each browser's manifest is in `manifests/`, and the website is in `docs/`.

## License

MIT. See `LICENSE`. The Inter font is bundled under the SIL Open Font License (`src/fonts/LICENSE-Inter.txt`), PDF.js (for reading PDFs in Locked) under the Apache License 2.0 (`src/lib/LICENSE-pdfjs.txt`), and Nerdamer (the calculator in Locked) under the MIT License (`src/lib/LICENSE-nerdamer.txt`).
