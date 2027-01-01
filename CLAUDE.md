# Lamplight — a family almanac

A free family organizer: a kitchen board for a wall tablet (`index.html`) and a phone app for each person (`phone.html`), backed by a Google Apps Script web app on a dedicated family Google account. Site: **https://coonfamilycalander-gif.github.io/Lamplight/**. Built for our family first, then shared free with other families (each runs their own backend).

## Non-negotiables
- **Free only.** No subscriptions, paid APIs, or AI services. Notifications use ntfy; search is optional.
- **The family's data stays in the family's Google account.** The GitHub repo is public.
- **The repo's `Code.gs` is the blank template** (sample family: Dad, Mom, Sam). **Never commit a filled-in family section**: real calendar IDs, email addresses, the web app URL, keys or ntfy topics. Our real backend lives only in the Apps Script editor.
- **Verse of the day stays KJV** (`verse-of-the-day.json`), for every family.
- Chore stars and rewards are optional per family (`CHORE_STARS`). New family-specific features get a `CONFIG` switch.

## Layout
| Path | Where it runs | What it is |
|---|---|---|
| `index.html` | GitHub Pages | The kitchen board (~4,500 lines) |
| `phone.html` | GitHub Pages | The phone app (~3,100 lines) |
| `sw.js` | GitHub Pages | `CACHE = 'lamplight-vNN'`, network-first for own files, cache-first for fonts |
| `manifest.json`, `phone-manifest.json`, icons | GitHub Pages | Two installable apps |
| `tips.js` | GitHub Pages | Phone tips and the board's short list (`BOARD_TIPS`); add or fix a tip when a feature changes (`node tools/check-settings.js`) |
| `install.js` | GitHub Pages | Home screen install help for the board. Keep it free of anything about Lamplight so other apps can copy it |
| `recipes.json` | GitHub Pages | Starter recipes |
| `verse-of-the-day.json` (+ `.txt`) | GitHub Pages | 365 KJV verses |
| `Code.gs` | **Apps Script only** | Backend template (~2,800 lines) |
| `appsscript.json` | **Apps Script only** | Time zone, advanced services (Tasks v1, Drive v3), web app settings |
| `README.md` | — | The full setup guide for families. Keep it in step with the code |
| tablet setup PDFs | — | Cozyla + Chrome guide (current); Cozyla + Fully Kiosk guide (old) |

Note: the README's file table says the backend files sit in `apps-script/`, but they're at the repo root. Fix one or the other when next touching the README.

