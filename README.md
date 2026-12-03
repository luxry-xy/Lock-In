# Lock In

**[Website](https://luxry-xy.github.io/Lock-In/) · [Download](https://github.com/luxry-xy/Lock-In/releases/latest)**

![Lock In dashboard](docs/img/dashboard.webp)

**Lock In turns your browser's new tab into a calm study planner.** Every new tab opens to a big clock and a search bar. Scroll down and your whole day fades in: what to work on right now, today's tasks, your schedule, and a month calendar of what's due.

## About this project

This is my first real project built with Claude. I kept losing track of time after school and ending up studying at 2 AM, so I set out to make a schedule I'd actually follow. That turned into a whole browser extension: every time I open a new tab, it shows me what I should be doing, what's coming up, and how much time is left.

I designed it and decided how everything should look and work, and Claude helped write the code, one request at a time. That started with the schedule and grew into the thin-line clock, the "type `math hw 5-6` and it's on your schedule" tasks, the month calendar, Lock in mode and the builds for different browsers. It's free and open source, so if it helps you lock in too, use it, change it, and make it yours.

Builds are ready for **Chrome, Brave, Edge, Opera / Opera GX and Firefox**. Arc, Vivaldi and other Chromium browsers can use the Chrome build.

## Features

- **Clock and search first.** New tabs open to just a big thin-line clock and a search bar with the cursor already in it. Start typing or paste right away.
- **Search history.** As you type, up to 5 of your past searches that match show up. Use ↑/↓ and Enter to pick one, ✕ to remove one, or clear them all in Settings. History stays in your browser.
- **Scroll to reveal.** The rest of the page fades in as you scroll down, and stays once it's fully shown.
- **Right now card.** Shows the current block of your day, a countdown, and a study tip for that subject.
- **Today's tasks.** Type a task with an optional time, like `math hw 5-6`, and it goes onto your schedule at 5–6 PM.
  - Tasks without a time drop into the next block that fits.
  - Unfinished tasks carry over to the next day.
- **Schedule.** A daily plan you can edit.
  - Save changes for today only, for every Monday, or for all days.
  - A **Home at** slider (4:00–6:30) shifts your afternoon when you get home late.
- **Big-class deep blocks.** Mark classes as Big, Medium, Minor or Club. Big classes get the deep study blocks, and the one with the nearest test goes first.
- **Coming up calendar.** A month view fed by a Google Calendar of your choice.
  - Scroll over it to change months.
  - Click a day to see what's due.
  - Tests and quizzes show in red.
- **Suggestions.** Upcoming tests turn into "Study for …" suggestions you can add in one click. They show up 10 days before a test and 7 days before other assignments.
- **Lock in mode.** A full-screen focus timer (25 or 50 minutes) with a dimmer, showing one task at a time.
- **Skills to work on.** Track skills you're improving, with daily "practiced" checks and streaks.
- **Sleep log.** Tap "Sleeping now" to log bedtimes and see your average, earliest and latest.
- **Your style.** Pick any accent color. Choose a **Blank** background or **Art**, which shows faint white art around the clock (add your own; see `src/art/README.md`).

All of your data (tasks, schedule, settings) stays in your browser's local storage. Nothing is sent anywhere except the calendar and Google Tasks links **you** add, which are only read from Google.

## Install

Download the zip for your browser from the [website](https://luxry-xy.github.io/Lock-In/) or the [Releases](https://github.com/luxry-xy/Lock-In/releases) page, or build it yourself (see **Building** below). Unzip it somewhere permanent, like Documents, because the browser loads the extension from that folder.

| Browser | Use | Extensions page |
|---|---|---|
| Chrome, Arc, Vivaldi | `lock-in-chrome.zip` | `chrome://extensions` |
| Brave | `lock-in-brave.zip` | `brave://extensions` |
| Edge | `lock-in-edge.zip` | `edge://extensions` |
| Opera, Opera GX | `lock-in-opera.zip` | `opera://extensions` |
| Firefox | `lock-in-firefox.zip` | `about:debugging` |

**Chrome, Brave, Edge and Opera**
1. Open the extensions page from the table and turn on **Developer mode**.
2. Click **Load unpacked** and choose the unzipped folder.
3. Open a new tab. If the browser asks whether to keep the new-tab change, choose **Keep it**.

**Firefox**
1. Go to `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on…**.
2. Choose the `manifest.json` file inside the unzipped folder.
3. When you first save a calendar or Google Tasks link in ⚙︎ Settings, Firefox asks permission for Lock In to read those Google links. Click **Allow**.

Firefox removes temporary add-ons when it restarts. To keep it installed, either submit the zip to [addons.mozilla.org](https://addons.mozilla.org/developers/) as an **unlisted** add-on (free, and you get a signed `.xpi` to install), or use Firefox Developer Edition with `xpinstall.signatures.required` set to `false` in `about:config`. Change the add-on id in `manifests/firefox.json` before submitting.

**How the builds differ**

| | New tab | Cursor on a new tab |
|---|---|---|
| Chrome, Brave, Edge, Firefox | The browser loads Lock In as its new tab page | In the address bar, ready to type |
| Opera, Opera GX | Opera doesn't support custom new-tab pages, so Lock In replaces Opera's start page as it opens (you may see a quick flash) | In Lock In's search bar, ready to type |

**Updating:** copy the new files into the same folder. The next new tab you open reloads the extension by itself. Your data is kept as long as you use the same folder and don't remove the extension. In Firefox, reload it from `about:debugging`.

## Building

Everything shared lives in `src/`, and each browser gets a small manifest in `manifests/`. You need Python 3, and nothing else to install.

```bash
python3 build.py            # builds every browser into dist/
python3 build.py firefox    # or just one: chrome, brave, edge, opera, firefox
```

Each build ends up in `dist/<browser>/`, ready to load unpacked, along with `dist/lock-in-<browser>.zip` for releases. To change the version, edit `"version"` in all three files in `manifests/`.

```
src/          shared code: page, styles, clock, calendar, background script, fonts, art/
manifests/    chrome.json (Chrome, Brave, Edge), opera.json, firefox.json
build.py      copies src/ + the right manifest into dist/<browser>/ and zips it
```

## Set up

Open **⚙︎ Settings**. It's at the top of the page once you scroll down.

### 1. Your classes
Add, rename or remove classes and set each one's type:
- **Big:** gets the deep study blocks.
- **Medium:** done in the Flex block.
- **Minor:** homework only.
- **Club:** activities.

**Keywords** are words that mean that class in task names. For example, `bio, biology` makes "bio quiz Friday" count as Biology.

### 2. To-do calendar (powers Coming up and suggestions)
1. In Google Calendar on a computer, click **+** next to **Other calendars**, then **Create new calendar**, and name it `To-do`.
2. Under **Settings for my calendars**, click **To-do**, then **Integrate calendar**, and copy the **Secret address in iCal format**.
3. Paste it into **To-do calendar** in Settings and click **Save & sync**.
4. Add each assignment or test to that calendar as an event on its due date.

Keep the secret address private, because anyone who has it can read that calendar.

### 3. Google Tasks (optional)
Google Tasks has no shareable feed, so Lock In uses a tiny Apps Script that runs in your own Google account:
1. Click **Copy script** in Settings. The same script is in `src/google-tasks-script.gs`.
2. Go to [script.google.com](https://script.google.com), click **New project**, and paste the script over what's there.
3. Next to **Services**, click **+**, choose **Google Tasks API**, and click **Add**.
4. Click **Deploy**, then **New deployment**, then **Web app**. Set Execute as **Me** and Who has access **Anyone**, then click **Deploy**.
5. Click **Authorize access**. Google will say the app isn't verified, because it's your own script, so click **Advanced**, then **Go to …**, then **Allow**.
6. Paste the Web app URL (it ends in `/exec`) into Settings.

Anyone with that URL can read and edit your tasks, so keep it private.

### 4. Other calendars (optional)
Paste more iCal links to show today's events in your task list.

## Typing tasks

| You type                      | You get                                        |
|-------------------------------|------------------------------------------------|
| `math hw 5-6`                 | "math hw", 5:00–6:00 PM, class Math            |
| `essay outline 6:30-7:15`     | 6:30–7:15 PM                                   |
| `lab report at 8`             | 8:00–9:00 PM                                   |
| `review notes 7am-8am`        | 7:00–8:00 AM (use `am` for mornings)           |
| `study 11-1`                  | 11 PM–1 AM (your day runs until 4 AM)          |
| `read ch 5-6` / `#1-20`       | No time. Page and chapter ranges are left alone |

## Customizing

- **Default schedule:** edit `defaultBlocks()` in `src/schedule.js`, or just use **✎ Edit** on the page.
- **Default classes and tips:** `DEFAULT_CLASSES`, `TIPS` and `SUBJECT_TIPS` in `src/schedule.js`.
- **Colors and layout:** `src/style.css`.
- **Background art:** see `src/art/README.md`.

## Notes

- Headings use [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans), loaded from Google Fonts in the background. Body text uses [Inter](https://rsms.me/inter/), which is bundled under the SIL Open Font License (`src/fonts/LICENSE-Inter.txt`).

## Website (GitHub Pages)

The project site lives in `docs/`. To publish it:
1. In `docs/index.html`, `const REPO` is set to `luxry-xy/Lock-In`. Change it if you fork or rename the repo.
2. On GitHub, go to **Settings → Pages**, set **Source** to **Deploy from a branch**, pick **main** and **/docs**, and click **Save**.
3. Create a **Release** (for example `v1.0.0`) and attach the five zips from `dist/`. The site's download buttons always point to the newest release.

The site will be at `https://luxry-xy.github.io/Lock-In/`.

## License

MIT. See `LICENSE`.
