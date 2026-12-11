# Lock In

**[Website](https://luxry-xy.github.io/Lock-In/) · [Download](https://github.com/luxry-xy/Lock-In/releases/latest) · [Guide](https://luxry-xy.github.io/Lock-In/guide.html)**

![Lock In dashboard](docs/img/dashboard.webp)

**Lock In turns your new tab into a calm study planner.** Every new tab opens to a big clock and a search bar. Scroll down and your day fades in: what to work on right now, today's tasks, your schedule and what's due.

I kept losing track of time after school and ending up studying at 2 AM, so I designed a schedule I'd actually follow, and built it with Claude one request at a time. It's free and open source.

## What it does

- **Type a task with a time** like `math hw 5-6` and it lands on your schedule. Tasks without a time fill your next free block.
- **Coming up:** a month calendar from your Google Calendar. Drag things to another day or stretch them over several.
- **Reminders** that show up in your schedule and pop up when they're due.
- **Quick add** from any site with ⌘B / Ctrl+B.
- **Lock in mode:** a focus timer that can block distracting sites.
- **Make it yours:** light or dark, any accent color, your own background, and a black hole (or neutron star) you can swap for your own scene.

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
2. **Connect your To-do calendar** in ⚙︎ Settings → Sync, so Coming up shows what's due.
3. **Optional:** connect Google sync to add things to Google Calendar and keep a backup in your Google account.

The [guide](https://luxry-xy.github.io/Lock-In/guide.html) walks through each step.

## Build it yourself

You need Python 3, and nothing else to install.

```bash
python3 build.py            # every browser, into dist/
python3 build.py firefox    # or one: chrome, brave, edge, opera, firefox
```

Shared code is in `src/`, each browser's manifest is in `manifests/`, and the website is in `docs/`.

## License

MIT. See `LICENSE`. The Inter font is bundled under the SIL Open Font License (`src/fonts/LICENSE-Inter.txt`).
