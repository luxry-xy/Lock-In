# Lock In

**[Website](https://luxry-xy.github.io/Lock-In/) · [Download](https://github.com/luxry-xy/Lock-In/releases/latest)**

![Lock In dashboard](docs/img/dashboard.webp)

**Lock In turns your browser's new tab into a calm study planner.** Every new tab opens to a big clock and a search bar. Scroll down and your whole day fades in: what to work on right now, today's tasks, your schedule, and a month calendar of what's due.

## About this project

This is my first real project built with Claude. I kept losing track of time after school and ending up studying at 2 AM, so I set out to make a schedule I'd actually follow. That turned into a whole browser extension: every time I open a new tab, it shows me what I should be doing, what's coming up, and how much time is left.

I designed it and decided how everything should look and work, and Claude helped write the code, one request at a time. That started with the schedule and grew into the thin-line clock, the "type `math hw 5-6` and it's on your schedule" tasks, the month calendar, Lock in mode and the builds for different browsers. It's free and open source, so if it helps you lock in too, use it, change it, and make it yours.

Builds are ready for **Chrome, Brave, Edge, Opera / Opera GX and Firefox**. Arc, Vivaldi and other Chromium browsers can use the Chrome build.

## Features

- **Clock and search first.** New tabs open to just a big thin-line clock and a search bar with the cursor already in it. The cursor is placed before the rest of Lock In even loads, so you can start typing the instant the tab opens.
- **Search suggestions.** As you type, up to 5 suggestions show: your past searches first (from Lock In and from your browser's own history), then Google's suggestions. Click into an empty bar to see your recent searches. Use ↑/↓ and Enter to pick one. Google suggestions can be turned off in Settings.
- **Scroll to reveal.** The rest of the page fades in as you scroll down, and stays once it's fully shown.
- **Right now card.** Shows the current block of your day, a countdown, and a study tip for that subject.
- **Today's tasks.** Type a task with an optional time, like `math hw 5-6`, and it goes onto your schedule at 5–6 PM.
  - Tasks without a time drop into the next block that fits.
  - Unfinished tasks carry over to the next day.
  - Hover a task for a 🕒 clock to give it a time, or a ↻ button to get **review reminders** 1, 3 and 7 days later.
- **Quick add from anywhere.** Press **⌘B** (Mac) or **Ctrl+B** (Windows) on any website, type a task like `chem lab 7-8`, and press Enter. It lands on your tasks without leaving the page. Change the shortcut on your browser's extension shortcuts page.
- **Show me around.** After setup, a guided tour moves a spotlight from feature to feature, with an arrow and a short note for each one. Replay it from Settings anytime.
- **Setup tour.** The first time you open Lock In, a short tour asks for your classes, the kinds of blocks you use (like Homework, Practice or Break), whether you want the Got home at slider, and a look. Run it again any time from Settings.
- **Schedule.** Starts empty: click **Start adding!** to build your day. The dropdown only lists your own classes and block types, plus Other.
  - Save changes for today only, for every Monday, or for all days.
  - Optional **Got home at** slider (any time of day) shifts your schedule when you get home early or late. Turn it on in Settings.
- **Big-class deep blocks.** Mark classes as Big, Medium, Minor or Club. Big classes get the deep study blocks, and the one with the nearest test goes first.
- **Coming up calendar.** A month view fed by a Google Calendar of your choice.
  - Scroll over it to change months.
  - Click a day to see what's due.
  - Tests and quizzes show in red.
- **Suggestions tab.** Next to Today's tasks, everything due in the next 10 days, ready to add in one click or at a time you pick.
  - **Test prep plan:** 5 days before a test you get one step per day: map the topics, active recall, practice questions, fix your mistakes, practice test, light review.
  - **Fits at …:** test prep, project steps and reviews show an open slot in today's schedule. One click puts it there.
  - **Break down a project:** give it a name, a due date and a type (competition, build, essay, presentation), and Lock In splits it into 5 steps with mini-deadlines.
- **This week.** A strip of the next 7 days showing how loaded each one is, so busy days stand out early.
- **Add something due.** Type a name, a date and an optional time, and it goes straight onto the month calendar. A small pop-up confirms when it's due, with Undo. With Google sync set up, it's also added to your Google Calendar, and if a network blocks Google, Lock In keeps retrying until it gets through.
- **Lock in mode.** A focus timer from 5 minutes to 5 hours, showing one task at a time, with a ▶/⏸ button (or the space bar).
  - **↙ Work in other tabs** hides the timer while the session keeps running, so you can do online assignments. The toolbar icon shows the minutes left, and you get a notification when time's up.
  - Hover the ⚙︎ in the corner for text brightness and full screen.
  - Optional: turn on **BlockSite** in Settings and Lock In switches your BlockSite extension on only while a session runs (Chrome, Brave, Edge, Opera).
- **Black hole, or your own scene.** An animated pixel-art black hole fills the space under Notes: a spinning disk, particles spiralling in, and a drifting starfield bent by its gravity. In Settings → Colors you can keep its original colors, match it to your accent, turn it off, or pick **My own scene**: describe what you want, copy the ready-made prompt into Claude (the free plan works), and choose the animated SVG it makes. GIF, WebP, PNG, JPG and MP4/WebM work too. To make it fit, you can have Claude use your theme colors, tint the scene to your accent, or flip it around and pull your accent color from the scene.
- **Focus stats.** Minutes focused today and this week, a daily streak, and time per class, including a heads-up when a big class is getting skipped.
- **Notes.** A notes card under the schedule. Each note is its own entry, with Enter to add, click to edit, and ✕ to delete (with Undo).
- **Skills to work on.** Its own card, one entry per skill, with a daily "Practiced today" check and streaks. Click a skill to rename it.
- **End-of-day check-in.** Tap "Sleeping now" to check off what you finished, move the rest to tomorrow, and see what's coming tomorrow. It logs your bedtime too, with your average, earliest and latest.
- **Your style.** Pick colors for the accent, text, secondary text, clock, background and cards. For the background, choose **Blank**, **Art** (faint white art around the clock; add your own, see `src/art/README.md`) or **My picture**, your own wallpaper behind the clock and search, with a Darken slider and a Black & white option. Your picture stays in your browser. Settings also has copy-paste prompts for Claude and other AIs to make a wallpaper like the Art one.

**Privacy.** Your tasks, notes, schedule and settings stay in your browser's local storage. There are no accounts and no tracking. Lock In only talks to Google for what you turn on:
- It reads the calendar and Google Tasks links you add.
- With Google sync set up, it adds the things you mark as due to your Google Calendar.
- While you type in the search bar, it asks Google for suggestions, the same way google.com does. You can turn this off in Settings.

To find your past searches, Lock In reads your browser history on your own computer. It never leaves your computer.

**Permissions.** Notifications are for "Session done". Scripting and active tab let ⌘B / Ctrl+B open the quick-add box on the page you're on, only when you press it. "Manage extensions" is only asked for if you turn on the BlockSite option.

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

**Updating:** copy the new files into the same folder (delete the old files first so nothing stale is left behind). The next new tab you open reloads the extension by itself. Your data is kept as long as you use the same folder and don't remove the extension. In Firefox, reload it from `about:debugging`.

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

The first time you open Lock In, short gray tips explain each section. After that they stay out of the way.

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

### 3. Google sync: Google Tasks and adding to Google Calendar (optional)
Lock In uses a tiny Apps Script that runs in your own Google account. It reads your Google Tasks and adds the things you mark as due to your To-do calendar:
1. Click **Copy script** in Settings. The same script is in `src/google-tasks-script.gs`.
2. Go to [script.google.com](https://script.google.com), click **New project**, and paste the script over what's there.
3. Next to **Services**, click **+**, choose **Google Tasks API**, and click **Add**.
4. Click **Deploy**, then **New deployment**, then **Web app**. Set Execute as **Me** and Who has access **Anyone**, then click **Deploy**.
5. Click **Authorize access**. Google will say the app isn't verified, because it's your own script, so click **Advanced**, then **Go to …**, then **Allow**.
6. Paste the Web app URL (it ends in `/exec`) into Settings.

Anyone with that URL can read and edit your tasks and add events to your calendar, so keep it private.

**Updating from v1.1 or earlier?** Paste the new script over the old one, save, then click **Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy**, and **Allow** the new Google Calendar permission. Your link stays the same.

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

- **Default schedule:** new installs start with an empty schedule. Build yours with **✎ Edit** on the page, or give everyone a starting schedule by returning blocks from `defaultBlocks()` in `src/schedule.js`.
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
