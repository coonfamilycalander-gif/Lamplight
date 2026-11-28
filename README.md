# Lamplight — setup walkthrough

*Lamplight, a family almanac.* A kitchen board and phone app for the whole family,
built on your own Google account with no subscription.

Plan on about an hour, mostly clicking. Do the steps in order.

## What's in the folder

| File | What it is | Where it goes |
| --- | --- | --- |
| `Code.gs` | The family script (calendar, lists, bills, homework, timers, photos, links) | Apps Script, in one parent's account |
| `index.html` | The kitchen board | GitHub Pages |
| `phone.html` | The phone app for each person in the family | GitHub Pages |
| `recipes.json` | The recipe box (edit to add recipes) | GitHub Pages |
| `sw.js`, `manifest.json`, `phone-manifest.json`, all the `icon-*.png` files, `apple-touch-icon.png` | Offline support and home-screen icons | GitHub Pages |

Open `index.html` or `phone.html` on a computer any time to see them with sample data
(add `?who=billy` to the phone app to see the student's version).

---

## 1. GitHub Pages (5 minutes)

Do this first so you know the site's address.

1. Create a **public** repository named `lamplight`. No keys or personal data live in these files.
2. Upload everything **except** `Code.gs` and the `README` files.
3. **Settings > Pages**: Source "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
4. After a minute the site is at `https://YOUR-GITHUB-NAME.github.io/lamplight/`. Keep that address.

## 2. Calendars (in the account that will run Lamplight)

1. Everyone else shares their calendar with that Gmail, set to **"Make changes to events"**,
   so events added from the phone app can land on their calendar.
   For a child without a Google account, create a calendar with their name in that account instead.
2. Create calendars named **Family** and **Church** if you want them separate.
3. Each person turns on notifications for the calendars they care about on their own phone.

`setup()` in the next step creates the **Bills** and **Countdowns** calendars for you.

## 3. Apps Script (in that same Google account)

1. Go to **script.google.com > New project**. Name it "Lamplight".
2. Delete what's there and paste in all of `Code.gs`.
3. **Project Settings** (gear): time zone **(GMT-05:00) Eastern Time**.
4. **Services (+)**: add **Google Tasks API** (leave the name `Tasks`).
5. In `CONFIG` at the top, put your family's names in `PEOPLE` and set `SITE_URL` to your GitHub address from step 1 (ending in `/`).
6. Choose **setup** in the function menu and click **Run**. Approve access.
   "Google hasn't verified this app" is expected for your own script: **Advanced > Go to Lamplight**.
7. The **Execution log** lists every calendar with its ID. Fill in `CONFIG.CALENDARS`
   (names and colors are just defaults; the board's Settings can change them).
   Include the **Bills** calendar so bills show on the week.
8. Run **testBoard** and check the log: calendars found, lists, photos.
9. **Deploy > New deployment > Web app**. Execute as **Me**. Who has access **Anyone**. Deploy.
10. Run **printLinks**. The log shows:
    - the **board link** (for the tablet),
    - a **phone link** for each of you,
    - the student's **ntfy topic** (homework reminders),
    - the **bills ntfy topic** (bill alerts for the parents).

    If the address inside those links doesn't match the web app URL shown when you deployed,
    use the deployed one.

`setup()` also made a Google Sheet called **Lamplight Data** (bills and homework) and a Drive folder
**Lamplight Photos**, shared view-only by link so the tablet can show the pictures. Keep that folder's link private.

**Changing `Code.gs` later:** Deploy > Manage deployments > pencil > Version: **New version** > Deploy.
The links stay the same.

## 4. Try the board on a computer

1. Open the **board link** in Chrome. Your real calendar replaces the sample data.
2. **Settings** (bottom right): pick your town for weather, check names and colors, choose the screensaver.
3. Press F12 and set the device toolbar to 1280 × 853 to see roughly what the tablet shows.

## 5. Phones

For each person, on their own phone:

1. Open their phone link from `printLinks` (text it to them).
2. Chrome menu > **Add to Home screen** (iPhone: Share > Add to Home Screen).
   After that, the home-screen icon opens it without the link.

For the student:

1. Install the free **ntfy** app, tap **+**, and subscribe to the topic from `printLinks`.
2. Back in Apps Script, run **testNotification**. Their phone should buzz.
3. Add classes the first time homework is added (the "New class" button).

For whoever handles the bills:

1. In the ntfy app, tap **+** and subscribe to the **bills topic** from `printLinks`.
2. In the phone app, open **Bills > Paychecks**: add each weekly paycheck, its payday, and the usual amount.
   If a week's pay is different, put that week's total in "This week's total."
3. Add each bill once with its due date, amount, grace period, and whether it repeats or is on autopay.

From then on:
- **Payday morning at 7:** "Payday: 4 bills, $1,240. Coming in $2,070. Left after bills $830."
- **The morning before a planned payment:** "Pay tomorrow: Electric $142.18."
- **If a bill passes its grace period unpaid:** a past-due alert, once.
- **Tight week:** tap a bill and pick a later paycheck under "Pay it with." The plan warns you if that's
  past the grace period.

## 6. The tablet

1. Install **Fully Kiosk Browser** and buy the PLUS license (about $11, one time).
2. **Start URL:** the board link.
3. Turn on:
   - Keep screen on
   - Motion detection (front camera) to wake the screen
   - Screen off on a night schedule
   - Reload on network reconnect
   - **Enable JavaScript Interface** (Advanced Web Settings), so the Apps buttons and timer wake-ups work
   - Autoplay audio, so finished timers can chime
   - Fully's screensaver **off** (the board has its own)
4. If you use Fully's **URL whitelist**, include all of these or parts of the board stop working:
   your GitHub address, `script.google.com`, `script.googleusercontent.com`, `api.open-meteo.com`,
   `geocoding-api.open-meteo.com`, `fonts.googleapis.com`, `fonts.gstatic.com`, `drive.google.com`,
   `lh3.googleusercontent.com`, `youtube.com`, `youtube-nocookie.com`, `ytimg.com`, `googlevideo.com`,
   and `cse.google.com` + `google.com` if you use on-board search.
5. Turn on the tablet's battery charge limit (80%) and use a slow charger.
6. Once everything works, turn on kiosk mode.

## 7. Optional extras

- **Search on the board:** create a Programmable Search Engine at programmablesearchengine.google.com
  (search the entire web), and paste its Search engine ID into board **Settings > Tablet extras**.
- **Recipe videos:** in `recipes.json`, add `"video": "https://www.youtube.com/watch?v=..."` to a recipe.
- **Recipes:** copy an entry in `recipes.json`, change it, and upload the file to GitHub again.
- **Apps screen:** edit the list in **Settings > Tablet extras** as `Name = android.package.name`.

## Day to day

- **Lost phone:** in Apps Script, put the person's name in `newKeyFor`, run it, then run `printLinks`
  and send them their new link. The old link stops working right away.
- **New semester:** the student adds new classes with "New class".
- **Something looks stale:** run `clearCache`, or tap "Updated …" at the bottom of the board.
- **Bills and homework** live in the **Lamplight Data** sheet if you ever need to fix one by hand.

## Not built yet

- Reading bill emails and Classroom guardian summaries. Both need a couple of real example emails
  (with account numbers blacked out) to build the reader around.