## Backend (Code.gs)
- **Chris edits in the browser editor, not clasp.** Claude can't deploy Apps Script. When backend code changes:
  1. Update `Code.gs` here (the template, family section blank).
  2. Give Chris the **complete** `Code.gs` to paste, and remind him to **keep his family section** (`CONFIG`'s top part) when pasting.
  3. List anything he must do by hand: run `authorize` (new scopes), run `updateTriggers` (new scheduled jobs), then **Deploy → Manage deployments → pencil → New version**. Saving alone doesn't take effect, and a new deployment changes the URL.
- `CONFIG` at the top: `PEOPLE` (name + `parent`/`child`), `CALENDARS`, `FORWARD_FROM`, then optional settings (countdowns, bills calendar, photo folder, data sheet, quiet hours, morning summary, task lists, chore stars, star goal…). Add new options to the optional part with a safe default, so an existing family's pasted section keeps working.
- **Auth is per-person keys**, not one shared token. Each link carries `api=` (the /exec URL) and `key=`; `whoIs_(key)` maps a key (stored in Script Properties `KEYS`) to a person with a role: `board`, `parent`, or `student`. `printLinks` prints everyone's links.
- **Setup page**: opening the web app address with no key serves `setupHtml_` until setup is finished (`SETUP_OPEN`), then only with `?setup=SETUP_KEY`. **Never return an `HtmlService` page to anyone else**: any such page can call every function in the script that doesn't end in `_`. Functions the page calls must start with `setupOk_(t)`. Run `node tools/check-setup.js` after changing any of it.
- A family's saved settings (`CONFIG_JSON`) win over the CONFIG section. Our own family's are saved this way too, so a new `Code.gs` can be pasted whole with nothing to keep.
- **`child` means `student`.** Families write `child` (or `kid`) in `PEOPLE`; a top-level line in Code.gs rewrites it to `student` when the script loads, and all permission checks use `student`. Keep that line, and always check for `student` in code.
- **Permissions**: `doGet` serves reads; `doPost` actions are gated by the **`PERMS`** table (action → allowed roles). Every new action needs a `PERMS` entry. Bills are parent/board only, and students never see the Bills calendar. Keep it that way.
- Responses are JSON via `json_()`: `{ ok: true, … }` or `{ ok: false, error }`. Errors are caught, never thrown to the page.
- Reads are cached with `cached_()` (e.g. lists for 120 s); call `clearDataCache_()` after writes that change them.
- Data lives in Google Calendar, Google Tasks, a Drive photo folder, the **Lamplight Data** sheet (bills, homework…) and Script Properties (reminders, task owners). Gmail labels `Lamplight/Added` and `Lamplight/Skipped` record forwarded-email handling.
- Scheduled jobs: morning summary (7 am, one note per person, only when there's something), homework reminders (respect `QUIET`), reminders, birthday/anniversary repeats. Each one is installed by `updateTriggers`.
- **Bills by paycheck**: `getPay_`, `payDatesIn_`, `payWeek_` plan bills payday to payday. Our two paychecks are biweekly on opposite weeks. Don't simplify the pay logic to one pay schedule.

## Front end
- `localStorage` keys start with `fb.` (board) and `fbp.` (phone), e.g. `fbp.api`, `fbp.key`. A board with no `api`/`key` shows the sample family on purpose.
- The board runs all day on a wall tablet, now in Chrome full screen (Settings > Full screen in Chrome; Fully Kiosk's web view went white after a few hours on our Cozyla, and squeezed text with hardware acceleration off): watch memory and timers, avoid anything that grows without bound, and keep it readable from across a kitchen.
- On phones an update takes two opens (first fetches, second uses it). That's expected.

## Releases
1. Raise `CACHE` in `sw.js` whenever any site file changes, and add new site files to `SHELL`.
2. If the backend changed, give Chris the full `Code.gs` and the hand steps above.
3. Update the README's setup steps and troubleshooting table if behavior or setup changed.
4. Check the board at tablet size and the phone page at phone size.

## Lamplight Budget
**Lamplight Budget** is its own app (repo `FBCKJV/Lamplight-Budget`, live at fbckjv.app/Lamplight-Budget/). It keeps one JSON file in the family's Google Drive.
- A new family gets it from `setup()` (unless `BUDGET: false`): `budgetLink_` uses the budget file in Drive, or makes one with `budgetNew_`, which brings the old bills and paychecks along (must match `fromLamplight` and `blank` in the budget app's `core.js`). The separate app can't see a file made here (Google's `drive.file` limit).
- When a parent of an older family taps **Use the full budget here**, `budgetLink_` stores the file's ID in Script Property `BUDGET_FILE`. `budgetOn_()` then sends every bill and paycheck read (`rows_('Bills')`, `getPay_`) and write to that file. The Bills sheet is never changed by it, so `budgetUnlink_` can go back.
- `budgetPay_` must match `payBill` / `unpayBill` in the budget app's `core.js`. **After changing either, or anything else in that section, run `node tools/check-lamplight.js <path to this repo>` in the budget repo.**
- `mirrorBudget_` keeps the Bills calendar in step (event IDs in the `BillEvents` sheet). `checkReminders` runs it when the file has changed.
- On the phone the app runs in a frame in the Bills tab and talks to `phone.html` with `postMessage`; only its own address is answered. If the app's address ever changes, change `BUDGET_URL` in `phone.html`.

## Chris's standing rules
1. **Never make me splice code.** In Claude Code, edit the files in place yourself. When I have to paste code somewhere by hand (the Apps Script editor, a chat answer), give me the complete updated file. No snippets, no "find X and replace with Y". Hand-splicing causes syntax errors.
2. **HTML lessons and decks are delivered as a single downloadable `.html` file**, not a hosted link.
3. **KJV only.** Scripture text is always the King James Version, verbatim. Never paraphrase it, modernize it, or substitute another translation, and never "correct" its spelling or archaic forms.
4. **No paid services or subscriptions** unless I ask for them. Prefer free tiers: GitHub Pages, Firebase free tier, Cloudflare R2, Google Apps Script.
5. **Ask before anything destructive or public**: force pushes, deleting files or branches, overwriting a Firebase database, or changing a live domain.
6. **Smallest change that fully solves it.** Don't refactor, rename, or restyle code I didn't ask about.
7. **Never commit secrets.** API keys, service-account JSON, and tokens go in local, untracked config.
8. **Ask before installing any skill or plugin.** When find-skills (or anything else) turns up a skill, show me its source, install count, and what its SKILL.md and any scripts do, then wait for my yes. Never install with `-y` on your own.
