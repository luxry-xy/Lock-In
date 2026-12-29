# Lock In: notes for Claude Code

Lock In is a new-tab study planner browser extension (Manifest V3) for Chrome, Brave, Edge, Opera and Firefox.
This repo is the **public** version. The owner (Laksh) also has a private personal copy on his Mac; see "Personal-only" below.

## Layout

- `src/`: the extension itself (`newtab.html`, `app.js`, `style.css`, `schedule.js`, `background.js`, `boot.js`, `orbit.js` (the black hole), `ical.js`, quick add in `quickbar.js` (plus `capture.*` for pages it can't draw on), the settings panel in `settings.html`, Google sync script in `google-tasks-script.gs` / `gtasks-script.js`).
- `src/start.js` (first steps, Just 5 min), `plus.js` (mistake log, time guesses, recap, breaks), `apply.js` (how to use each study technique), `phone.js` (phone sync): split out of `app.js`. `src/locked*.js` is the Locked study tab.
- Settings has a **Default / Advanced** switch. A new settings card only shows in Advanced unless it has `basic:true` in `settings-ui.js`.
- `manifests/`: one manifest per browser family. `chrome.json` is used for Chrome, Brave and Edge; then `opera.json` and `firefox.json`.
- `build.py`: copies `src/` plus the right manifest into `dist/<browser>/` and zips each one as `dist/lock-in-<browser>.zip`.
- `docs/`: the GitHub Pages website (luxry-xy.github.io/Lock-In). Its download buttons point at `releases/latest/download/lock-in-<browser>.zip`, so they update by themselves when a new release is published.
- `src/art/`: optional art images, which are **not** committed (gitignored). The page hides any that are missing.

## First frame (keep the new tab fast)

- `newtab.html` has a small inline `<style id="firstFrameCss">` with just the rules the first frame needs (background, art, clock, search bar). It's made from `src/style.css` by `python3 tools/critical_css.py src/style.css`. Re-run it and paste the output in if you change how the clock, search bar or art look.
- `boot.js` (which also holds the clock digits) loads first, sets colors and light mode, draws the clock and focuses search. Right after the first frame it loads `style.css`, puts `settings.html` into the page, then loads `schedule.js`, `ical.js` and `app.js`.

## Building and testing

1. `python3 build.py`
2. Load `dist/chrome` as an unpacked extension (chrome://extensions → Developer mode → Load unpacked) and open a new tab.
3. Check for console errors, and click through the main flows: the setup tour on a fresh profile, adding a task, Suggestions, Lock in mode, and Settings.

## Making a release (only when Laksh asks)

1. Bump `"version"` in **all three** files in `manifests/`.
2. `python3 build.py`
3. Write short, plain-language release notes (NEW / CHANGED / UPDATING / DOWNLOADS, same style as earlier releases).
4. Show Laksh the version number and notes, and get a clear yes **before** publishing.
5. `gh release create vX.Y.Z dist/lock-in-*.zip --title "Lock In vX.Y.Z" --notes-file <notes> --latest`
6. Commit and push the version bump.

Never publish a release, force-push, or change repo settings without asking first.

## Personal-only: never add these to this repo

Laksh's personal copy has things that must stay out of the public version unless he explicitly says otherwise:

- The **TikTok block** (`rules.json`, `fun.html`, declarativeNetRequest / tiktok permissions). (The public `blocked.html` is only for the block list people make themselves, and needs no extra permission.)
- His **own classes, schedule and examples**: no AP Pre-Calc, APUSH, Chemistry, DECA, TSA, FBHS, or anything else personal in defaults, placeholders, docs or release notes. Keep examples generic ("Math hw 5-6", "history essay").
- The **art images** (not ours to publish).
- The "live sky" widget (`sky.js`), if it ever shows up.

If his personal folder is available, read `~/Downloads/Claude's dt/Lock-In Project/Personal/lockin-newtab/PERSONAL_ONLY.md` before porting anything from it. That file is the up-to-date list.

(The black hole **is** public now. It's in `src/orbit.js`, with an Off switch in Settings → Look.)

## Style

- Write UI text, README and release notes in plain, friendly language, the way a student would explain it.
- Keep the new tab fast: nothing heavy should run before the search bar is focused (see `boot.js`). Put network work in the idle `late()` block in `app.js`.
