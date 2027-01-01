# Lamplight — a family almanac

A free, self-hosted family organizer: a kitchen board for a wall tablet, and a phone app for each
person in the family. It runs on a free Google account (Calendar, Tasks, Sheets, Drive, Gmail) and a
free GitHub Pages site. No subscriptions, no paid services, no AI services, and the family's information
stays in the family's own Google account.

**On the board:** the week and the month, live weather, a sky that follows the real sun and moon,
countdowns, a verse of the day, shared lists with one-tap staples, bills planned by paycheck, homework,
a recipe box with step timers and videos, kitchen timers, and a photo screensaver.

**On each phone:** a Day / Week / Month calendar, lists, adding events, countdowns and timers, recipes
(from a web page, a photo or pasted text), photos for the screensaver, homework (typed or from a
screenshot), and bills for the parents.

**In the background:** forward an email (an appointment, a school flyer, a bill, even with a PDF or photo
attached) and it lands on the right calendar or in Bills. Birthdays and anniversaries repeat every year on
their own. Each person gets one 7 am note on days that have something in them.

---

## Contents

1. [What you need](#1-what-you-need)
2. [What's in this repository](#2-whats-in-this-repository)
3. [Set up the family Google account](#3-set-up-the-family-google-account)
4. [Put the site on GitHub Pages](#4-put-the-site-on-github-pages)
5. [Set up the Apps Script backend](#5-set-up-the-apps-script-backend)
6. [Calendars](#6-calendars)
7. [Try the board on a computer](#7-try-the-board-on-a-computer)
8. [Phones](#8-phones)
9. [Notifications (ntfy)](#9-notifications-ntfy)
10. [Bills and paychecks](#10-bills-and-paychecks)
11. [Forwarding emails](#11-forwarding-emails)
12. [Search on the board (optional)](#12-search-on-the-board-optional)
13. [The wall tablet](#13-the-wall-tablet)
14. [Using it day to day](#14-using-it-day-to-day)
15. [Updating Lamplight](#15-updating-lamplight)
16. [Troubleshooting](#16-troubleshooting)
17. [Privacy and security](#17-privacy-and-security)
18. [Making it your own](#18-making-it-your-own)
19. [Credits](#19-credits)

---

## 1. What you need

- **A Google account just for the family**, such as `smithfamilyhub@gmail.com`. Lamplight's data, the
  backend script and the forwarding inbox all live here. A separate account keeps it out of anyone's
  personal mail and works even if family members use other email providers.
- **A free GitHub account** to host the site.
- **A computer** for setup (Chrome works best).
- **Each person's phone** (Android or iPhone).
- **Optional: a wall tablet.** It was designed on a 14" matte Android tablet running Chrome full screen,
  but any tablet or old laptop with a browser works (section 13).

Setup takes about an hour.

## 2. What's in this repository

| File | Where it goes | What it is |
| --- | --- | --- |
| `index.html` | GitHub Pages | The kitchen board |
| `phone.html` | GitHub Pages | The phone app |
| `sw.js` | GitHub Pages | Lets the board and phones open quickly and work through short outages |
| `manifest.json`, `phone-manifest.json` | GitHub Pages | Lets the board and phone app install like apps |
| `icon-*.png`, `apple-touch-icon.png` | GitHub Pages | App icons |
| `tips.js` | GitHub Pages | The tips on the phone app and the board; one line per tip |
| `install.js` | GitHub Pages | Works out whether this browser can install the board; reusable in other apps |
| `recipes.json` | GitHub Pages | Starter recipes for the recipe box |
| `verse-of-the-day.json` | GitHub Pages | The 365 verses of the day (KJV) |
| `fonts/` | GitHub Pages | The board's two fonts (Literata, Atkinson Hyperlegible), kept with the site so they always load |
| `apps-script/Code.gs` | **Apps Script only** | The backend, with a blank family section to fill in |
| `apps-script/appsscript.json` | **Apps Script only** | The backend's settings (time zone, Google services) |

> **Never upload your filled-in `Code.gs` to GitHub.** Once you fill in the family section it holds your
> calendar IDs and email addresses, and a GitHub Pages repository is public. The copy in `apps-script/`
> stays the blank template; your filled-in copy lives only in Apps Script.

## 3. Set up the family Google account

1. Create the account at accounts.google.com, and sign in to it in its own **Chrome profile** (Chrome menu
   > profile icon > **Add**). Do all of the setup below in that profile.
2. Open **Google Calendar** once, and **Google Tasks** once (tasks.google.com), so both are switched on.
3. In Google Tasks, create the lists you want, such as **Shopping** and **To-do**. (Setup adds a **Staples**
   list with sample items.)

## 4. Put the site on GitHub Pages

1. Sign in to GitHub and create a new **public** repository, for example `Lamplight`.
2. **Add file > Upload files**, and upload everything in this repository **except the `apps-script` folder**.
   Commit.
3. **Settings > Pages > Build and deployment:** Source **Deploy from a branch**, Branch **main**, folder
   **/ (root)**. Save.
4. After a minute or two, your site is at `https://YOUR-GITHUB-NAME.github.io/Lamplight/`. Opening it now
   shows the board with a sample family; it goes live once the backend is connected.

## 5. Set up the Apps Script backend

### The easy way: the setup page (no code to edit)
On a computer, in the family account's Chrome profile. You can use the shared Lamplight site, so skip section 4.

1. Go to **script.google.com > New project**. In **Project Settings** (gear), pick your **Time zone** and check
   **Show "appsscript.json" manifest file in editor**.
2. Replace everything in `Code.gs` with this repository's `Code.gs`, and everything in `appsscript.json` with this
   repository's `appsscript.json` (if you're not in US Eastern, set the time zone again afterward). Save both.
3. **Deploy > New deployment >** gear > **Web app**, **Execute as: Me**, **Who has access: Anyone > Deploy**. Google
   asks for permission: choose the family account, then **Advanced > Go to … (unsafe) > Allow**.
4. Open the **Web app URL** it shows. That's the setup page. It asks who's in the family, lets each person use a Google
   calendar they already have, builds everything, shows each link with a code to scan, and turns on the budget.

When setup is finished, that plain address stops working as a setup page. To add people or see the links again, use the
setup link in the "Your Lamplight links" email, or run **setupLink** in the script. Keep it private.

### The by-hand way

All in the family account's Chrome profile.

1. Go to **script.google.com > New project**, and name it **Lamplight**.
2. **Show the settings file:** Project Settings (gear) > check **Show "appsscript.json" manifest file in
   editor**.
3. Back in the editor, open `appsscript.json`, replace everything with the contents of
   `apps-script/appsscript.json`, and **change `timeZone`** to yours if you're not in US Eastern
   (for example `America/Chicago`, `America/Denver`, `America/Los_Angeles`). Save.
   This file also turns on the Google Tasks and Google Drive services, so you don't add them by hand.
4. Open `Code.gs`, replace everything with the contents of `apps-script/Code.gs`, and fill in **only the
   section marked EDIT THIS SECTION FOR YOUR FAMILY**:
   - `SITE_URL`: your GitHub Pages address from step 4, ending with `/`.
   - `PEOPLE`: one line per family member who gets the phone app: the name they go by, and `parent` or
     `child`. Parents see everything, including bills; a child has no bills and keeps the homework list
     (homework is for one child per family for now).
   - `CALENDARS`: leave the person calendars' `id` empty and setup creates them, named like the people.
     `primary` is the account's main calendar, used as **Family**. Keep **Bills**. Keep **Holidays** or
     swap in your country's holiday calendar.
   - `FORWARD_FROM`: the everyday email addresses allowed to forward emails to Lamplight.
   - Save.
5. **Run setup:** choose `setup` in the function menu at the top and click **Run**. Google asks for
   permission: **Review permissions > choose the family account > Advanced > Go to Lamplight (unsafe) >
   Allow**. ("Unsafe" only means Google hasn't reviewed a script you wrote yourself.) Setup creates:
   - the **Lamplight Data** sheet (bills, homework, classes, recipes),
   - the **Lamplight Photos** folder (shared view-only by link, for the screensaver),
   - the person calendars, **Bills** and **Countdowns** calendars,
   - the **Staples** task list with sample items,
   - a private key for the board and each person, notification topics, and the scheduled jobs.
6. **Deploy:** **Deploy > New deployment >** gear > **Web app**. Description "Lamplight", **Execute as: Me**,
   **Who has access: Anyone**. Click **Deploy**, then copy the **Web app URL** (it ends in `/exec`).
7. Paste that address into `WEB_APP_URL` in `Code.gs` and save.
8. Run **printLinks**. The log shows:
   - the **board link** (for the tablet and computers),
   - **each person's phone link**,
   - **notification topics** for each person and for bill alerts.

   Keep this log somewhere private. Anyone with a link can use it as that person.

**Whenever you change `Code.gs` later:** save, then **Deploy > Manage deployments > pencil (edit) >
Version: New version > Deploy**. The address stays the same, so the links keep working. If the board or a
phone ever shows "You do not have permission to call…", run **authorize** once, approve, and deploy a new
version.

## 6. Calendars

The board shows the calendars listed in `CONFIG.CALENDARS`, in that order, in their colors.

**Where events come from**
- **The phone app:** + > Event, pick whose calendar. Type it naturally: "Dentist Tuesday at 3".
- **Google Calendar** in the family account, on any device.
- **Gemini on Android:** "Add this to my calendar" while looking at an email or text. Gemini adds to the
  account's main calendar (Family). To put it on a person's calendar, include the name at the start of
  the title: "Dad: doctor appointment". Within 10 minutes it moves to Dad's calendar with the name taken
  off. Also works: "Sam - dentist", "physical for Sam", "checkup (Dad)". Birthdays and anniversaries are
  never moved.
- **Forwarded emails** (section 11).

**Using someone's existing Google calendar instead.** If a parent already keeps a calendar in their own
Google account, they can share it with the family account (Google Calendar > that calendar's **Settings and
sharing > Share with specific people >** the family address, **Make changes to events**). Accept the email
in the family account, run **listMyCalendars** in Apps Script, and paste that calendar's ID into its
`CALENDARS` line in place of the empty `id`. Deploy a new version. Then Gemini on that person's phone can
add straight to their own calendar.

**Countdowns:** the board shows the three nearest big days as "12 days to go": birthdays and anniversaries
on any of the calendars, Christmas, Thanksgiving, Easter, New Year's Day and the Fourth of July, all
automatically, plus anything you put on the **Countdowns** calendar (a vacation, the last day of school). Add
those in the phone app (+ > Countdown) or in Google Calendar. Turn the automatic ones off with
`AUTO_COUNTDOWNS: false`.

**Birthdays and anniversaries:** any event with "birthday", "bday" or "anniversary" in the title becomes a
yearly repeating event by the next morning (it's checked at 5 am), and gets 🎂 or 💍 on the board, plus a celebration card on the day.

## 7. Try the board on a computer

1. Open the **board link** from printLinks in Chrome.
2. **Settings** (bottom right): choose your town for the weather, and look through the display options
   (°F/°C, 12/24-hour, 5 or 7 days, screensaver, colors following the sky, verse, countdowns, hiding bill
   amounts). With amounts hidden, nothing on the board shows them; set a Settings PIN so only parents can turn
   them back on.
3. Add something on each calendar in Google Calendar and watch it appear within a minute or two.

If Chrome offers to **save a password** on the Settings key box, choose **Never**.

## 8. Phones

Send each person **only their own link** (text or email it).

**Android (Chrome):** open the link, then **⋮ > Add to Home screen > Install**.

**iPhone (Safari or Chrome):** open the link, tap **Share > Add to Home Screen**. If Safari doesn't offer
it, the link probably opened inside another app (Messages, Gmail); open the Safari app and paste the link
into the address bar. If "Add to Home Screen" isn't in the share list, scroll down to **Edit Actions** and
turn it on.

Open the new icon. It greets the person by name. If it ever shows **Connect this phone**, paste that
person's link into the box once.

**Android only:** on any recipe page, **Share > Lamplight** sends the page straight to the recipe reader.

## 9. Notifications (ntfy)

Lamplight sends notifications through **ntfy**, a free app. Each notification goes to a private "topic"
(a long random name from printLinks), and the ntfy app on a phone listens to the topics it subscribes to.

1. Install **ntfy** from the Play Store or App Store.
2. Tap **+**, paste the topic name, leave **Use another server** off, and tap **Subscribe**.
   - **Each parent:** their own morning-note topic, and the bills topic.
   - **The student:** their topic (homework reminders and the morning note).
3. **Android:** Settings > Apps > ntfy > **Notifications: allowed**, and **Battery: Unrestricted**.
   In ntfy, turn on **Instant delivery** for each topic. Without these, Android holds notifications back.
4. **Test:** with the phone locked, open `https://ntfy.sh/YOUR-TOPIC` on a computer, type a message and
   send it. It should appear on the phone in a few seconds.

**What gets sent**
- **7 am morning note** to each person, only on days with something in it: today's events (their calendar
  and Family), To-do items due today with their name (parents also get unassigned ones), homework due today
  or tomorrow or missing (the student), bills to pay today (parents). Run **previewMorningSummary** to see
  today's notes without sending them.
- **Homework reminders** a parent sends from the phone app, held during school hours and overnight.
- **7 pm** "2 things due tomorrow" to the student.
- **Bills:** a summary on the first morning of each pay week, "pay tomorrow", and a one-time past-due alert,
  to the bills topic.

## 10. Bills and paychecks

A new family starts with the full budget: parents have a **Budget** tab on their phones, with nothing to install or sign in
to. Tap **Start my budget** and add the next paycheck and the bills due soon. Everything below about the simple **Bills**
page is for families set up before this, or with `BUDGET: false` in `Code.gs`.

In the phone app (parents): **Bills > Paychecks** to add each paycheck: whose it is, the usual amount, and
how often it comes: **weekly** (pick the weekday), **every 2 weeks** (pick the next payday; two people paid on
opposite weeks works), **twice a month** (two days of the month, 31 meaning the last day), or **monthly**.
Bills are planned week by week, and each week counts the paychecks that land in it. Then
**Add a bill** for each one: name, amount (or "check amount" if it varies), due date, grace period, autopay,
and whether it repeats every month.

The **Plan** view shows each week: whose paycheck comes in, paid so far, still to pay, and what's left. Tap a bill and
choose a later paycheck under **Pay it with** to defer it; the plan warns if that's past the grace period.
Next month's repeating bills appear faded as **estimates** until the real bill exists. **All bills** shows
every biller with what's next and when it was last paid; **History** shows a year of paid bills by month.

**Copy to Budget** (at the bottom of Bills) copies your bills and paychecks so you can paste them into the separate
Lamplight Budget app. Nothing in Lamplight changes.

**Use the full budget here** (also at the bottom of Bills) puts the full budget in the Bills tab and brings your bills and
paychecks along. If this family's Google account already has a Lamplight Budget, that one is used instead.

With the full budget on:
- Bills on the calendar, the board, the morning note, alerts and forwarded bills all use the shared budget. Marking a
  bill paid anywhere marks it everywhere. A change made in the budget app reaches the calendar in about five minutes.
- Autopay bills are marked paid the morning after they're due. A bill with no amount is left for you to fill in.
- The old Bills sheet isn't changed. **Go back to the old Bills page** (Budget > settings) returns to it, but bills paid
  or added since the switch stay only in the budget.
- Each parent's phone uses its own Lamplight link, so there's no Google sign-in inside Lamplight.
- Use the budget inside Lamplight. Google doesn't let the separate Lamplight Budget app open a budget that Lamplight
  made, so signing in there would start a second one that isn't connected.

Paid bills stay on the calendar, faded, marked ✓.

## 11. Forwarding emails

Forward an email to the family address with **+add** before the @, for example
`smithfamilyhub+add@gmail.com`. Within about 10 minutes Lamplight adds it and replies to you with what it
added and an **Undo** link. Only addresses in `FORWARD_FROM` are accepted.

**Tell it where it goes** on the **first line of your message** above the forwarded email (or in the subject):

| First line | Result |
| --- | --- |
| `Sam` | An event on Sam's calendar |
| `Dad dentist Dec 3 3pm` | Your title, date and time win over the email's |
| `Bill Electric` | Adds or updates the Electric bill in Bills (amount and due date from the email) |
| nothing | An event on Family |

**What it reads:** the email's text; calendar invites (.ics), which are exact; and up to three attachments
(PDFs, photos, scans, Word files), read by Google Drive's text recognition inside your account.

**Testing:** run **previewForwards** in Apps Script to see what it would do with the last 10 forwards,
without adding anything. Run **processForwards** to handle them right away instead of waiting.

## 12. Search on the board (optional)

**Recipes > Search the web** shows Google results on the board, using a search engine that's built in. To pick your
own sites instead, make your own:

1. In the family account, go to **programmablesearchengine.google.com > Add**. Name it Lamplight.
2. Add the sites to search, **one at a time** (Google no longer allows "the entire web" for new engines). For
   recipes, for example: `*.allrecipes.com`, `*.tasteofhome.com`, `*.foodnetwork.com`, `*.simplyrecipes.com`,
   `*.seriouseats.com`, `*.budgetbytes.com`, `*.kingarthurbaking.com`, `*.bettycrocker.com`, `*.food.com`,
   `*.youtube.com`.
3. Turn on **SafeSearch**, then **Create**.
4. Copy the **Search engine ID** (the part after `cx=` if Google shows you embed code) into the board's
   **Settings > Tablet extras > Search engine ID**. YouTube results then play in the board's video window.

## 13. The wall tablet

Chrome is the simplest choice and costs nothing. Fully Kiosk adds a few extras, but on some tablets
(ours, a Cozyla) its built-in web view runs out of graphics memory and the board goes white after a few
hours. Start with Chrome; try Fully only if you want its extras.

### Chrome (recommended, free)

1. Open the **board link** in Chrome on the tablet (the one from printLinks, with `api=` and `key=`).
2. On the board, **Settings > Full screen in Chrome > On: tap the board**, then Save.
3. Tap a blank spot on the board (not the clock, which starts the screensaver). Chrome goes full screen,
   and goes back to it on the next tap if anything takes it out.
4. Leave the tab open. The board keeps the screen on by itself while it's showing.
5. If the tablet has a nightly power-off schedule, open Chrome again each morning: Chrome doesn't start
   on its own after a restart.
6. If Fully was set up before, set the tablet's **home app** back to its own launcher
   (Settings > Apps > Default apps > Home app) and turn off Fully's **Launch on Boot**, so it doesn't take
   over after a restart.
7. Turn on the tablet's battery charge limit (80%) if it has one, and use a modest charger.

What Chrome can't do: wake the screen when a timer finishes, restart itself at night, or lock the tablet
to the board. The Apps button usually still works.

**An icon on the tablet's home screen:** the board offers this the first time it's opened in a tablet's browser, and
**Tips > Put Lamplight on the home screen** brings it back. It shows an Install button when Chrome allows one (Chrome
waits until the page has been open about 30 seconds), and the right steps when it doesn't. By hand: with the board open in Chrome (its own window, not one opened inside Gmail,
and not Incognito), tap **⋮ > Add to Home screen** or **Install app**. If neither is there, let the board finish loading,
update Chrome in the Play Store, and look again. The installed board opens full screen. Android can't make it the
tablet's startup app, so after a restart someone taps the icon once.

### Fully Kiosk (optional, about $11 one time)

1. Install **Fully Kiosk Browser** and buy the PLUS license.
2. **Start URL:** the board link.
3. Turn on:
   - Keep screen on
   - Motion detection (front camera) to wake the screen
   - Screen off on a night schedule
   - Reload on network reconnect
   - **Enable JavaScript Interface** (Advanced Web Settings), so the Apps buttons, timer wake-ups and the
     nightly restart work
   - Autoplay audio, so finished timers can chime
   - Fully's own screensaver **off** (the board has its own)
   - Keep **hardware acceleration on**: with it off, the text draws squeezed and the screen can flash black
4. If you use Fully's **URL whitelist**, include all of these or parts of the board stop working: your
   GitHub Pages address, `script.google.com`, `script.googleusercontent.com`, `api.open-meteo.com`,
   `geocoding-api.open-meteo.com`, `drive.google.com`,
   `lh3.googleusercontent.com`, `youtube.com`, `youtube-nocookie.com`, `ytimg.com`, `googlevideo.com`,
   and `cse.google.com` and `google.com` if you use search on the board.
5. Turn on the tablet's battery charge limit (80%) if it has one, and use a modest charger.
6. Once everything works, turn on kiosk mode.
7. If the board goes white after some hours, switch to Chrome (above).

On the board, **Settings > Tablet extras > Apps** lists apps the Apps button can open, as
`Name = android.package.name` (YouTube, Spotify and Google Home are there to start).

## 14. Using it day to day

- **Tasks on the calendar:** items on the **To-do** and **Chores** lists that have a due date also show on the
  board and phone calendars, marked ☐, in the color of the person named at the start ("Sam: clean room"), or
  Family's color. Unfinished items past their date show on today as overdue; checking one off removes it.
  Google Tasks doesn't share a task's repeat setting, so to show the coming repeats too, put the word
  **daily**, **weekly**, **every 2 weeks** or **monthly** in the task's title or details; repeats show marked ↻.
  Choose the lists in `CALENDAR_TASK_LISTS` in `Code.gs`. If a dated task doesn't appear, run
  **listTaskFields** to see what Google Tasks is sharing about it.
- **On the board itself:** tap any event for its details (time, place, notes), then **Edit** or **Delete**.
  Tap **+ Add** to add an event, a chore or to-do (who it's for, the day, and whether it repeats), or shopping
  items. Tap the microphone and say it: "Add milk and eggs to the shopping list", "Chore for Sam, clean the
  bunny cage every day", "Sam dentist Tuesday at 3".
- **Change or remove anything where you see it:** tap ✎ beside a list item to rename or delete it; tap homework,
  a countdown, a bill, or a saved recipe (Edit) on the board to change or delete it. On the phone, tap homework,
  a photo (parents can remove it from the screensaver), or see your countdowns, running timers and saved
  recipes under the matching **+** option.
- **Reminders before an event:** open an event (board or phone) and choose **Remind on phones**: 10 minutes,
  30 minutes, 1 hour or 1 day before, and who gets it. It arrives through ntfy, with the time and place.
- **Dinner plan:** each day on the board's week (and the phone's Day and Week views) has a 🍽 line. Tap it to
  type what's for dinner or pick a recipe, and add that recipe's ingredients to Shopping in one tap.
- **Settings PIN:** in board Settings, set a PIN so Settings can't be opened by accident.
- **Lists:** every Google Tasks list is a tab. On **Shopping**, staples are one-tap buttons (tap again to take
  it off); one-offs go in the box. Edit staples in the phone app (Lists > Shopping > Edit). On **To-do**,
  start an item with a name to assign it ("Sam: clean room") and give it a due date to put it in that
  person's morning note.
- **Homework:** the student adds it in the phone app by typing ("Lab report Monday") or **From a
  screenshot** of a Google Classroom assignment or to-do list. Parents see the list, mark things missing,
  and send reminders. Homework appears on the board's week in the student's color; missing work shows in
  red at the top of today. Name classes the way Classroom does so screenshots match them.
- **Recipes:** phone app **+ > Recipe**: a web page or YouTube link, a photo of a recipe card or cookbook
  page, or pasted text (including a recipe Gemini wrote out). Check it and **Save to recipes**. On the board,
  **+** sends an ingredient to Shopping, and steps with times get timer buttons.
- **Timers:** on the board (presets or "pasta 9 minutes" by voice) or from a phone (+ > Timer). Finished
  timers chime and turn gold.
- **Photos:** phone app **Photos > Add photos**. They rotate on the board's screensaver
  (the newest 500), each one once before any repeats. Tap a photo and choose **Crop** to save a cropped copy, or (parents) replace the original.
- **Verse of the day:** 365 KJV verses, one per day of the year. Turn it off in board Settings.
- **Board tips:** tap **Tips** beside Settings on the board for a short list of what it can do.
- **Phone settings and tips:** tap the button at the top right of Calendar for colors, text size, which view opens
  first, which calendars this phone shows, and **Tips and how-tos**, which has step-by-step answers with a button
  to the right screen. These choices are only for that phone.
- **Android back button:** closes what's open, then returns to Calendar, then asks before closing the app.

## 15. Updating Lamplight

- **Site files** (`index.html`, `phone.html`, `sw.js`, and the rest): upload the new files to GitHub and
  commit. Reload the board. On phones, open Lamplight twice: the first open fetches the update, the second
  uses it.
- **Backend** (`Code.gs`): paste in the new code but **keep your family section**, save, run
  **updateTriggers** if the update mentions new scheduled jobs, then **Deploy > Manage deployments > pencil
  > New version**.
- Each new `sw.js` has a new cache name; always upload it alongside changed site files.

## 16. Troubleshooting

| What you see | What to do |
| --- | --- |
| The board shows the sample family | The link is missing its `api=` and `key=` parts. Use the board link from printLinks. |
| A phone shows "Connect this phone" | Paste that person's link into the box once. |
| "You do not have permission to call…" | Run **authorize** in Apps Script, approve, deploy a New version. |
| Changes to `Code.gs` don't take effect | Deploy > Manage deployments > pencil > **New version**. Saving alone isn't enough. |
| printLinks says the address ends in /dev | Copy the `/exec` Web app URL from Manage deployments into `WEB_APP_URL`. |
| An event doesn't show | The board shows today through the next six days (use Month for more). Check the event's calendar is in `CALENDARS` and not hidden in Settings. |
| A Google Tasks change takes a minute to show | Lists are kept ready for two minutes; changes made in Lamplight itself show immediately. |
| No notification arrives | Section 9, step 3: notifications allowed, battery Unrestricted, Instant delivery on. Test with the ntfy app closed. |
| A forwarded email wasn't handled | Check the sender is in `FORWARD_FROM`, then run **previewForwards**. Gmail labels **Lamplight/Added** and **Lamplight/Skipped** show what happened. |
| A photo or screenshot reads badly | Use a flat, well-lit, close photo; a screenshot reads best of all. |
| Some photos didn't upload | Keep the phone app open until it says how many were added, then tap **Try those again** if any are left. Many phones only let you pick about 100 at a time. |
| Search opens a new tab | The board has an old version saved. Reload it once or twice. |
| The board goes white after some hours in Fully Kiosk (or flashes black, or the text looks squeezed with hardware acceleration off) | Some tablets' built-in web view, which Fully uses, runs out of graphics memory. Run the board in Chrome instead: open your board link, turn on **Settings > Full screen in Chrome**, and tap a blank spot. Set the tablet's home app back to its own launcher and turn off Fully's Launch on Boot. Chrome doesn't start on its own after a restart, so open it each morning. |

## 17. Privacy and security

- **Your information stays in your family's Google account.** The site on GitHub is only the app; it holds no
  family data. Weather comes from Open-Meteo by town, without any account.
- **Links are keys.** Each link carries a private key for one person. To replace one, set its name in
  `newKeyFor` in `Code.gs`, run it, and run printLinks for the new link; the old link stops working.
- **Students can't see bills.** The student's key gets no bills, and the student's calendar views leave out
  the Bills calendar.
- **ntfy topics are private by obscurity:** anyone who knew a topic name could read it, so keep the names
  to yourselves. The notifications hold only short summaries.
- **The photo folder** is shared view-only by link so the board can show it. Anyone with a phone link can add
  photos.
- **Forwarded emails** are only accepted from the addresses in `FORWARD_FROM`. Attachments are converted to
  text in your Drive and the temporary copy is deleted right away.
- **Keep your filled-in `Code.gs` out of GitHub** (section 2).

## 18. Making it your own

- **Names, colors and calendars:** the family section of `Code.gs`. Board colors and which calendars show
  can also be changed in board Settings.
- **Verses:** replace `verse-of-the-day.json` with your own list (an array of
  `{ "day": 1, "reference": "John 3:16", "text": "…" }`, 365 entries), or turn the verse off in Settings.
- **Starter recipes:** edit `recipes.json`. Recipes saved from phones live in the Lamplight Data sheet.
- **Staples:** edit the **Staples** list in Google Tasks, or in the phone app.
- **Quiet hours, the morning note, the evening homework reminder, the To-do list name:** the optional
  settings in `Code.gs`, below the family section.

## Planned

- **Chore stars and rewards** (an option you can turn on): a star for each chore checked off, and a Rewards
  tab with each person's stars and what they're saving toward.
- Homework for more than one child.

## 19. Credits

- Sun and moon positions use formulas from SunCalc by Vladimir Agafonkin (BSD-2-Clause).
- Weather: Open-Meteo (no key needed).
- Notifications: ntfy.sh.
- Fonts: Atkinson Hyperlegible and Literata (SIL Open Font License).
- Verses of the day: the King James Version, from the fbckjv.app Verse of the Day list.
