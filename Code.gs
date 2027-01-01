/**
 * Lamplight, a family almanac — Apps Script backend
 *
 * Serves the kitchen board (index.html) and the phone app (phone.html): calendars, countdowns,
 * lists (Google Tasks), bills and paychecks, homework and reminders, recipes, timers, photos,
 * forwarded emails, the 7 am morning note, chore stars, family notes, and schedule import.
 *
 * Lives in the family's own Google account. Deploy as a web app:
 *   Execute as: Me    Who has access: Anyone
 * Every request needs a key. Each person (and the board) has their own, so one can be
 * turned off without touching the others. A student's key can't see bills.
 *
 * The easy way (no code to edit): paste this file as Code.gs and the manifest as appsscript.json, then
 * Deploy > New deployment > Web app, and open the address it gives you. That's the setup page. It saves
 * your family's settings for you, so you never edit this file.
 *
 * The by-hand way:
 *   1. Paste this file as Code.gs and the manifest as appsscript.json (it turns on Tasks and Drive).
 *   2. Fill in the CONFIG section below (only that section), then run setup().
 *   3. Deploy > New deployment > Web app, paste the /exec address into WEB_APP_URL, run printLinks().
 */

const CONFIG = {
  /* ════════════════ EDIT THIS SECTION FOR YOUR FAMILY ════════════════ */

  // The Lamplight app (board and phone pages). Every family can share this one; nothing to change.
  // Only change it if you run your own copy of the pages on GitHub Pages.
  SITE_URL: 'https://coonfamilycalander-gif.github.io/Lamplight/',

  // After the first deploy: Deploy > Manage deployments > copy the Web app URL ending in /exec.
  WEB_APP_URL: '',

  // Everyone in the family who gets the phone app: one line each, with the name they go by
  // and 'parent' or 'child'. Parents see everything, including bills. A child has no bills and
  // keeps the homework list (homework is for one child per family for now).
  PEOPLE: [
    { name: 'Dad', role: 'parent' },
    { name: 'Mom', role: 'parent' },
    { name: 'Sam', role: 'child' }
  ],

  // Calendars on the board, in legend order.
  //   id: 'primary'  this account's main calendar (shared family things)
  //   id: ''         found by name; setup() creates it in this account if it doesn't exist
  //   id: '...'      a calendar shared with this account (run listMyCalendars to see IDs)
  // Keep the person calendars named exactly like PEOPLE, so routing and the morning note match them.
  CALENDARS: [
    { id: '',        name: 'Dad',      color: '#2C66D4' },
    { id: '',        name: 'Mom',      color: '#C43C6E' },
    { id: '',        name: 'Sam',      color: '#7A4CD0' },
    { id: 'primary', name: 'Family',   color: '#178A62' },
    { id: '',        name: 'Bills',    color: '#0F8A9A' },   // bills are mirrored here; leave it in
    { id: 'en.usa#holiday@group.v.calendar.google.com', name: 'Holidays', color: '#5B6B7C' }
  ],

  // Everyday email addresses allowed to forward emails to the +add address. Leave empty only while testing:
  // empty means anyone who learns the address can add events.
  FORWARD_FROM: [
    // 'you@example.com',
  ],

  /* ═══════════════ Optional settings (the defaults are fine) ═══════════════ */
  COUNTDOWN_CALENDAR_NAME: 'Countdowns',   // all-day events here become countdowns
  AUTO_COUNTDOWNS: true,                    // also count down to birthdays, anniversaries, Christmas, Thanksgiving, Easter, New Year's, the Fourth
  BILLS_CALENDAR_NAME: 'Bills',            // unpaid bills are mirrored here (setup() creates it)
  PHOTO_FOLDER_NAME: 'Lamplight Photos',
  DATA_SHEET_NAME: 'Lamplight Data',        // bills and homework live in this Google Sheet
  TASK_LISTS: [],                          // e.g. ['Shopping', 'To-do']; empty shows every list

  // Homework reminders: no notifications during school or overnight, one per item per day.
  QUIET: { schoolStart: '07:30', schoolEnd: '14:30', night: '21:00', morning: '07:00' },
  EVENING_HOMEWORK_REMINDER: true,         // 7 pm "2 things due tomorrow" to the student
  MORNING_SUMMARY: true,                   // 7 am: one note per person with today's events, to-dos, homework (and bills for parents), only when there's something
  CALENDAR_TASK_LISTS: ['To-do', 'Chores'],   // Google Tasks lists whose items with a due date also show on the calendar
  TODO_LIST: 'To-do',                      // the Google Tasks list for chores and assigned tasks; start an item with a name ("Sam: clean room") to assign it

  // Chore stars: when a kid (role 'student' or 'child') checks off a chore on the Chores list that starts with
  // their name ("Sam: feed the dog"), it waits for a parent to approve on their phone, then adds a star.
  CHORE_STARS: true,
  STAR_GOAL: 20,                           // the goal bar on the board; a parent taps "Start over" when it's reached

  // The full budget (paychecks, spending, savings) in the parents' Bills tab. New families start with it on;
  // false starts a new family with the simple Bills page. It doesn't change a family that's already set up.
  BUDGET: true,

  // Family notes ("Took the dog out", "Pick up milk"): show on the board, ping everyone's phone,
  // and clear after this many hours unless pinned.
  NOTE_HOURS: 24,

  DAYS_AHEAD: 14,
  COUNTDOWN_DAYS_AHEAD: 366,
  CACHE_SECONDS: 300,
  PHOTO_CACHE_SECONDS: 1800,
  DONE_HOURS: 24
};

/* A family set up from the Lamplight menu in the Sheet keeps its settings in Script Properties (CONFIG_JSON).
   Those win over the section above, so a family that used the menu never edits this file. */
(function () {
  try {
    const saved = PropertiesService.getScriptProperties().getProperty('CONFIG_JSON');
    if (saved) { const o = JSON.parse(saved); Object.keys(o).forEach(function (k) { CONFIG[k] = o[k]; }); }
  } catch (e) { /* fall back to the section above */ }
})();


/* ======================================================================
   Entry points
   ====================================================================== */

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.setup || (!p.key && !p.action)) return setupPage_(p.setup);
  if (p.action === 'undo') return undoAdd_(p.t);           // link in the "Added" reply email; the token is the key
  const who = whoIs_(p.key);
  if (!who) return json_({ ok: false, error: 'unauthorized' });
  try {
    const action = p.action || 'board';
    if (action === 'phone') return json_(phoneData_(who));
    if (action === 'ping') return json_({ ok: true, me: who.name });
    if (action === 'recipes') return json_({ ok: true, recipes: recipesForDisplay_() });
    if (action === 'timers') return json_({ ok: true, timers: getTimers_() });
    if (action === 'photoPage') {                    // the Photos tab on the phone and the board, a page at a time
      const all = getPhotos_(), from = Math.max(0, Number(p.from) || 0), n = Math.min(120, Number(p.n) || 60);
      return json_({ ok: true, count: all.length, photos: all.slice(from, from + n).map(function (x) { return { id: x.id, t: x.t || 0, src: 'https://drive.google.com/thumbnail?id=' + x.id + '&sz=w600' }; }) });
    }
    if (action === 'events') {                       // phone calendar views; the student's never include Bills
      let d = eventsRange_(p.from, p.to);
      if (who.role === 'student' && d.ok) {
        const hide = d.calendars.filter(function (c) { return /^bills$/i.test(c.name); }).map(function (c) { return c.key; });
        d = { ok: true, from: d.from, to: d.to,
              calendars: d.calendars.filter(function (c) { return hide.indexOf(c.key) < 0; }),
              events: d.events.filter(function (e) { return hide.indexOf(e.calKey) < 0; }) };
      }
      return json_(d);
    }
    if (who.role !== 'board' && who.role !== 'parent') return json_({ ok: false, error: 'not allowed' });
    switch (action) {
      case 'board':  return json_(boardData_(p.nocache === '1'));
      case 'lists':  return json_(cached_('blists', 120, function () { return { ok: true, lists: getLists_(), staples: getStaples_() }; }));
      case 'photos': return json_({ ok: true, photos: getPhotos_() });
      case 'timers': return json_({ ok: true, timers: getTimers_() });
      default:       return json_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

// Who may do what. The board key is the tablet itself.
const PERMS = {
  add: ['board', 'parent', 'student'], toggle: ['board', 'parent', 'student'], clear: ['board', 'parent', 'student'],
  remove: ['board', 'parent', 'student'],
  listEdit: ['board', 'parent', 'student'],
  recipeRead: ['parent', 'student'], hwRead: ['parent', 'student'], recipeSave: ['board', 'parent', 'student'],
  recipeUpdate: ['board', 'parent', 'student'], recipeDelete: ['board', 'parent', 'student'],
  billPaid: ['board', 'parent'], addBill: ['parent'], billUpdate: ['board', 'parent'], setPay: ['parent'],
  hwAdd: ['board', 'parent', 'student'], hwDone: ['board', 'parent', 'student'], hwClass: ['board', 'parent', 'student'], hwRemind: ['parent'],
  hwEdit: ['board', 'parent', 'student'], hwDelete: ['board', 'parent', 'student'],
  countdownUpdate: ['board', 'parent', 'student'], countdownDelete: ['board', 'parent', 'student'],
  photoDelete: ['parent', 'board'],   // the board asks for its Settings PIN first, when one is set
  setReminder: ['board', 'parent', 'student'], mealSet: ['board', 'parent', 'student'],
  addEvent: ['board', 'parent', 'student'], addCountdown: ['board', 'parent', 'student'], addPhoto: ['parent', 'student'],
  eventUpdate: ['board', 'parent', 'student'], eventDelete: ['board', 'parent', 'student'], billDelete: ['board', 'parent'],
  budgetGet: ['parent'], budgetPut: ['parent'], budgetLink: ['parent'], budgetUnlink: ['parent'],
  addChore: ['board', 'parent', 'student'],
  addTimer: ['board', 'parent', 'student'], timerStop: ['board', 'parent', 'student'],
  starDecide: ['parent', 'board'],   // the board only shows approvals after its Settings PIN is entered
  starAdjust: ['parent'], starRedeem: ['board', 'parent', 'student'], rewardSave: ['parent'], rewardDelete: ['parent'],
  noteAdd: ['board', 'parent', 'student'], noteRemove: ['board', 'parent', 'student'], notePin: ['board', 'parent', 'student'],
  importRead: ['parent', 'student'], addEvents: ['board', 'parent', 'student']
};

/** Changes arrive as POST with a text/plain JSON body (no CORS preflight). */
function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  const who = whoIs_(b.key);
  if (!who) return json_({ ok: false, error: 'unauthorized' });
  if (!PERMS[b.action]) return json_({ ok: false, error: 'unknown action' });
  if (PERMS[b.action].indexOf(who.role) < 0) return json_({ ok: false, error: 'not allowed' });

  // Reading a recipe link or a picture takes several seconds and changes nothing, so it doesn't wait in line
  // or make anyone else wait.
  try {
    if (b.action === 'budgetGet') {
      if (!budgetOn_()) return json_({ ok: false, error: 'The full budget is turned off in Lamplight.' });
      const f = budgetRead_(); return json_({ ok: true, rev: f.rev, data: f.text });
    }
    if (b.action === 'recipeRead') return json_({ ok: true, recipe: readRecipe_(b) });
    if (b.action === 'hwRead') return json_({ ok: true, items: homeworkFromImage_(String(b.image || ''), kidFor_(who, b.kid)) });
    if (b.action === 'importRead') {
      // A screenshot of a schedule: send back the words; the phone finds the dates and shows them for review.
      const bytes = Utilities.base64Decode(String(b.image || ''));
      if (!bytes.length || bytes.length > 8 * 1024 * 1024) return json_({ ok: false, error: 'That picture didn’t come through. Try again.' });
      return json_({ ok: true, text: ocrText_(Utilities.newBlob(bytes, 'image/jpeg', 'schedule.jpg')) });
    }
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json_({ ok: false, error: 'Lamplight is busy for a moment. Try again.' });
  try {
    switch (b.action) {
      /* Lists */
      case 'add': {
        const title = clean_(b.title, 1024);
        if (!title) return json_({ ok: false, error: 'empty' });
        const t = Tasks.Tasks.insert({ title: title, notes: b.notes ? clean_(b.notes, 2000) : undefined }, b.listId);
        if (who.role !== 'board') setTaskBy_(t.id, who.name);
        return json_({ ok: true, task: taskJson_(t) });
      }
      case 'toggle': {
        const patch = b.done ? { status: 'completed' } : { status: 'needsAction', completed: null };
        const before = CONFIG.CHORE_STARS ? Tasks.Tasks.get(b.listId, b.taskId) : null;
        const t = Tasks.Tasks.patch(patch, b.listId, b.taskId);
        // Who did it, for an up-for-grabs chore: a kid's own phone, or the kid picked on the board or a parent's phone
        const doer = who.role === 'student' ? who.name : (starKids_().indexOf(String(b.kid || '')) >= 0 ? String(b.kid) : '');
        if (before) { try { starOnToggle_(b.listId, before, !!b.done, doer); } catch (e) { /* stars are extra; the check-off still counts */ } }
        return json_({ ok: true, task: taskJson_(t) });
      }
      case 'recipeSave': {
        const r = b.recipe || {};
        const row = { id: id_(), title: clean_(r.title, 120), time: clean_(r.time, 40), serves: clean_(r.serves, 40),
          tags: JSON.stringify((r.tags || []).slice(0, 5).map(function (t) { return clean_(t, 30); })),
          ingredients: JSON.stringify((r.ingredients || []).slice(0, 80).map(function (g) { return { qty: clean_(g.qty, 40), item: clean_(g.item, 120) }; }).filter(function (g) { return g.item; })),
          steps: JSON.stringify((r.steps || []).slice(0, 60).map(function (x) { return clean_(x, 1200); }).filter(Boolean)),
          video: clean_(r.video, 300), source: clean_(r.source, 400), by: who.name, created: nowIso_() };
        if (!row.title) return json_({ ok: false, error: 'A recipe needs a name.' });
        append_('Recipes', row);
        return json_({ ok: true, id: row.id });
      }
      case 'listEdit': {
        const title = clean_(b.title, 300);
        if (!title) return json_({ ok: false, error: 'Type something.' });
        return json_({ ok: true, task: taskJson_(Tasks.Tasks.patch({ title: title }, b.listId, b.taskId)) });
      }
      case 'recipeUpdate': {
        const row = find_('Recipes', b.id), r = b.recipe || {};
        if (!row) return json_({ ok: false, error: 'not found' });
        update_('Recipes', row._row, { title: clean_(r.title, 120) || row.title, time: clean_(r.time, 40), serves: clean_(r.serves, 40),
          ingredients: JSON.stringify((r.ingredients || []).slice(0, 80).map(function (g) { return { qty: clean_(g.qty, 40), item: clean_(g.item, 120) }; }).filter(function (g) { return g.item; })),
          steps: JSON.stringify((r.steps || []).slice(0, 60).map(function (x) { return clean_(x, 1200); }).filter(Boolean)),
          video: clean_(r.video, 300) });
        return json_({ ok: true });
      }
      case 'hwEdit': {
        const r = find_('Homework', b.id);
        if (r && who.role === 'student' && kidOf_(r) !== who.name) return json_({ ok: false, error: 'not allowed' });
        if (!r) return json_({ ok: false, error: 'not found' });
        const ch = {};
        if ('title' in b && clean_(b.title, 200)) ch.title = clean_(b.title, 200);
        if ('due' in b && ymdOk_(b.due)) ch.due = ymdOk_(b.due);
        if ('cls' in b) ch.cls = clean_(b.cls, 40);
        if ('missing' in b) ch.missing = !!b.missing;
        update_('Homework', r._row, ch);
        return json_({ ok: true });
      }
      case 'hwDelete': {
        const r = find_('Homework', b.id);
        if (r && who.role === 'student' && kidOf_(r) !== who.name) return json_({ ok: false, error: 'not allowed' });
        if (r) sheet_('Homework').deleteRow(r._row);
        return json_({ ok: true });
      }
      case 'countdownUpdate': case 'countdownDelete': {
        const cal = ensureCalendar_(CONFIG.COUNTDOWN_CALENDAR_NAME), ev = cal.getEventById(String(b.id || ''));
        if (!ev) return json_({ ok: false, error: 'That countdown is gone.' });
        if (b.action === 'countdownDelete') ev.deleteEvent();
        else {
          if (clean_(b.title, 120)) ev.setTitle(clean_(b.title, 120));
          if (ymdOk_(b.date)) ev.setAllDayDate(dateFromYmd_(ymdOk_(b.date)));
        }
        return json_({ ok: true });
      }
      case 'photoDelete': {
        // One photo (id) or several (ids). Only files in the Lamplight Photos folder; they go to Drive's trash for 30 days.
        const folderId = photoFolder_().getId(), ids = (Array.isArray(b.ids) ? b.ids : [b.id]).slice(0, 200);
        let removed = 0;
        ids.forEach(function (id) {
          try { const f = DriveApp.getFileById(String(id)), par = f.getParents(); if (par.hasNext() && par.next().getId() === folderId) { f.setTrashed(true); removed++; } } catch (e) {}
        });
        CacheService.getScriptCache().removeAll(['photos', 'photos2']);
        return json_({ ok: true, removed: removed, count: getPhotos_().length });
      }
      case 'setReminder': return json_(setReminder_(b, who));
      case 'mealSet': {
        const day = ymdOk_(b.date);
        if (!day) return json_({ ok: false, error: 'Pick a day.' });
        const meal = b.meal === 'lunch' ? 'lunch' : 'dinner';          // one lunch and one dinner per day
        const rows = rows_('Meals').filter(function (m) { return ymdCell_(m.date) === day && (m.meal === 'lunch' ? 'lunch' : 'dinner') === meal; });
        rows.slice().reverse().forEach(function (m) { sheet_('Meals').deleteRow(m._row); });
        const title = clean_(b.title, 120);
        if (title) append_('Meals', { date: day, title: title, recipeId: clean_(b.recipeId, 40), by: who.name, meal: meal });
        return json_({ ok: true });
      }
      case 'recipeDelete': {
        const r = find_('Recipes', b.id);
        if (r) sheet_('Recipes').deleteRow(r._row);
        return json_({ ok: true });
      }
      case 'remove':
        Tasks.Tasks.remove(b.listId, b.taskId);
        return json_({ ok: true });
      case 'clear':
        Tasks.Tasks.clear(b.listId);
        return json_({ ok: true });

      /* Bills */
      case 'addBill': return json_({ ok: true, bill: addBill_(b.bill || {}, 'manual') });
      case 'billPaid': setBillPaid_(b.id, !!b.paid); return json_({ ok: true });
      case 'budgetLink': budgetLink_(); return json_({ ok: true });
      case 'budgetUnlink': budgetUnlink_(); return json_({ ok: true });
      case 'budgetPut': return json_(budgetOn_() ? budgetPut_(b) : { ok: false, error: 'The full budget is turned off in Lamplight.' });
      case 'billUpdate': {
        if (budgetOn_()) { budgetChange_(function (st) { budgetEdit_(st, b.id, b); }); return json_({ ok: true }); }
        const r = find_('Bills', b.id);
        if (!r) return json_({ ok: false, error: 'not found' });
        const ch = {};
        if ('amount' in b) ch.amount = b.amount === null || b.amount === '' ? '' : String(Math.round(Number(b.amount) * 100) / 100);
        if ('payOn' in b) ch.payOn = ymdOk_(b.payOn) || ymdCell_(r.due);
        if ('grace' in b) ch.grace = String(Math.max(0, Math.min(60, Math.round(Number(b.grace) || 0))));
        if ('name' in b && clean_(b.name, 60)) ch.name = clean_(b.name, 60);
        if ('due' in b && ymdOk_(b.due)) ch.due = ymdOk_(b.due);
        if ('autopay' in b) ch.autopay = !!b.autopay;
        if ('repeats' in b) ch.repeats = !!b.repeats;
        if ('every' in b) { ch.every = cleanEvery_(b.every); ch.repeats = !!ch.every; }
        update_('Bills', r._row, ch);
        if ('amount' in ch || 'name' in ch || 'due' in ch || 'autopay' in ch) {
          removeBillEvent_(r.eventId);                          // redraw its calendar copy with the new details
          update_('Bills', r._row, { eventId: mirrorBill_(Object.assign({}, r, ch)) });
        }
        if (ch.every && bool_(r.paid)) nextMonthBill_(Object.assign({}, r, ch), ymd_(new Date()));    // already paid, so nothing else would add the next one
        return json_({ ok: true });
      }
      case 'billDelete': {
        if (budgetOn_()) { budgetChange_(function (st) { st.bills = st.bills.filter(function (x) { return x.id !== String(b.id); }); }); return json_({ ok: true }); }
        const r = find_('Bills', b.id);
        if (r) { removeBillEvent_(r.eventId); sheet_('Bills').deleteRow(r._row); }
        return json_({ ok: true });
      }
      case 'setPay': {
        if (budgetOn_()) return json_({ ok: false, error: 'Paychecks are changed in the budget now. Close and reopen Lamplight.' });
        const pay = b.pay || {};
        const clean = {
          paydays: (pay.paydays || []).slice(0, 6).map(function (p) {
            const freq = ['weekly', 'biweekly', 'semimonthly', 'monthly'].indexOf(p.freq) >= 0 ? p.freq : 'weekly';
            const day = function (v) { return Math.max(1, Math.min(31, Math.round(Number(v) || 1))); };
            return { name: clean_(p.name, 30) || 'Paycheck', freq: freq,
                     dow: Math.max(0, Math.min(6, Math.round(Number(p.dow) || 0))),
                     next: freq === 'biweekly' ? (ymdOk_(p.next) || '') : '',
                     days: freq === 'semimonthly' ? [day((p.days || [])[0] || 15), day((p.days || [])[1] || 31)] : undefined,
                     day: freq === 'monthly' ? day(p.day) : undefined,
                     amount: Math.max(0, Math.round(Number(p.amount) * 100) / 100 || 0) };
          }),
          overrides: {}
        };
        Object.keys(pay.overrides || {}).forEach(function (d) {
          if (ymdOk_(d) && ymdOk_(d) >= ymd_(new Date(Date.now() - 14 * 86400000))) clean.overrides[d] = Math.max(0, Number(pay.overrides[d]) || 0);
        });
        PropertiesService.getScriptProperties().setProperty('PAY', JSON.stringify(clean));
        return json_({ ok: true, pay: clean });
      }

      /* Homework */
      case 'hwClass': {
        const c = b.cls || {};
        const row = { id: clean_(c.id, 40) || id_(), name: clean_(c.name, 60), color: clean_(c.color, 9) || '#7C8A99', kid: kidFor_(who, c.kid) };
        if (!row.name) return json_({ ok: false, error: 'empty' });
        append_('Classes', row);
        return json_({ ok: true, cls: row });
      }
      case 'hwAdd': {
        const it = b.item || {};
        const row = { id: id_(), cls: clean_(it.cls, 40), title: clean_(it.title, 300), due: ymdOk_(it.due),
                      done: false, missing: false, source: 'student', created: nowIso_(), reminders: '[]', kid: kidFor_(who, it.kid) };
        if (!row.title || !row.due) return json_({ ok: false, error: 'missing title or date' });
        append_('Homework', row);
        return json_({ ok: true, item: { id: row.id } });
      }
      case 'hwDone': {
        const r = find_('Homework', b.id);
        if (!r) return json_({ ok: false, error: 'not found' });
        if (who.role === 'student' && kidOf_(r) !== who.name) return json_({ ok: false, error: 'not allowed' });
        update_('Homework', r._row, { done: !!b.done, missing: b.done ? false : r.missing });
        return json_({ ok: true });
      }
      case 'hwRemind': return json_(remind_(who, b.id, clean_(b.text, 300)));

      /* Calendar */
      case 'addEvent': {
        const cal = calendarByKey_(b.calendarId);
        if (!cal) return json_({ ok: false, error: 'That calendar can’t be added to. Pick another one.' });
        let ev;
        if (ymdOk_(b.date) && clean_(b.title, 200)) {
          ev = makeEvent_(cal, b);                                   // exactly what was shown to the person: title, day, times, place
          if (!ev) return json_({ ok: false, error: 'Pick a start time.' });
        } else {
          ev = cal.createEventFromDescription(clean_(b.text, 300));    // older boards: Google's "quick add"
        }
        clearDataCache_();                                           // so the week and month views show it right away
        return json_({ ok: true, event: eventSummary_(ev) });
      }
      case 'addEvents': {
        // A schedule pasted or read from a screenshot, after the person reviewed it.
        const cal = calendarByKey_(b.calendarId);
        if (!cal) return json_({ ok: false, error: 'That calendar can’t be added to. Pick another one.' });
        const list = (Array.isArray(b.events) ? b.events : []).slice(0, 100);
        const added = [], skipped = [];
        list.forEach(function (x) {
          if (!ymdOk_(x.date) || !clean_(x.title, 200)) { skipped.push(clean_(x.title, 80) || '(no title)'); return; }
          const ev = makeEvent_(cal, x);
          if (ev) added.push(eventSummary_(ev)); else skipped.push(clean_(x.title, 80));
        });
        clearDataCache_();
        return json_({ ok: true, added: added, skipped: skipped });
      }

      /* Chore stars (a parent approves) */
      case 'starDecide': {
        const r = find_('Stars', b.id);
        if (!r || (r.status !== 'pending' && r.status !== 'asked')) return json_({ ok: false, error: 'That one was already handled.' });
        update_('Stars', r._row, { status: b.approve ? 'approved' : 'declined', decided: nowIso_(), by: who.name });
        if (b.approve && r.status === 'asked') {
          // A saving goal that's been cashed in is done: retire it, so the jar starts toward the next goal
          const rid = String(r.taskId || '').replace(/^reward:/, ''), rw = find_('Rewards', rid);
          if (rw && rw.kind === 'goal') { update_('Rewards', rw._row, { gone: 'true' }); PropertiesService.getScriptProperties().deleteProperty('GOALHIT_' + rid); }
          celebrate_('🎉 ' + r.who + ' got ' + String(r.chore).replace(/^Reward: /, '') + '!', { kind: 'reward', kid: r.who, title: String(r.chore).replace(/^Reward: /, '') });
          try { notifyTopic_(topicFor_(r.who), '🎉 Approved!', String(r.chore).replace(/^Reward: /, '') + ' is yours.', 'tada'); } catch (e) {}
        }
        if (b.approve && r.status === 'pending') checkGoal_(r.who);
        return json_({ ok: true, stars: starsData_() });
      }
      case 'starRedeem': {
        // A kid asks for a reward (their own phone, or the board for anyone). The stars are held until a parent answers.
        const kid = who.role === 'student' ? who.name : starKids_().filter(function (n) { return n === b.who; })[0];
        if (!kid) return json_({ ok: false, error: 'Who is this for?' });
        const rw = rewards_().filter(function (x) { return x.id === String(b.rewardId); })[0];
        if (!rw || (rw.kid && rw.kid !== kid)) return json_({ ok: false, error: 'That reward isn’t available.' });
        const t = starTotals_()[kid];
        if (t.total - t.held < rw.stars) return json_({ ok: false, error: 'Not enough stars yet: ' + (t.total - t.held) + ' of ' + rw.stars + '.' });
        append_('Stars', { id: id_(), who: kid, chore: 'Reward: ' + rw.title, day: ymd_(new Date()), status: 'asked', stars: -rw.stars,
                           taskId: 'reward:' + rw.id, created: nowIso_(), decided: '', by: '' });
        notifyParents_('⭐ ' + kid + ' wants ' + rw.title, rw.stars + ' stars. Open Lamplight to say yes or not yet.');
        const d = starsData_();
        return json_({ ok: true, stars: who.role === 'student' ? { on: true, goal: d.goal, grabs: d.grabs, rewards: d.rewards.filter(function (x) { return !x.kid || x.kid === who.name; }), kids: d.kids.filter(function (k) { return k.name === who.name; }).map(maskMystery_),
                                                                   pending: d.pending.filter(function (x) { return x.who === who.name; }) } : d });
      }
      case 'rewardSave': {
        const x = b.reward || {}, title = clean_(x.title, 80), stars = Math.round(Number(x.stars) || 0);
        if (!title || stars < 1) return json_({ ok: false, error: 'Give the reward a name and a star price.' });
        const kind = x.kind === 'goal' ? 'goal' : 'shop', kid = starKids_().filter(function (n) { return n === x.kid; })[0] || '';   // a shop prize can be for one kid, or blank for anyone
        if (kind === 'goal' && !kid) return json_({ ok: false, error: 'Whose goal is it?' });
        const row = { id: clean_(x.id, 40) || id_(), title: title, stars: stars, kind: kind, kid: kid || '', gone: 'false', mystery: x.mystery ? 'true' : 'false' };
        if (kind === 'goal') rows_('Rewards').forEach(function (r) {        // one goal per kid: the new one replaces the old
          if (r.kind === 'goal' && r.kid === kid && String(r.id) !== row.id && !bool_(r.gone)) update_('Rewards', r._row, { gone: 'true' });
        });
        const old = find_('Rewards', row.id);
        if (old) update_('Rewards', old._row, row); else append_('Rewards', row);
        if (kind === 'goal') checkGoal_(kid, true);
        return json_({ ok: true, stars: starsData_() });
      }
      case 'rewardDelete': {
        const r = find_('Rewards', b.id);
        if (r) update_('Rewards', r._row, { gone: 'true' });
        return json_({ ok: true, stars: starsData_() });
      }
      case 'starAdjust': {
        // "Start over" after a reward (takes the count back to zero), or a bonus star or two.
        const kid = starKids_().filter(function (n) { return n === b.who; })[0];
        if (!kid) return json_({ ok: false, error: 'Who is this for?' });
        let n = Math.round(Number(b.n) || 0);
        if (b.reset) n = -starTotals_()[kid].total;
        if (!n) return json_({ ok: true, stars: starsData_() });
        append_('Stars', { id: id_(), who: kid, chore: clean_(b.note, 80) || (b.reset ? 'Started over' : n > 0 ? 'Bonus' : 'Adjusted'),
                           day: ymd_(new Date()), status: 'approved', stars: n, created: nowIso_(), decided: nowIso_(), by: who.name });
        checkGoal_(kid);
        return json_({ ok: true, stars: starsData_() });
      }

      /* Family notes */
      case 'noteAdd': {
        const text = clean_(b.text, 280);
        if (!text) return json_({ ok: false, error: 'What’s the note?' });
        const by = who.role === 'board' ? '' : who.name;
        append_('Notes', { id: id_(), text: text, by: by, created: nowIso_(), pinned: b.pinned ? 'true' : 'false', gone: 'false' });
        CONFIG.PEOPLE.forEach(function (p) {                     // everyone's phone, except whoever wrote it
          if (p.name === by) return;
          try { notifyTopic_(topicFor_(p.name), by ? 'Note from ' + by : 'Note on the board', text, 'pushpin'); } catch (e) {}
        });
        return json_({ ok: true, notes: notesData_() });
      }
      case 'noteRemove': {
        const r = find_('Notes', b.id);
        if (r) update_('Notes', r._row, { gone: 'true' });
        return json_({ ok: true, notes: notesData_() });
      }
      case 'notePin': {
        const r = find_('Notes', b.id);
        if (r) update_('Notes', r._row, { pinned: b.pinned ? 'true' : 'false' });
        return json_({ ok: true, notes: notesData_() });
      }
      case 'eventUpdate': case 'eventDelete': return json_(editEvent_(b, who));
      case 'addChore': {
        // A chore or to-do with a date, from the board or a phone. "who" is a name (or blank for everyone).
        const title = clean_(b.title, 200), day = ymdOk_(b.date) || ymd_(new Date());
        if (!title) return json_({ ok: false, error: 'What’s the chore?' });
        const listName = clean_(b.list, 40) || 'Chores';
        let list = (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return l.title.toLowerCase() === listName.toLowerCase(); })[0];
        if (!list) list = Tasks.Tasklists.insert({ title: listName });
        const person = CONFIG.PEOPLE.filter(function (x) { return x.name === b.person; })[0];
        const repeat = ({ daily: 'daily', weekly: 'weekly', biweekly: 'every 2 weeks', monthly: 'monthly' })[b.repeat] || '';
        const prefix = b.person === '__grabs' ? 'Up for grabs: ' : person ? person.name + ': ' : '';   // up for grabs: the first kid to do it gets the star
        Tasks.Tasks.insert({ title: prefix + title, due: day + 'T00:00:00.000Z', notes: repeat }, list.id);
        return json_({ ok: true });
      }
      case 'addCountdown': {
        const day = ymdOk_(b.date), title = clean_(b.title, 120);
        if (!day || !title) return json_({ ok: false, error: 'missing title or date' });
        ensureCalendar_(CONFIG.COUNTDOWN_CALENDAR_NAME).createAllDayEvent(title, dateFromYmd_(day));
        clearDataCache_();
        return json_({ ok: true });
      }

      /* Photos */
      case 'addPhoto': {
        const bytes = Utilities.base64Decode(String(b.data || ''));
        if (!bytes.length || bytes.length > 8 * 1024 * 1024) return json_({ ok: false, error: 'bad photo' });
        const name = 'From ' + who.name + ' ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH.mm.ss') + '.jpg';
        photoFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
        CacheService.getScriptCache().removeAll(['photos', 'photos2']);
        return json_({ ok: true });
      }

      /* Timers */
      case 'addTimer': {
        const secs = Math.max(1, Math.min(24 * 3600, Math.round(Number(b.secs) || 0)));
        const t = { id: id_(), label: clean_(b.label, 60) || 'Timer', by: who.role === 'board' ? '' : who.name, dur: secs, end: Date.now() + secs * 1000 };
        saveTimers_(getTimers_().concat([t]));
        return json_({ ok: true, timer: t });
      }
      case 'timerStop':
        saveTimers_(getTimers_().filter(function (t) { return t.id !== b.id; }));
        return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    clearDataCache_();           // every change shows up on the next load
    lock.releaseLock();
  }
}

/* ======================================================================
   Events made from exact fields (the board, the phone, schedule import)
   ====================================================================== */
function makeEvent_(cal, x) {
  const day = ymdOk_(x.date), title = clean_(x.title, 200);
  const opts = { location: clean_(x.location, 300), description: clean_(x.notes, 2000) };
  if (x.allDay || !x.start) return cal.createAllDayEvent(title, dateFromYmd_(day), opts);
  const hm = function (v) { const m = String(v || '').match(/^(\d{1,2}):(\d{2})$/); return m ? [+m[1], +m[2]] : null; };
  const s0 = hm(x.start), e0 = hm(x.end), base = dateFromYmd_(day);
  if (!s0) return null;
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), s0[0], s0[1]);
  let end = e0 ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), e0[0], e0[1]) : new Date(start.getTime() + 3600000);
  if (end <= start) end = new Date(end.getTime() + 86400000);
  return cal.createEvent(title, start, end, opts);
}
function eventSummary_(ev) {
  return { title: ev.getTitle(), allDay: ev.isAllDayEvent(),
           start: (ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()).toISOString(), end: ev.getEndTime().toISOString() };
}

/* ======================================================================
   Chore stars and rewards
   - A kid checks off a chore that starts with their name; a parent approves; it's worth 1 star.
   - Every 7 days in a row of the same chore earns a bonus star.
   - Rewards: a shop for everyone (Ice cream = 10) and one saving goal per kid (Trampoline park = 40).
     A kid asks (from their phone or the board), the stars are held, a parent approves, they're spent.
   Rows in the Stars sheet: status pending (chore waiting), asked (reward waiting), approved, declined.
   ====================================================================== */
function starKids_() {
  return CONFIG.PEOPLE.filter(function (p) { return p.role === 'student'; }).map(function (p) { return p.name; });
}
function escRe_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
/** Called when anything is checked or unchecked. Only Chores-list items that start with a kid's name earn stars. */
const GRAB_RE = /^(?:🏃\s*)?(?:up for grabs|anyone|grab)[\s:,\-–—]+/i;
function starOnToggle_(listId, task, done, doer) {
  const list = Tasks.Tasklists.get(listId);
  if (!list || !/chore/i.test(list.title)) return;
  const title = String(task.title || '').trim();
  let kid = starKids_().filter(function (n) {
    return new RegExp('^' + escRe_(n) + '(?:[’\']s)?[\\s:,\\-–—]+', 'i').test(title);
  })[0];
  const grab = !kid && GRAB_RE.test(title);
  if (grab) kid = doer;                                            // up for grabs: whoever did it
  if (!kid) return;
  const chore = (grab ? '🏃 ' : '') + title.replace(grab ? GRAB_RE : new RegExp('^' + escRe_(kid) + '(?:[’\']s)?[\\s:,\\-–—]+', 'i'), '')
    .replace(/\s*[-–—(\[]?\s*\b(daily|every ?day|biweekly|every (2|two|other) weeks?|weekly|every ?week|monthly|every ?month)\b[)\]]?\s*/i, ' ').trim();
  const nice = grab ? chore : chore.charAt(0).toUpperCase() + chore.slice(1);
  const day = String(task.due || '').slice(0, 10) || ymd_(new Date());
  const all = rows_('Stars');
  const mine = all.filter(function (r) { return String(r.taskId) === String(task.id) && ymdCell_(r.day) === day; });
  if (done) {
    if (mine.some(function (r) { return r.status !== 'declined'; })) return;   // already counted or waiting
    append_('Stars', { id: id_(), who: kid, chore: nice, day: day, status: 'pending', stars: 1,
                       taskId: task.id, created: nowIso_(), decided: '', by: '' });
    // A streak: the same chore on each of the days before this one
    const days = {};
    rows_('Stars').forEach(function (r) {
      if (r.who === kid && String(r.chore).toLowerCase() === nice.toLowerCase() && Number(r.stars) > 0 && r.status !== 'declined') days[ymdCell_(r.day)] = true;
    });
    let streak = 0, d = dateFromYmd_(day);
    while (days[ymd_(d)]) { streak++; d = new Date(d.getTime() - 86400000); }
    const bonusId = 'streak:' + task.id + ':' + day;
    if (streak && streak % 7 === 0 && !all.some(function (r) { return r.taskId === bonusId; })) {
      append_('Stars', { id: id_(), who: kid, chore: streak + ' days in a row: ' + nice, day: day, status: 'approved', stars: 1,
                         taskId: bonusId, created: nowIso_(), decided: nowIso_(), by: 'Streak bonus' });
    }
  } else {
    // Unchecked again: it no longer counts, whether or not it was approved (and neither does a streak bonus from it).
    const sh = sheet_('Stars'), bonusId = 'streak:' + task.id + ':' + day;
    all.filter(function (r) { return mine.indexOf(r) >= 0 || r.taskId === bonusId; })
      .map(function (r) { return r._row; }).sort(function (a, b) { return b - a; }).forEach(function (row) { sh.deleteRow(row); });
  }
}
function starTotals_() {
  const out = {};
  starKids_().forEach(function (n) { out[n] = { total: 0, pending: 0, today: 0, held: 0 }; });
  const today = ymd_(new Date());
  rows_('Stars').forEach(function (r) {
    const k = out[r.who]; if (!k) return;
    const n = Number(r.stars) || 0;
    if (r.status === 'approved') { k.total += n; if (ymdCell_(r.day) === today && n > 0) k.today += n; }
    else if (r.status === 'pending') k.pending++;
    else if (r.status === 'asked') k.held += -n;                      // stars set aside for a reward that's waiting
  });
  return out;
}
function rewards_() {
  return rows_('Rewards').filter(function (r) { return !bool_(r.gone) && clean_(r.title, 80); }).map(function (r) {
    return { id: String(r.id), title: String(r.title), stars: Math.max(1, Math.round(Number(r.stars) || 1)), kind: r.kind === 'goal' ? 'goal' : 'shop', kid: String(r.kid || ''), mystery: bool_(r.mystery) };
  });
}
/** Up-for-grabs chores still open (due today, overdue, or undated), for kids to claim. */
function openGrabs_() {
  const today = ymd_(new Date()), out = [];
  (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return /chore/i.test(l.title); }).forEach(function (l) {
    (Tasks.Tasks.list(l.id, { showCompleted: false, showHidden: false, maxResults: 100 }).items || []).forEach(function (t) {
      const due = String(t.due || '').slice(0, 10);
      if (GRAB_RE.test(String(t.title || '')) && (!due || due <= today)) out.push({ listId: l.id, taskId: t.id, title: String(t.title).replace(GRAB_RE, '').trim(), due: due });
    });
  });
  return out;
}
/** Streaks still going: the same chore every day up to today or yesterday. */
function streaksFor_(kid, rows) {
  const by = {};
  rows.forEach(function (r) {
    if (r.who !== kid || !(Number(r.stars) > 0) || r.status === 'declined' || /^\d+ days in a row/.test(r.chore) || !r.taskId || /^streak:|^reward:/.test(r.taskId)) return;
    const k = String(r.chore); (by[k] = by[k] || {})[ymdCell_(r.day)] = true;
  });
  const today = ymd_(new Date()), yest = ymd_(new Date(Date.now() - 86400000));
  return Object.keys(by).map(function (chore) {
    let d = by[chore][today] ? new Date() : by[chore][yest] ? new Date(Date.now() - 86400000) : null, n = 0;
    while (d && by[chore][ymd_(d)]) { n++; d = new Date(d.getTime() - 86400000); }
    return { chore: chore, days: n };
  }).filter(function (s) { return s.days >= 2; }).sort(function (a, b) { return b.days - a.days; });
}
function getCelebrations_() {
  const list = JSON.parse(PropertiesService.getScriptProperties().getProperty('CELEBRATE') || '[]');
  const cutoff = Date.now() - 24 * 3600000;
  return list.filter(function (c) { return c.at > cutoff; });
}
/** Something for the board to celebrate. kind 'goal' gets the full gift-box reveal; 'reward' gets confetti. */
function celebrate_(text, extra) {
  const list = getCelebrations_();
  list.push(Object.assign({ id: id_(), text: text, at: Date.now(), kind: 'reward' }, extra || {}));
  PropertiesService.getScriptProperties().setProperty('CELEBRATE', JSON.stringify(list.slice(-10)));
}
function notifyParents_(title, body) {
  CONFIG.PEOPLE.filter(function (p) { return p.role === 'parent'; }).forEach(function (p) {
    try { notifyTopic_(topicFor_(p.name), title, body, 'star'); } catch (e) {}
  });
}
/** After a star is approved: did that kid just reach their goal? Tell the parents once, and celebrate on the board. */
function checkGoal_(kid, quiet) {
  const goal = rewards_().filter(function (r) { return r.kind === 'goal' && r.kid === kid; })[0];
  if (!goal) return;
  const t = starTotals_()[kid], props = PropertiesService.getScriptProperties(), flag = 'GOALHIT_' + goal.id;
  if (t.total >= goal.stars && !props.getProperty(flag)) {
    props.setProperty(flag, nowIso_());
    if (quiet) return;                     // a goal that's already met when it's saved doesn't set off the reveal
    notifyParents_('🎉 ' + kid + ' reached their goal', goal.title + ' (' + goal.stars + ' stars). Approve it in Lamplight when it happens.');
    celebrate_('🎉 ' + kid + ' reached ' + goal.title + '!', { kind: 'goal', kid: kid, title: goal.title, stars: goal.stars, mystery: !!goal.mystery });
  } else if (t.total < goal.stars && props.getProperty(flag)) props.deleteProperty(flag);
}
function starsData_() {
  if (!CONFIG.CHORE_STARS) return { on: false, kids: [], pending: [], rewards: [] };
  const t = starTotals_(), rows = rows_('Stars'), rewards = rewards_();
  return {
    on: true, goal: Number(CONFIG.STAR_GOAL) || 20,
    kids: starKids_().map(function (n) {
      const g = rewards.filter(function (r) { return r.kind === 'goal' && r.kid === n; })[0] || null;
      return { name: n, total: Math.max(0, t[n].total), held: t[n].held, available: Math.max(0, t[n].total - t[n].held),
               pending: t[n].pending, today: t[n].today, goal: g, streaks: streaksFor_(n, rows),
               history: rows.filter(function (r) { return r.who === n && r.status !== 'pending'; })
                 .sort(function (a, b) { return String(b.created) < String(a.created) ? -1 : 1; }).slice(0, 25)
                 .map(function (r) { return { chore: String(r.chore), stars: Number(r.stars) || 0, status: r.status, day: ymdCell_(r.day), by: String(r.by || '') }; }) };
    }),
    pending: rows.filter(function (r) { return r.status === 'pending' || r.status === 'asked'; })
      .map(function (r) { return { id: String(r.id), who: r.who, chore: r.chore, day: ymdCell_(r.day), stars: Number(r.stars) || 0, type: r.status === 'asked' ? 'reward' : 'chore' }; })
      .sort(function (a, b) { return a.day < b.day ? -1 : 1; }),
    rewards: rewards.filter(function (r) { return r.kind === 'shop'; }),
    goals: rewards.filter(function (r) { return r.kind === 'goal'; }),
    celebrate: getCelebrations_(),
    grabs: (function () { try { return openGrabs_(); } catch (e) { return []; } })(),
    week: starWeek_(rows)                                           // stars earned in the last 7 days, for Star of the week
  };
}
function starWeek_(rows) {
  const since = ymd_(new Date(Date.now() - 7 * 86400000)), out = {};
  starKids_().forEach(function (n) { out[n] = 0; });
  rows.forEach(function (r) { if (r.status === 'approved' && Number(r.stars) > 0 && out[r.who] != null && ymdCell_(r.day) > since) out[r.who] += Number(r.stars); });
  return starKids_().map(function (n) { return { name: n, stars: out[n] }; }).sort(function (a, b) { return b.stars - a.stars; });
}
/** A mystery reward shows as "Mystery reward" to kids until it's reached. */
function maskMystery_(k) {
  if (!k.goal || !k.goal.mystery || k.total >= k.goal.stars) return k;
  return Object.assign({}, k, { goal: Object.assign({}, k.goal, { title: 'Mystery reward' }) });
}
/** Parents see every kid and what's waiting; a kid sees their own. */
function starsForPhone_(who) {
  const d = cached_('stars', 120, starsData_);
  if (!d.on) return d;
  if (who.role === 'parent') return d;
  return { on: true, goal: d.goal, grabs: d.grabs || [], week: d.week || [],
           rewards: d.rewards.filter(function (r) { return !r.kid || r.kid === who.name; }).map(function (r) { return r.mystery ? Object.assign({}, r, { title: 'Mystery reward' }) : r; }),
           kids: d.kids.filter(function (k) { return k.name === who.name; }).map(maskMystery_),
           pending: d.pending.filter(function (p) { return p.who === who.name; }) };
}

/* ======================================================================
   Family notes
   ====================================================================== */
function notesData_() {
  const cutoff = Date.now() - (Number(CONFIG.NOTE_HOURS) || 24) * 3600000;
  return rows_('Notes').filter(function (r) {
    if (bool_(r.gone)) return false;
    return bool_(r.pinned) || new Date(r.created).getTime() > cutoff;
  }).map(function (r) { return { id: String(r.id), text: String(r.text), by: String(r.by || ''), created: String(r.created), pinned: bool_(r.pinned) }; })
    .sort(function (a, b) { return (b.pinned - a.pinned) || (a.created < b.created ? 1 : -1); });
}

/* ======================================================================
   Recipes: from a web page link, a photo of a recipe, or pasted text (Gemini's included)
   ====================================================================== */

function recipesForDisplay_() {
  return cached_('recipes', 600, function () {
    return rows_('Recipes').map(function (r) {
      const arr = function (v) { try { return JSON.parse(v || '[]'); } catch (e) { return []; } };
      return { id: String(r.id), title: r.title, time: r.time, serves: r.serves, tags: arr(r.tags), ingredients: arr(r.ingredients),
               steps: arr(r.steps), video: r.video, source: r.source, by: r.by, saved: true };
    }).reverse();
  });
}

/** Reads a recipe without saving it, so the phone can show it for checking first. */
function readRecipe_(b) {
  if (b.url) return recipeFromUrl_(String(b.url).trim());
  if (b.image) return Object.assign(recipeFromText_(ocrText_(Utilities.newBlob(Utilities.base64Decode(String(b.image)), 'image/jpeg', 'recipe.jpg'))), { source: 'photo' });
  return recipeFromText_(String(b.text || ''));
}

function recipeFromUrl_(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('That isn’t a web link.');
  const yt = url.match(/(?:youtu\.be\/|v=|\/shorts\/)([\w-]{11})/);
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true,
    headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36' } });
  const html = res.getContentText();
  const pageTitle = decodeHtml_(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s*[|–-]\s*(YouTube|Allrecipes|Food Network).*$/i, '').trim());

  // Most recipe sites describe the recipe in a hidden, standard format (schema.org "Recipe"). Use it when it's there.
  const blocks = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  let found = null;
  const look = function (node) {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(look); return; }
    const type = [].concat(node['@type'] || []).join(' ');
    if (/\bRecipe\b/.test(type)) { found = node; return; }
    Object.keys(node).forEach(function (k) { if (node[k] && typeof node[k] === 'object') look(node[k]); });
  };
  blocks.forEach(function (bl) {
    try { look(JSON.parse(bl.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim())); } catch (e) {}
  });
  if (found) {
    const steps = [];
    const walk = function (x) {
      if (!x) return;
      if (typeof x === 'string') { x.split(/\n+/).forEach(function (t) { t = decodeHtml_(t).trim(); if (t) steps.push(t); }); return; }
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (x.itemListElement) { walk(x.itemListElement); return; }
      if (x.text) walk(x.text); else if (x.name) walk(x.name);
    };
    walk(found.recipeInstructions);
    const tags = [].concat(found.recipeCategory || [], found.recipeCuisine || []).map(String).slice(0, 3);
    const vid = found.video && [].concat(found.video)[0];
    const vurl = vid ? String(vid.contentUrl || vid.embedUrl || '') : '';
    return {
      title: decodeHtml_(String(found.name || pageTitle || 'Recipe')),
      time: isoDuration_(found.totalTime) || [isoDuration_(found.prepTime), isoDuration_(found.cookTime)].filter(Boolean).join(' + '),
      serves: String([].concat(found.recipeYield || [])[0] || '').replace(/\s*servings?$/i, ''),
      tags: tags,
      ingredients: [].concat(found.recipeIngredient || []).map(function (t) { return splitIngredient_(decodeHtml_(String(t))); }),
      steps: steps,
      video: yt ? url : (/youtu/.test(vurl) ? vurl : ''),
      source: url
    };
  }
  if (yt) return { title: pageTitle || 'Recipe video', time: '', serves: '', tags: [], ingredients: [], steps: [], video: url, source: url,
                   note: 'This is a video, so there’s no written recipe to read. It’s saved with the video; add ingredients and steps if you like.' };
  // No standard recipe data: read the page's text instead.
  const text = decodeHtml_(html.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '));
  return Object.assign(recipeFromText_(text, pageTitle), { source: url });
}

/** Pasted text, a photo's text, or a page without recipe data: find the title, ingredients and steps. */
function recipeFromText_(text, titleHint) {
  const lines = String(text || '').split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').replace(/^\*\*|\*\*$/g, '').trim(); }).filter(Boolean);
  const isIngHead = function (l) { return /^#*\s*(ingredients?|you(’|')?ll need|what you need)\s*:?$/i.test(l); };
  const isStepHead = function (l) { return /^#*\s*(directions|instructions|method|steps|preparation|how to make( it)?)\s*:?$/i.test(l); };
  const ingLike = /^([-•*▢◦]\s*)?(\d|[½⅓⅔¼¾⅛]|one |two |three |a |an |pinch|dash|handful|salt|pepper)/i;
  let title = titleHint || '', ingredients = [], steps = [], time = '', serves = '', mode = '';
  lines.forEach(function (l, i) {
    const t = l.match(/^(?:total time|time|ready in|cook time|prep time|takes)\s*:?\s*(.+)$/i); if (t && !time) { time = t[1]; return; }
    const sv = l.match(/^(?:serves|servings|yield|makes)\s*:?\s*(.+)$/i); if (sv && !serves) { serves = sv[1]; return; }
    if (isIngHead(l)) { mode = 'ing'; return; }
    if (isStepHead(l)) { mode = 'step'; return; }
    if (!title && i < 5 && l.length <= 70 && !ingLike.test(l)) { title = l.replace(/^#+\s*/, ''); return; }
    if (mode === 'ing' || (!mode && ingLike.test(l) && l.length < 90)) {
      if (mode === 'ing' && l.length > 120) { mode = 'step'; } else { ingredients.push(splitIngredient_(l.replace(/^[-•*▢◦]\s*/, ''))); return; }
    }
    if (mode === 'step' || l.length >= 40 || /^\d+[.)]\s/.test(l) || /^step \d+/i.test(l)) {
      steps.push(l.replace(/^(step\s*)?\d+[.):]?\s*/i, '')); return;
    }
  });
  return { title: title || 'Recipe', time: time, serves: serves, tags: [], ingredients: ingredients, steps: steps, video: '', source: 'text' };
}

function splitIngredient_(line) {
  const m = String(line).trim().match(/^((?:\d+\s+)?(?:\d+\/\d+|\d*\.?\d+|[½⅓⅔¼¾⅛])(?:\s*(?:-|to)\s*(?:\d+\/\d+|\d*\.?\d+))?\s*(?:cups?|c\.|tablespoons?|tbsps?|teaspoons?|tsps?|ounces?|oz|pounds?|lbs?|grams?|g|kg|ml|liters?|cloves?|cans?|packages?|pkgs?|sticks?|slices?|pinch(?:es)?|dash(?:es)?|large|medium|small|whole|quarts?|qts?|pints?|pts?)?\.?)\s+(.+)$/i);
  return m ? { qty: m[1].trim(), item: m[2].trim() } : { qty: '', item: String(line).trim() };
}
function isoDuration_(d) {
  const m = String(d || '').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return '';
  const h = (+m[1] || 0) * 24 + (+m[2] || 0), min = +m[3] || 0;
  return [h ? h + ' hr' : '', min ? min + ' min' : ''].filter(Boolean).join(' ');
}
function decodeHtml_(s) {
  return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;|&#8217;/g, '’')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;|&#160;/g, ' ').replace(/&deg;|&#176;/g, '°')
    .replace(/&frac(\d)(\d);/g, function (m, n, d) { return ({ '12': '½', '13': '⅓', '23': '⅔', '14': '¼', '34': '¾', '18': '⅛', '38': '⅜', '58': '⅝', '78': '⅞' })[n + d] || (n + '/' + d); })
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
    .replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ');
}

/* ======================================================================
   Homework from a screenshot (a Google Classroom assignment or to-do list, a planner, a teacher's email)
   ====================================================================== */
function homeworkFromImage_(base64, kid) {
  const text = ocrText_(Utilities.newBlob(Utilities.base64Decode(base64), 'image/jpeg', 'homework.jpg'));
  return homeworkFromText_(text, kid);
}
function homeworkFromText_(text, kid) {
  const lines = String(text || '').split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  const classes = rows_('Classes').filter(function (c) { return !kid || kidOf_(c) === kid; });
  const norm = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  const classIn = function (line) {
    const l = ' ' + norm(line) + ' ';
    for (let i = 0; i < classes.length; i++) {
      const n = norm(classes[i].name);
      if (n && (l.indexOf(' ' + n + ' ') >= 0 || l.indexOf(' ' + n.split(' ')[0] + ' ') >= 0 && n.split(' ')[0].length > 3)) return classes[i].id;
    }
    return '';
  };
  // Lines that are never an assignment's name
  const noise = /^(due|all classes|this week|next week|later|earlier|assigned|posted|turned in|handed in|missing|done|graded|returned|no due date|\d+ points?|points|class comments?|your work|add or create|mark as done|instructions|view (assignment|all)|to-?do|to review|google classroom|classroom|stream|classwork|people|grades|today|tomorrow|yesterday|edited|\d{1,2}:\d{2}\s*(am|pm)?)\b/i;
  const items = [], seen = {};
  lines.forEach(function (l, i) {
    if (!/\bdue\b/i.test(l) || /no due date/i.test(l)) return;
    const w = findWhen_(l.replace(/\bdue\b/i, ' '), true);
    let title = '';
    for (let k = i - 1; k >= Math.max(0, i - 4) && !title; k--) {
      const c = lines[k];
      if (noise.test(c) || c.length < 3 || /\bdue\b/i.test(c)) continue;
      if (classIn(c) && c.length < 40) continue;                 // that line is the class name
      title = c;
    }
    if (!title) { const rest = l.replace(/\bdue\b.*$/i, '').trim(); if (rest.length > 2) title = rest; }
    if (!title) return;
    let cls = '';
    [i, i - 1, i - 2, i + 1, i - 3, i + 2].forEach(function (k) { if (!cls && lines[k]) cls = classIn(lines[k]); });   // nearest line first
    const key = title.toLowerCase();
    if (seen[key]) return; seen[key] = true;
    items.push({ title: title.slice(0, 200), due: w ? ymd_(w.date) : '', cls: cls, missing: /missing/i.test(lines.slice(Math.max(0, i - 2), i + 2).join(' ')) });
  });
  if (!items.length) {                                           // a single assignment page: name it by its first real line
    const first = lines.filter(function (l) { return !noise.test(l) && l.length > 3 && !classIn(l); })[0];
    const w = findWhen_(lines.join('\n'), true);
    let cls = ''; for (let k = 0; k < lines.length && !cls; k++) cls = classIn(lines[k]);
    if (first) items.push({ title: first.slice(0, 200), due: w ? ymd_(w.date) : '', cls: cls, missing: false });
  }
  return items.slice(0, 12);
}

/* ======================================================================
   Editing and deleting an event from the phone
   ====================================================================== */
/**
 * Parents can change any event; a child can change events on their own calendar. Repeating events are
 * changed in Google Calendar (changing one from here could change the whole series).
 * Moving an event to another calendar makes a copy there and removes the original.
 */
function editEvent_(b, who) {
  const idx = Number(String(b.calKey || '').replace(/^c/, '')), cfg = CONFIG.CALENDARS[idx];
  if (!cfg || /^(bills|holidays)$/i.test(cfg.name)) return { ok: false, error: 'That calendar can’t be changed here.' };
  const allowed = function (c) { return who.role === 'parent' || who.role === 'board' || (c && c.name === who.name); };
  if (!allowed(cfg)) return { ok: false, error: 'Only a parent can change that one.' };
  const cal = calOf_(cfg); if (!cal) return { ok: false, error: 'calendar not found' };
  const ev = cal.getEventById(String(b.id || '').split('|')[0]);
  if (!ev) return { ok: false, error: 'That event is gone. Pull down to refresh.' };
  if (ev.isRecurringEvent()) return { ok: false, error: 'That one repeats, so change it in Google Calendar.' };
  if (b.action === 'eventDelete') { ev.deleteEvent(); clearDataCache_(); return { ok: true }; }

  const title = clean_(b.title, 200) || ev.getTitle(), day = ymdOk_(b.date);
  if (!day) return { ok: false, error: 'Pick a date.' };
  const location = clean_(b.location, 300), notes = clean_(b.notes, 2000);
  let start = null, end = null;
  if (!b.allDay) {
    const hm = function (v) { const m = String(v || '').match(/^(\d{1,2}):(\d{2})$/); return m ? [+m[1], +m[2]] : null; };
    const s0 = hm(b.start), e0 = hm(b.end);
    if (!s0) return { ok: false, error: 'Pick a start time.' };
    const base = dateFromYmd_(day);
    start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), s0[0], s0[1]);
    end = e0 ? new Date(base.getFullYear(), base.getMonth(), base.getDate(), e0[0], e0[1]) : new Date(start.getTime() + 3600000);
    if (end <= start) end = new Date(end.getTime() + 86400000);           // ends after midnight
  }
  const toCfg = b.toCalKey && b.toCalKey !== b.calKey ? CONFIG.CALENDARS[Number(String(b.toCalKey).replace(/^c/, ''))] : null;
  if (toCfg) {
    if (/^(bills|holidays)$/i.test(toCfg.name) || !allowed(toCfg)) return { ok: false, error: 'You can’t move it to that calendar.' };
    const to = calOf_(toCfg); if (!to) return { ok: false, error: 'calendar not found' };
    const opts = { location: location, description: notes };
    if (b.allDay) to.createAllDayEvent(title, dateFromYmd_(day), opts); else to.createEvent(title, start, end, opts);
    ev.deleteEvent();
  } else {
    ev.setTitle(title); ev.setLocation(location); ev.setDescription(notes);
    if (b.allDay) ev.setAllDayDate(dateFromYmd_(day)); else ev.setTime(start, end);
  }
  clearDataCache_();
  return { ok: true };
}

/* ======================================================================
   Dinner plan
   ====================================================================== */
function mealsBetween_(from, to) {
  try {
    return rows_('Meals').map(function (m) { return { date: ymdCell_(m.date), title: m.title, recipeId: m.recipeId || '', meal: m.meal === 'lunch' ? 'lunch' : 'dinner' }; })
      .filter(function (m) { return m.date >= from && m.date < to && m.title; });
  } catch (e) { return []; }
}

/* ======================================================================
   Reminders before an event, sent to the chosen people's phones through ntfy
   ====================================================================== */
function getReminders_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('REMINDERS') || '{}'); }
function setReminder_(b, who) {
  const props = PropertiesService.getScriptProperties(), all = getReminders_();
  const id = String(b.id || ''); if (!id) return { ok: false, error: 'missing event' };
  const minutes = Math.max(0, Math.min(10080, Math.round(Number(b.minutes) || 0)));
  if (!minutes) delete all[id];
  else {
    const names = CONFIG.PEOPLE.map(function (p) { return p.name; });
    const people = (b.people || []).filter(function (n) { return names.indexOf(n) >= 0; });
    all[id] = { calKey: String(b.calKey || ''), title: clean_(b.title, 200), start: String(b.start || ''), minutes: minutes,
                people: people.length ? people : [who.role === 'board' ? '' : who.name].filter(Boolean), sent: false, by: who.name };
  }
  const cutoff = Date.now() - 2 * 86400000;                    // forget old ones
  Object.keys(all).forEach(function (k) { if (new Date(all[k].start).getTime() < cutoff) delete all[k]; });
  props.setProperty('REMINDERS', JSON.stringify(all));
  clearDataCache_();
  return { ok: true };
}
/** Every 5 minutes: send reminders that are due. The event's current time is checked, in case it moved. */
function checkReminders() {
  budgetCheck_();
  const all = getReminders_(), now = Date.now(), due = [], expired = [];
  Object.keys(all).forEach(function (id) {
    const r = all[id]; if (r.sent) return;
    let start = new Date(r.start).getTime(), where = '';
    try {
      const cfg = CONFIG.CALENDARS[Number(String(r.calKey).replace(/^c/, ''))], cal = calOf_(cfg);
      const ev = cal && cal.getEventById(id.split('|')[0]);
      if (ev && !ev.isRecurringEvent()) { start = ev.getStartTime().getTime(); where = ev.getLocation() || ''; r.title = ev.getTitle(); }
    } catch (e) {}
    if (now < start - r.minutes * 60000 || now > start + 30 * 60000) { if (now > start + 30 * 60000) expired.push(id); return; }
    due.push({ id: id, r: r, start: start, where: where });
  });
  if (!due.length && !expired.length) return;
  // Mark them sent under the same lock the phones use, re-reading the list so a reminder set a moment ago isn't lost.
  // Only the ones this run marked are sent, so a reminder never goes out twice.
  const send = [];
  const ran = withLock_(30000, function () {
    const fresh = getReminders_();
    expired.forEach(function (id) { if (fresh[id]) fresh[id].sent = true; });
    due.forEach(function (x) {
      const f = fresh[x.id];
      if (!f || f.sent || f.minutes !== x.r.minutes) return;     // removed or changed since: the next run looks again
      f.sent = true; f.title = x.r.title; send.push(x);
    });
    PropertiesService.getScriptProperties().setProperty('REMINDERS', JSON.stringify(fresh));
  });
  if (!ran) return;                                             // busy: the next run, in 5 minutes, tries again
  send.forEach(function (x) {
    const r = x.r;
    const when = Utilities.formatDate(new Date(x.start), tz_(), 'h:mm a').replace(':00 ', ' ');
    const lead = r.minutes >= 1440 ? 'tomorrow' : r.minutes >= 60 ? 'in ' + Math.round(r.minutes / 60) + ' hour' + (r.minutes >= 120 ? 's' : '') : 'in ' + r.minutes + ' minutes';
    const people = (r.people && r.people.length) ? r.people : CONFIG.PEOPLE.filter(function (p) { return p.role === 'parent'; }).map(function (p) { return p.name; });
    people.forEach(function (n) { notifyTopic_(topicFor_(n), '⏰ ' + r.title, 'Starts ' + lead + ', at ' + when + (x.where ? ' · ' + x.where : ''), 'alarm_clock'); });
  });
}

/** Scheduled jobs change the same saved lists and Sheet rows as the phones, so they take turns with the same lock.
 *  Returns false, without running fn, if the lock stays busy for ms milliseconds. Never call it while holding the lock. */
function withLock_(ms, fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(ms)) { Logger.log('Lamplight was busy; this job will try again next run.'); return false; }
  try { fn(); return true; } finally { lock.releaseLock(); }
}

/* Speed: lists, bills and homework are kept ready for two minutes; any change clears them. */
function cached_(key, secs, fn) {
  const c = CacheService.getScriptCache(), hit = c.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  const v = fn();
  try { c.put(key, JSON.stringify(v), secs); } catch (e) { /* over 100 KB: not cached */ }
  return v;
}
function clearDataCache_() {
  CacheService.getScriptCache().put('evv', String(Date.now()), 21600);   // month and phone calendar views start fresh
  CacheService.getScriptCache().removeAll(['board', 'plists', 'blists', 'bills', 'hw', 'recipes', 'stars', 'notes']);
}

/* ======================================================================
   Keys and people
   ====================================================================== */

function keys_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('KEYS') || '{}');
}
function whoIs_(k) {
  if (!k) return null;
  const all = keys_();
  return all[k] || null;
}
function makeKey_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }

/* ======================================================================
   Board data
   ====================================================================== */

function boardData_(skipCache) {
  const data = calendarData_(skipCache);
  data.bills = cached_('bills', 120, billsForDisplay_);
  data.pay = getPay_();
  data.homework = cached_('hw', 120, homeworkForDisplay_);
  data.stars = cached_('stars', 120, starsData_);
  data.notes = cached_('notes', 120, notesData_);
  return data;
}

function calendarData_(skipCache) {
  const cache = CacheService.getScriptCache();
  if (!skipCache) {
    const hit = cache.get('board');
    if (hit) return JSON.parse(hit);
  }
  const tz = tz_();
  const start = startOfToday_();
  const end = new Date(start.getTime() + CONFIG.DAYS_AHEAD * 86400000);
  const got = readEvents_(start, end), calendars = got.calendars, events = got.events;

  const countdowns = [];
  const cdCal = CalendarApp.getCalendarsByName(CONFIG.COUNTDOWN_CALENDAR_NAME)[0];
  if (cdCal) {
    const cdEnd = new Date(start.getTime() + CONFIG.COUNTDOWN_DAYS_AHEAD * 86400000);
    cdCal.getEvents(start, cdEnd).forEach(function (ev) {
      countdowns.push({ id: ev.getId(), editable: true, title: ev.getTitle(), date: ymd_(ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()) });
    });
  }
  // Big days count down on their own: birthdays and anniversaries on any Lamplight calendar, and the main holidays.
  if (CONFIG.AUTO_COUNTDOWNS !== false) {
    const cdEnd = new Date(start.getTime() + CONFIG.COUNTDOWN_DAYS_AHEAD * 86400000);
    const HOLIDAYS = [[/^christmas( day)?$/i, 'Christmas'], [/^thanksgiving( day)?$/i, 'Thanksgiving'], [/^easter( sunday)?$/i, 'Easter'],
                      [/^new year[’']?s day$/i, 'New Year’s Day'], [/^independence day$/i, 'Independence Day']];
    CONFIG.CALENDARS.forEach(function (c) {
      if (/^bills$/i.test(c.name)) return;
      const cal = calOf_(c); if (!cal) return;
      let evs; try { evs = cal.getEvents(start, cdEnd); } catch (e) { return; }
      evs.forEach(function (ev) {
        const t = String(ev.getTitle() || '').trim();
        let title = '';
        if (/\b(birthday|bday|b-day|anniversary)\b/i.test(t)) title = t;
        else HOLIDAYS.forEach(function (h) { if (!title && h[0].test(t)) title = h[1]; });
        if (title) countdowns.push({ title: title, date: ymd_(ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()) });
      });
    });
  }

  const data = { ok: true, generated: new Date().toISOString(), timeZone: tz, calendars: calendars, events: events, countdowns: countdowns,
                 meals: mealsBetween_(ymd_(start), ymd_(end)) };
  try { cache.put('board', JSON.stringify(data), CONFIG.CACHE_SECONDS); } catch (e) {}
  return data;
}

/**
 * A configured calendar: 'primary' is this account's main calendar; an id is used as given; with no id,
 * the calendar is found by its name (setup() creates any that don't exist yet). So a new family can list
 * names only and never look up an ID.
 */
function calOf_(c) {
  if (!c) return null;
  if (c.id === 'primary') return CalendarApp.getDefaultCalendar();
  if (c.id) return CalendarApp.getCalendarById(c.id);
  return CalendarApp.getCalendarsByName(c.name)[0] || null;
}

/** Every configured calendar's events between two dates. */
function readEvents_(start, end) {
  const calendars = [], events = [];
  CONFIG.CALENDARS.forEach(function (c, i) {
    const calKey = 'c' + i;
    const cal = calOf_(c);
    if (!cal) { calendars.push({ key: calKey, id: c.id, name: c.name || c.id, color: c.color || '#888888', missing: true }); return; }
    calendars.push({ key: calKey, id: cal.getId(), name: c.name || cal.getName(), color: c.color || cal.getColor() });
    cal.getEvents(start, end).forEach(function (ev) {
      const allDay = ev.isAllDayEvent();
      events.push({
        id: ev.getId() + '|' + ev.getStartTime().getTime(),
        title: ev.getTitle() || '(No title)',
        location: ev.getLocation() || '',
        notes: String(ev.getDescription() || '').replace(/<[^>]+>/g, ' ').slice(0, 600),
        recurring: ev.isRecurringEvent(),
        calKey: calKey,
        allDay: allDay,
        start: allDay ? ymd_(ev.getAllDayStartDate()) : ev.getStartTime().toISOString(),
        end:   allDay ? ymd_(ev.getAllDayEndDate())   : ev.getEndTime().toISOString(),
        startIso: ev.getStartTime().toISOString(),
        endIso: ev.getEndTime().toISOString()
      });
    });
  });
  try { tasksAsEvents_(start, end, calendars).forEach(function (e) { events.push(e); }); } catch (e) { /* Tasks not available */ }
  const rem = getReminders_();
  events.forEach(function (e) { const r = rem[e.id]; if (r) { e.remind = r.minutes; e.remindWho = r.people; } });
  return { calendars: calendars, events: events };
}

/**
 * To-do and chore items with a due date show on the calendar as all-day items marked ☐, in the color of the
 * person named at the start ("Sam: clean room" shows in Sam's color), or Family's color if no one is named.
 * Unfinished items that are past due show on today, marked overdue. Checking one off removes it.
 * Google Tasks only shares a repeating task's current due date, so a repeating chore shows its next date,
 * and the one after appears once it's checked off.
 */
function tasksAsEvents_(start, end, calendars) {
  const want = (CONFIG.CALENDAR_TASK_LISTS || []).map(function (n) { return String(n).toLowerCase(); });
  if (!want.length) return [];
  const lists = (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return want.indexOf(l.title.toLowerCase()) >= 0; });
  if (!lists.length) return [];
  const keyOf = {}; CONFIG.CALENDARS.forEach(function (c, i) { keyOf[String(c.name).toLowerCase()] = 'c' + i; });
  const famIdx = CONFIG.CALENDARS.map(function (c) { return c.id; }).indexOf('primary');
  const famKey = 'c' + (famIdx >= 0 ? famIdx : 0);
  const names = CONFIG.PEOPLE.map(function (p) { return p.name; });
  const today = ymd_(new Date()), s0 = ymd_(start), e0 = ymd_(end);
  const since = new Date(Date.now() - 21 * 86400000).toISOString();
  const addDays = function (v, n) { const d = dateFromYmd_(v); return ymd_(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const addMonth = function (v) { const d = dateFromYmd_(v), x = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate()); if (x.getDate() !== d.getDate()) x.setDate(0); return ymd_(x); };
  // Google Tasks keeps a task's repeat setting to itself, so a word in the title or notes says how it repeats.
  const REPEATS = [[/\b(daily|every ?day)\b/i, 1], [/\b(biweekly|every (2|two|other) weeks?)\b/i, 14], [/\b(weekly|every ?week)\b/i, 7], [/\b(monthly|every ?month)\b/i, 'm']];
  const byKey = {};        // one item per task title per day: a real open task beats a checked one, which beats a projected repeat
  const rank = { open: 3, done: 2, repeat: 1 };
  const put = function (k, ev, kind) { if (!byKey[k] || rank[kind] > byKey[k].kind) { ev.kindRank = rank[kind]; byKey[k] = { ev: ev, kind: rank[kind] }; } };
  lists.forEach(function (l) {
    const items = (Tasks.Tasks.list(l.id, { showCompleted: true, showHidden: true, completedMin: since, maxResults: 100 }).items || [])
      .concat((Tasks.Tasks.list(l.id, { showCompleted: false, maxResults: 100 }).items || []));
    const seenIds = {};
    items.forEach(function (t) {
      if (!t.title || seenIds[t.id]) return; seenIds[t.id] = true;
      const dueRaw = t.due || t.deadline || t.dueDate || '';
      if (!dueRaw) return;
      const done = t.status === 'completed';
      const due = String(dueRaw).slice(0, 10);
      let title = t.title.trim(), key = famKey;
      for (let i = 0; i < names.length; i++) {
        const m = title.match(new RegExp('^' + names[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:[’\']s)?[\\s:,\\-–—]+(.+)$', 'i'));
        if (m) { title = m[1].charAt(0).toUpperCase() + m[1].slice(1); key = keyOf[names[i].toLowerCase()] || famKey; break; }
      }
      let step = null;
      if (GRAB_RE.test(title)) title = '🏃 ' + title.replace(GRAB_RE, '');   // up for grabs: anyone can claim it
      REPEATS.forEach(function (r) { if (!step && (r[0].test(t.title) || r[0].test(t.notes || ''))) step = r[1]; });
      title = title.replace(/\s*[-–—(\[]?\s*\b(daily|every ?day|biweekly|every (2|two|other) weeks?|weekly|every ?week|monthly|every ?month)\b[)\]]?\s*/i, ' ').replace(/[\s\-–—,]+$/, '').trim();
      const make = function (day, kind, overdue) {
        if (day < s0 || day >= e0) return;
        const mark = kind === 'done' ? '✓ ' : '☐ ';
        put(title.toLowerCase() + '|' + day, {
          id: 'task|' + t.id + '|' + day, title: mark + title + (overdue ? ' (overdue)' : '') + (step ? ' ↻' : ''), location: '',
          calKey: key, allDay: true, start: day, end: addDays(day, 1),
          startIso: dateFromYmd_(day).toISOString(), endIso: dateFromYmd_(addDays(day, 1)).toISOString(),
          task: true, listId: l.id, taskId: t.id, done: kind === 'done', canCheck: kind !== 'repeat'
        }, kind);
      };
      if (done) make(due, 'done', false);
      else if (due < today) make(today, 'open', true);
      else make(due, 'open', false);
      if (step) {                                               // the coming repeats, from this task's date to the end of what's shown
        let d = due, guard = 0;
        const from = done ? due : (due < today ? today : due);
        do { d = step === 'm' ? addMonth(d) : addDays(d, step); } while (d <= from && ++guard < 400);
        while (d < e0 && guard++ < 400) { make(d, 'repeat', false); d = step === 'm' ? addMonth(d) : addDays(d, step); }
      }
    });
  });
  return Object.keys(byKey).map(function (k) { const ev = byKey[k].ev; delete ev.kindRank; return ev; });
}

/** Troubleshooting: shows what Google Tasks shares about the To-do and Chores items (due dates, notes). */
function listTaskFields() {
  const want = (CONFIG.CALENDAR_TASK_LISTS || []).map(function (n) { return String(n).toLowerCase(); });
  (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return want.indexOf(l.title.toLowerCase()) >= 0; }).forEach(function (l) {
    (Tasks.Tasks.list(l.id, { showCompleted: false, maxResults: 20 }).items || []).forEach(function (t) {
      Logger.log(l.title + ': ' + JSON.stringify({ title: t.title, due: t.due, notes: t.notes, other: Object.keys(t).join(', ') }));
    });
  });
}

/** For the board's month view: events between two dates (up to about two months). */
function eventsRange_(from, to) {
  const f = ymdOk_(from), t = ymdOk_(to);
  if (!f || !t || t < f) return { ok: false, error: 'bad range' };
  const start = dateFromYmd_(f), end = dateFromYmd_(t);
  if (end - start > 63 * 86400000) return { ok: false, error: 'range too long' };
  const cache = CacheService.getScriptCache(), key = 'ev:' + (cache.get('evv') || '0') + ':' + f + ':' + t;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const got = readEvents_(start, end);
  const data = { ok: true, from: f, to: t, calendars: got.calendars, events: got.events, meals: mealsBetween_(f, t) };
  try { cache.put(key, JSON.stringify(data), CONFIG.CACHE_SECONDS); } catch (e) {}
  return data;
}

function calendarByKey_(key) {
  const i = Number(String(key || '').replace(/^c/, ''));
  const c = CONFIG.CALENDARS[i];
  if (!c || /^(bills|holidays)$/i.test(c.name) || /#holiday@/.test(c.id)) return null;   // read-only or app-managed
  return calOf_(c);
}

/* ======================================================================
   Phone data (one call fills the whole app)
   ====================================================================== */

/* 'child' (or 'kid') reads the same as 'student' in CONFIG.PEOPLE. */
CONFIG.PEOPLE.forEach(function (p) { if (/^(child|kid)$/i.test(p.role)) p.role = 'student'; });

function phoneData_(who) {
  const isParent = who.role === 'parent';
  const can = ['today', 'lists', 'add', 'homework', 'photos'];
  if (isParent) can.push('bills');
  const student = who.role === 'student' ? who.name : (kids_()[0] || '');

  const cal = calendarData_(false);
  const today = startOfToday_(), dayAfter = new Date(today.getTime() + 2 * 86400000);
  const hideBills = isParent ? [] : cal.calendars.filter(function (c) { return /^bills$/i.test(c.name); }).map(function (c) { return c.key; });
  const events = cal.events.filter(function (e) {
    return new Date(e.startIso) < dayAfter && new Date(e.endIso) > today && hideBills.indexOf(e.calKey) < 0;   // the student never sees bills
  }).map(function (e) {
    return { id: e.id, cal: e.calKey, title: e.title, start: e.startIso, end: e.endIso, allDay: e.allDay, where: e.location,
             notes: e.notes || '', recurring: !!e.recurring, task: !!e.task,
             listId: e.listId || '', taskId: e.taskId || '', done: !!e.done, canCheck: !!e.canCheck };
  });

  const listData = cached_('plists', 120, function () {
    let lists = [], staples = null;
    try {
      const by = taskByMap_();
      lists = getLists_().map(function (l) {
        return { id: l.id, title: l.title, items: l.items.map(function (t) { t.by = by[t.id] || ''; return t; }) };
      });
      staples = getStaples_();
    } catch (e) { /* Tasks service not added yet */ }
    return { lists: lists, staples: staples };
  });
  const lists = listData.lists;

  return {
    ok: true,
    me: { name: who.name, role: who.role, can: can, homework: isParent ? 'parent' : 'student', student: student },
    calendars: cal.calendars.filter(function (c) { return !c.missing && hideBills.indexOf(c.key) < 0; }).map(function (c) { return { id: c.key, name: c.name, color: c.color }; }),
    events: events,
    countdowns: cal.countdowns,
    meals: cal.meals || [],
    lists: lists,
    staples: listData.staples,
    bills: isParent ? cached_('bills', 120, billsForDisplay_) : [],
    pay: isParent ? getPay_() : null,
    budget: isParent ? { on: budgetOn_() } : undefined,
    homework: homeworkFor_(who),
    photos: photoSummary_(),
    stars: starsForPhone_(who),
    notes: cached_('notes', 120, notesData_)
  };
}

/* ======================================================================
   Lists (Google Tasks)
   ====================================================================== */

function getLists_() {
  let all = (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return !/^staples$/i.test(l.title); });
  if (CONFIG.TASK_LISTS.length) {
    all = CONFIG.TASK_LISTS.map(function (n) { return all.filter(function (l) { return l.title === n; })[0]; }).filter(Boolean);
  }
  const since = Date.now() - CONFIG.DONE_HOURS * 3600000;
  return all.map(function (l) {
    const items = [];
    let pageToken;
    do {
      const r = Tasks.Tasks.list(l.id, { showCompleted: true, showHidden: true, maxResults: 100, pageToken: pageToken });
      (r.items || []).forEach(function (t) {
        if (!t.title || t.hidden || t.deleted || t.parent) return;
        if (t.status === 'completed' && (!t.completed || Date.parse(t.completed) < since)) return;
        items.push(taskJson_(t));
      });
      pageToken = r.nextPageToken;
    } while (pageToken);
    items.sort(function (a, b) { return a.position < b.position ? -1 : a.position > b.position ? 1 : 0; });
    return { id: l.id, title: l.title, items: items };
  });
}
/* Staples: the things you buy often. They live in a Google Tasks list named "Staples" and show as
   one-tap buttons above the Shopping list; tapping one adds it to Shopping (tap again to take it off). */
const SAMPLE_STAPLES = ['Milk', 'Eggs', 'Bread', 'Butter', 'Cheese', 'Coffee', 'Bananas', 'Apples', 'Lettuce', 'Onions',
  'Potatoes', 'Chicken', 'Ground beef', 'Pasta', 'Rice', 'Cereal', 'Yogurt', 'Paper towels', 'Toilet paper', 'Dish soap'];
function staplesList_() {
  return (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return /^staples$/i.test(l.title); })[0] || null;
}
function getStaples_() {
  const l = staplesList_();
  if (!l) return null;
  const items = (Tasks.Tasks.list(l.id, { showCompleted: false, maxResults: 100 }).items || [])
    .filter(function (t) { return t.title && !t.parent; })
    .sort(function (a, b) { return a.position < b.position ? -1 : 1; })
    .map(function (t) { return { id: t.id, title: t.title }; });
  return { id: l.id, items: items };
}
/** Creates the Staples list with sample items if there isn't one yet (setup() runs this). */
function ensureStaples_() {
  if (staplesList_()) return;
  const l = Tasks.Tasklists.insert({ title: 'Staples' });
  SAMPLE_STAPLES.slice().reverse().forEach(function (t) { Tasks.Tasks.insert({ title: t }, l.id); });
}

function taskJson_(t) {
  return { id: t.id, title: t.title || '', notes: t.notes || '', done: t.status === 'completed', position: t.position || '' };
}
// Remembers who added each item from a phone (shown as a small name in the phone app).
function taskByMap_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('TASK_BY') || '{}'); }
function setTaskBy_(id, name) {
  const m = taskByMap_(); m[id] = name;
  const ids = Object.keys(m);
  if (ids.length > 400) ids.slice(0, ids.length - 400).forEach(function (k) { delete m[k]; });
  PropertiesService.getScriptProperties().setProperty('TASK_BY', JSON.stringify(m));
}

/* ======================================================================
   Bills (Google Sheet, mirrored to the Bills calendar)
   ====================================================================== */

function billsForDisplay_() {
  const yearAgo = ymd_(new Date(Date.now() - 400 * 86400000));    // a year of history for the Bills tab
  return rows_('Bills').filter(function (b) { return !bool_(b.paid) || ymdCell_(b.due) >= yearAgo; }).map(function (b) {
    return { id: String(b.id), name: b.name, amount: b.amount === '' ? null : Number(b.amount), due: ymdCell_(b.due),
             paidOn: ymdCell_(b.paidOn) || '',
             payOn: ymdCell_(b.payOn) || ymdCell_(b.due), grace: Number(b.grace) || 0,
             autopay: bool_(b.autopay), repeats: bool_(b.repeats), every: everyOf_(b), paid: bool_(b.paid), source: b.source || 'manual' };
  });
}
function addBill_(bill, source) {
  if (budgetOn_()) return budgetAdd_(bill);
  const row = {
    id: id_(), name: clean_(bill.name, 80), amount: bill.amount === null || bill.amount === '' || bill.amount === undefined ? '' : String(Math.round(Number(bill.amount) * 100) / 100),
    due: ymdOk_(bill.due), autopay: !!bill.autopay, repeats: !!(bill.repeats || cleanEvery_(bill.every)), every: cleanEvery_(bill.every) || (bill.repeats ? 'm1' : ''),
    paid: false, source: source || 'manual',
    paidOn: '', eventId: '', created: nowIso_(),
    payOn: ymdOk_(bill.payOn) || ymdOk_(bill.due), grace: String(Math.max(0, Math.min(60, Math.round(Number(bill.grace) || 0))))
  };
  if (!row.name || !row.due) throw new Error('A bill needs a name and a due date.');
  row.eventId = mirrorBill_(row);
  append_('Bills', row);
  return { id: row.id };
}
function setBillPaid_(id, paid) {
  if (budgetOn_()) return budgetChange_(function (st) { budgetPay_(st, id, paid); });
  const r = find_('Bills', id);
  if (!r) throw new Error('Bill not found.');
  const changes = { paid: paid, paidOn: paid ? ymd_(new Date()) : '' };
  // The calendar copy stays, marked "✓" when paid, so it fades on the board like a past event.
  removeBillEvent_(r.eventId);
  changes.eventId = mirrorBill_(Object.assign({}, r, { paid: paid }));
  update_('Bills', r._row, changes);
  if (paid && everyOf_(r)) nextMonthBill_(r);
}
/*
 * How a bill repeats: '' (once), 'w1' weekly, 'w2' every 2 weeks, 'm1' monthly, 'm3' every 3 months,
 * 'm12' yearly, or any 'wN' / 'mN' (every N weeks or months). Older bills marked "repeats" are monthly.
 */
function cleanEvery_(v) {
  const m = String(v || '').match(/^([wm])(\d{1,2})$/);
  if (!m) return '';
  const n = Math.max(1, Math.min(m[1] === 'w' ? 52 : 24, Number(m[2])));
  return m[1] + n;
}
function everyOf_(b) { return cleanEvery_(b.every) || (bool_(b.repeats) ? 'm1' : ''); }
function nextDue_(due, every, day) {
  const n = Number(every.slice(1));
  if (every[0] === 'w') { const d = dateFromYmd_(due); return ymd_(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n)); }
  // day: the day of the month it's really due, so a bill due the 31st goes back to the 31st after February
  const p = due.split('-').map(Number), last = new Date(p[0], p[1] - 1 + n + 1, 0).getDate();
  return ymd_(new Date(p[0], p[1] - 1 + n, Math.min(day || p[2], last)));
}
/** Adds the next of a repeating bill. from: see budgetNext_. */
function nextMonthBill_(r, from) {
  const every = everyOf_(r); if (!every) return;
  const due = ymdCell_(r.due), all = rows_('Bills');
  // A bill on the last day of a short month (Feb 28, Apr 30) may really be due later in the month:
  // the earlier bills in the same series say which day.
  let day = Number(due.slice(8, 10));
  const p = due.split('-').map(Number);
  if (every[0] === 'm' && day === new Date(p[0], p[1], 0).getDate()) {
    all.forEach(function (b) {
      const d = ymdCell_(b.due);
      if (b.name === r.name && d < due) day = Math.max(day, Number(d.slice(8, 10)) || 0);
    });
  }
  if (from && all.some(function (b) { return String(b.name).toLowerCase() === String(r.name).toLowerCase() && ymdCell_(b.due) > due; })) return;
  let nextDue = nextDue_(due, every, day);
  while (from && nextDue < from) nextDue = nextDue_(nextDue, every, day);
  const exists = all.some(function (b) { return b.name === r.name && ymdCell_(b.due) === nextDue; });
  if (!exists) addBill_({ name: r.name, amount: r.amount === '' ? null : r.amount, due: nextDue, autopay: bool_(r.autopay), repeats: true, every: every, grace: r.grace }, 'repeat');
}
function billTitle_(b) {
  const paid = bool_(b.paid);
  return (paid ? '✓ ' : '') + b.name + (b.amount !== '' && b.amount !== null ? ' $' + Number(b.amount).toFixed(2) : '') +
    (paid ? ' paid' : bool_(b.autopay) ? ' (autopay)' : '');
}
function mirrorBill_(b) {
  const cal = CalendarApp.getCalendarsByName(CONFIG.BILLS_CALENDAR_NAME)[0];
  if (!cal) return '';
  const paid = bool_(b.paid);
  const ev = cal.createAllDayEvent(billTitle_(b), dateFromYmd_(ymdCell_(b.due)));
  if (!paid) { try { ev.addPopupReminder(3 * 24 * 60); } catch (e) {} } else { try { ev.removeAllReminders(); } catch (e) {} }
  CacheService.getScriptCache().remove('board');
  return ev.getId();
}
function removeBillEvent_(eventId) {
  if (!eventId) return;
  const cal = CalendarApp.getCalendarsByName(CONFIG.BILLS_CALENDAR_NAME)[0];
  if (!cal) return;
  try { const ev = cal.getEventById(eventId); if (ev) ev.deleteEvent(); } catch (e) {}
  CacheService.getScriptCache().remove('board');
}

/* ======================================================================
   Lamplight Budget: the shared budget takes the place of the Bills sheet
   ====================================================================== */

/* The budget is one file in this account's Google Drive. setup() makes it for a new family. A family on the old
   Bills page gets it when a parent taps "Use the full budget here". From then on bills and paychecks are read
   from that file and changes go into it, so the phones and the board all show the same thing. If the separate
   Lamplight Budget app made the file, that app shows it too; Google doesn't let it see a file made here. The Bills sheet is left as it was, and
   "Go back to the old Bills page" returns to it. The file keeps money in whole cents; the rest of Lamplight
   uses dollars. The paying rules here match payBill and unpayBill in the budget app's core.js. */
const BUDGET_NAME = 'Lamplight Budget (do not edit).json';
function props_() { return PropertiesService.getScriptProperties(); }
function budgetOn_() { return !!props_().getProperty('BUDGET_FILE'); }

function findBudget_() {
  const r = Drive.Files.list({ q: "name = '" + BUDGET_NAME + "' and trashed = false and 'me' in owners", orderBy: 'createdTime', pageSize: 5, fields: 'files(id,headRevisionId)' });
  return (r.files || [])[0] || null;
}
/** The file's id and version. If it was deleted and started over, the new one is used. */
function budgetFile_() {
  const id = props_().getProperty('BUDGET_FILE');
  let f = null;
  try { f = Drive.Files.get(id, { fields: 'id,trashed,headRevisionId' }); } catch (e) { if (!/not found/i.test(String(e))) throw e; }
  if (f && !f.trashed) return f;
  f = findBudget_();
  if (!f) throw new Error('The shared budget isn’t in Google Drive anymore. Open Lamplight Budget and sign in, or go back to the old Bills page.');
  props_().setProperty('BUDGET_FILE', f.id);
  return f;
}
function budgetParse_(text) {
  let st = null;
  try { st = JSON.parse(text); } catch (e) {}
  if (!st || st.app !== 'lamplight-budget' || !Array.isArray(st.bills)) throw new Error('The shared budget file couldn’t be read.');
  if (st.v > 1) throw new Error('The budget app is newer than this copy of Code.gs. Update Code.gs.');
  ['paychecks', 'income', 'debts', 'dlog'].forEach(function (k) { if (!Array.isArray(st[k])) st[k] = []; });
  return st;
}
function budgetRead_() {
  const f = budgetFile_(), text = DriveApp.getFileById(f.id).getBlob().getDataAsString('UTF-8');
  return { id: f.id, rev: f.headRevisionId, text: text, st: budgetParse_(text) };
}
function budgetWrite_(id, text) {
  return Drive.Files.update({}, id, Utilities.newBlob(text, 'application/json', BUDGET_NAME), { fields: 'id,headRevisionId' }).headRevisionId;
}
/** Makes one change to the shared budget. fn must be safe to run twice: if a phone saved at the same moment,
 *  it's done again on top of what the phone saved. */
function budgetChange_(fn) {
  BUDGET_VIEW_ = null;
  for (let i = 0; i < 4; i++) {
    const f = budgetRead_(), before = JSON.stringify(f.st);
    fn(f.st);
    const text = JSON.stringify(f.st);
    if (text === before) { if (i) break; return; }
    if (budgetFile_().headRevisionId !== f.rev) continue;          // changed while we were reading
    const rev = budgetWrite_(f.id, text);
    Utilities.sleep(1200);
    if (budgetFile_().headRevisionId === rev) break;
  }
  CacheService.getScriptCache().remove('bills');
  try { mirrorBudget_(); } catch (e) { Logger.log('Bills calendar: ' + e); }   // checkReminders tries again in a few minutes
}

/* ---------- Paying, the same way the budget app does it ---------- */
function budgetTie_(id, k, date) { return id.replace(/x[a-z]\d{8}$/, '').slice(0, 28) + 'x' + k + date.replace(/-/g, ''); }
function budgetOwed_(st, d) {
  return st.dlog.reduce(function (t, l) { return l.debt === d.id ? t + (l.interest || 0) + (l.adj || 0) - (l.amount || 0) : t; }, d.start);
}
function budgetBill_(st, id) { return st.bills.filter(function (b) { return b.id === String(id); })[0] || null; }
function budgetPay_(st, id, paid) {
  const b = budgetBill_(st, id), today = ymd_(new Date());
  if (!b) throw new Error('Bill not found.');
  if (!!b.paid === paid) return;
  if (!paid) {
    b.paid = false; b.paidOn = '';
    st.dlog = st.dlog.filter(function (l) { return l.bill !== b.id; });
    st.bills = st.bills.filter(function (x) { return !(x.from === b.id && !x.paid && !x.edited); });   // the next one it had added
    return;
  }
  if (b.amount == null) throw new Error('Enter the amount first, then mark it paid.');
  b.paid = true; b.paidOn = today;
  const debt = b.debt ? st.debts.filter(function (d) { return d.id === b.debt; })[0] : null;
  if (debt) {
    const n = b.every ? Number(b.every.slice(1)) : 0, days = !b.every ? 0 : b.every[0] === 'w' ? n * 7 : n * 365 / 12;
    st.dlog.push({ id: budgetTie_(b.id, 'p', b.due), debt: debt.id, date: today, amount: b.amount,
                   interest: Math.round(Math.max(0, budgetOwed_(st, debt)) * (debt.rate / 100 * days / 365)), bill: b.id });
  }
  if (b.every) budgetNext_(st, b);
}
/** Adds the next of a repeating bill. With from (repeat was turned on after it was paid): the first one due on or after
 *  that day, and only if no later bill has the same name. */
function budgetNext_(st, b, from) {
  const debt = b.debt ? st.debts.filter(function (d) { return d.id === b.debt; })[0] : null;
  if (debt && budgetOwed_(st, debt) <= 0) return;
  if (from && st.bills.some(function (x) { return x.name.toLowerCase() === b.name.toLowerCase() && x.due > b.due; })) return;
  let due = nextDue_(b.due, b.every, b.day);
  while (from && due < from) due = nextDue_(due, b.every, b.day);
  const next = budgetTie_(b.id, 'n', due);
  if (st.bills.some(function (x) { return x.from === b.id || x.id === next || (x.name === b.name && x.due === due); })) return;
  st.bills.push(Object.assign({}, b, { id: next, due: due, payOn: '', paid: false, paidOn: '', amount: b.varies ? null : b.amount, from: b.id, edited: false }));
}
function budgetCents_(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v) * 100);
  return isFinite(n) ? Math.max(0, Math.min(1e9, n)) : null;
}
/** Changes from Lamplight's own forms (dollars, and payOn the same as due when it isn't moved). */
function budgetEdit_(st, id, ch) {
  const b = budgetBill_(st, id);
  if (!b) throw new Error('Bill not found.');
  const moved = b.payOn;
  if ('amount' in ch) b.amount = budgetCents_(ch.amount);
  if ('name' in ch && clean_(ch.name, 60)) b.name = clean_(ch.name, 60);
  if ('due' in ch && ymdOk_(ch.due) && ymdOk_(ch.due) !== b.due) { b.due = ymdOk_(ch.due); b.day = Number(b.due.slice(8)); }
  if ('payOn' in ch) b.payOn = ymdOk_(ch.payOn) && ymdOk_(ch.payOn) !== b.due ? ymdOk_(ch.payOn) : '';
  else if (moved === b.due) b.payOn = '';
  if ('grace' in ch) b.grace = Math.max(0, Math.min(60, Math.round(Number(ch.grace) || 0)));
  if ('autopay' in ch) b.autopay = !!ch.autopay;
  if ('every' in ch) b.every = cleanEvery_(ch.every); else if ('repeats' in ch && !!ch.repeats !== !!b.every) b.every = ch.repeats ? 'm1' : '';
  b.edited = true;
  if ('every' in ch && b.every && b.paid) budgetNext_(st, b, ymd_(new Date()));    // already paid, so nothing else would add the next one
}
function budgetAdd_(bill) {
  const due = ymdOk_(bill.due), name = clean_(bill.name, 80), id = id_();
  if (!name || !due) throw new Error('A bill needs a name and a due date.');
  const payOn = ymdOk_(bill.payOn);
  budgetChange_(function (st) {
    if (budgetBill_(st, id)) return;
    st.bills.push({ id: id, name: name, amount: budgetCents_(bill.amount), due: due, payOn: payOn && payOn !== due ? payOn : '',
      grace: Math.max(0, Math.min(60, Math.round(Number(bill.grace) || 0))), every: cleanEvery_(bill.every) || (bill.repeats ? 'm1' : ''), day: Number(due.slice(8)),
      varies: false, autopay: !!bill.autopay, note: '', paid: false, paidOn: '', debt: '', from: '', edited: false });
  });
  return { id: id };
}

/* ---------- The budget, in the shape the rest of Lamplight reads ---------- */
/** Read once per request or job. If Drive doesn't answer, the last good copy is shown (up to six hours old). */
let BUDGET_VIEW_ = null;
function budgetView_() {
  if (BUDGET_VIEW_) return BUDGET_VIEW_;
  const cache = CacheService.getScriptCache();
  try {
    const st = budgetRead_().st, since = ymd_(new Date(Date.now() - 400 * 86400000));
    const v = { bills: st.bills.filter(function (b) { return !b.paid || b.due >= since; }).map(budgetRow_), pay: budgetPaychecks_(st) };
    try { cache.put('budgetView', JSON.stringify(v), 21600); } catch (e) { /* over 100 KB: not kept */ }
    return (BUDGET_VIEW_ = v);
  } catch (err) {
    Logger.log('Shared budget: ' + err);
    const hit = cache.get('budgetView');
    return (BUDGET_VIEW_ = hit ? JSON.parse(hit) : { bills: [], pay: { paydays: [], overrides: {} } });
  }
}
function budgetRow_(b) {
  return { _row: 0, id: b.id, name: b.name, amount: b.amount == null ? '' : String(b.amount / 100), due: b.due, autopay: !!b.autopay, repeats: !!b.every, every: b.every || '',
           paid: !!b.paid, source: 'manual', paidOn: b.paidOn || '', eventId: '', created: '', payOn: b.payOn || b.due, grace: String(b.grace || 0) };
}
/** Paychecks as { paydays, overrides }. What a check really came to, gig money and one-time money all go in as that week's total. */
function budgetPaychecks_(st) {
  const gigOnly = st.paychecks.length > 0 && st.paychecks.every(function (p) { return p.freq === 'gig'; });
  const regular = st.paychecks.filter(function (p) { return gigOnly || p.freq !== 'gig'; });
  const paydays = regular.map(function (p) {
    const o = { name: p.name, freq: p.freq === 'gig' ? 'weekly' : p.freq === 'twice' ? 'semimonthly' : p.freq, amount: p.amount / 100 };
    if (o.freq === 'weekly') o.dow = p.dow; else if (o.freq === 'biweekly') o.next = p.next; else if (o.freq === 'monthly') o.day = p.day; else o.days = p.days;
    return o;
  });
  const pay = { paydays: paydays, overrides: {} };
  if (!paydays.length) return pay;
  let day = startOfToday_(); day = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 14);
  for (let i = 0; i < 16; i++) {
    const w = payWeek_({ paydays: paydays, overrides: {} }, day);
    const real = st.income.filter(function (x) { return x.date >= w.start && x.date < w.end && !x.carry; });
    let total = 0;
    regular.forEach(function (p, k) {
      if (p.freq === 'gig') return;
      payDatesIn_(paydays[k], w.start, w.end).forEach(function (on) {
        if (!st.income.some(function (x) { return x.pay === p.id && x.on === on; })) total += p.amount;
      });
    });
    st.paychecks.forEach(function (p) {
      if (p.freq !== 'gig') return;
      const got = real.reduce(function (t, x) { return x.pay === p.id ? t + x.amount : t; }, 0);
      total += Math.max(0, p.amount - got);                         // still expected, going by a slow week
    });
    total = (total + real.reduce(function (t, x) { return t + x.amount; }, 0)) / 100;
    if (Math.abs(total - w.income) >= 0.005) pay.overrides[w.start] = total;
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7);
  }
  return pay;
}

/* ---------- The Bills calendar ---------- */
/** Brings the Bills calendar in step with the shared budget, changing only what's different. The BillEvents
 *  sheet remembers which calendar event belongs to which bill. */
function mirrorBudget_() {
  const f = budgetRead_(), since = ymd_(new Date(Date.now() - 60 * 86400000));
  if (!f.st.bills.length && rows_('BillEvents').length > 3) throw new Error('The shared budget came back with no bills, so the calendar was left alone.');
  const byId = {}; f.st.bills.forEach(function (b) { byId[b.id] = budgetRow_(b); });
  const sh = sheet_('BillEvents'), have = {}, gone = [];
  let left = 60;                                                    // a big change is finished on the next runs
  rows_('BillEvents').forEach(function (r) {
    const b = byId[r.id];
    if (!b || have[r.id]) { if (left > 0) { removeBillEvent_(r.eventId); gone.push(r._row); left--; } return; }
    have[r.id] = true;
    if (billSig_(b) === String(r.sig) || (b.paid && b.due < since) || left <= 0) return;
    removeBillEvent_(r.eventId); left--;
    update_('BillEvents', r._row, { sig: billSig_(b), eventId: mirrorBill_(b) });
  });
  gone.reverse().forEach(function (n) { sh.deleteRow(n); });
  Object.keys(byId).forEach(function (id) {
    const b = byId[id];
    if (have[id] || left <= 0 || (b.paid && b.due < since)) return;
    left--;
    append_('BillEvents', { id: id, sig: billSig_(b), eventId: mirrorBill_(b) });
  });
  if (left > 0) props_().setProperty('BUDGET_REV', f.rev);
}
function billSig_(b) { return ymdCell_(b.due) + '|' + billTitle_(b); }
/** Every few minutes: picks up bills changed in the budget app itself. Does nothing when the file hasn't changed. */
function budgetCheck_() {
  if (!budgetOn_()) return;
  try {
    if (budgetFile_().headRevisionId === props_().getProperty('BUDGET_REV')) return;
    withLock_(20000, function () { mirrorBudget_(); CacheService.getScriptCache().removeAll(['bills', 'board']); });
  } catch (e) { Logger.log('Shared budget: ' + e); }
}

/* ---------- Turning it on and off ---------- */
/** Makes the budget file, with whatever bills and paychecks the old Bills page has. The rules match fromLamplight in
 *  the budget app's core.js, and the empty file matches blank there. */
function budgetNew_() {
  const today = ymd_(new Date()), low = function (v) { return String(v || '').trim().toLowerCase(); };
  const known = function (v) { return v !== '' && v != null && isFinite(Number(v)); }, cents = function (v) { return Math.round(Number(v) * 100) || 0; };
  const st = { app: 'lamplight-budget', v: 1, created: today, lastBackup: '', method: 'small', debtExtra: 0,
               paychecks: [], income: [], periods: [], bills: [], envelopes: [], spends: [], goals: [], glog: [], debts: [], dlog: [] };
  const list = rows_('Bills').filter(function (b) { return b.name && ymdOk_(ymdCell_(b.due)); });
  list.forEach(function (b) {
    const due = ymdCell_(b.due), id = 'lm' + String(b.id || b.name + due).replace(/[^a-z0-9]/gi, '').slice(0, 24);
    if (st.bills.some(function (x) { return x.id === id || (low(x.name) === low(b.name) && x.due === due); })) return;
    const mates = list.filter(function (x) { return low(x.name) === low(b.name); }), every = everyOf_(b), d = Number(due.slice(8)), p = due.split('-').map(Number);
    const amounts = {}; mates.forEach(function (x) { amounts[known(x.amount) ? Number(x.amount) : 'none'] = true; });
    // Due on a short month's last day: the other months show which day it's really due
    const day = d === new Date(p[0], p[1], 0).getDate() ? Math.max.apply(null, mates.map(function (x) { return Number(ymdCell_(x.due).slice(8)); })) : d;
    const paid = bool_(b.paid), payOn = ymdOk_(ymdCell_(b.payOn));
    st.bills.push({ id: id, name: clean_(b.name, 80), amount: known(b.amount) ? cents(b.amount) : null, due: due, payOn: !paid && payOn !== due ? payOn : '',
                    grace: Number(b.grace) || 0, every: every, day: day, varies: !!every && (!!amounts.none || Object.keys(amounts).length > 1), autopay: bool_(b.autopay), note: '',
                    paid: paid, paidOn: paid ? ymdOk_(ymdCell_(b.paidOn)) || due : '', debt: '', from: '', edited: true });
  });
  const pay = getPay_(), over = pay.overrides || {};
  (pay.paydays || []).forEach(function (p, i) {
    const freq = p.freq || 'weekly';
    if (st.paychecks.some(function (x) { return low(x.name) === low(p.name); }) || (freq === 'biweekly' && !ymdOk_(p.next))) return;
    st.paychecks.push({ id: 'lp' + (i + 1) + low(p.name).replace(/[^a-z0-9]/g, '').slice(0, 12), name: p.name || 'Paycheck', amount: cents(p.amount), varies: false, freq: freq,
                        dow: Number(p.dow == null ? 5 : p.dow), next: p.next || '', days: p.days || [15, 31], day: p.day || 1 });
  });
  // A week with its own total: when only one check lands in it, that's what the check came to
  Object.keys(over).forEach(function (s) {
    if (!ymdOk_(s) || !known(over[s])) return;
    const d = dateFromYmd_(s), end = ymd_(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)), hits = [];
    if (end <= today) return;
    st.paychecks.forEach(function (p) { payDatesIn_(p, s, end).forEach(function (on) { hits.push({ p: p, on: on }); }); });
    if (hits.length === 1) st.income.push({ id: budgetTie_(hits[0].p.id, 'i', hits[0].on), pay: hits[0].p.id, on: hits[0].on, name: hits[0].p.name, amount: cents(over[s]), date: hits[0].on });
  });
  return Drive.Files.create({ name: BUDGET_NAME, mimeType: 'application/json', description: 'Your family’s budget. Lamplight keeps this up to date.' },
    Utilities.newBlob(JSON.stringify(st), 'application/json', BUDGET_NAME), { fields: 'id,headRevisionId' });
}
function budgetLink_() {
  if (budgetOn_()) return;
  const f = findBudget_() || budgetNew_();
  const st = budgetParse_(DriveApp.getFileById(f.id).getBlob().getDataAsString('UTF-8'));
  const old = rows_('Bills');
  if (!st.bills.length && old.some(function (r) { return !bool_(r.paid); })) throw new Error('The shared budget has no bills in it yet. Add them there first.');
  // Bills already on the calendar that match one in the budget keep their event. The rest come off the calendar,
  // but stay in the Bills sheet.
  const free = {}; st.bills.forEach(function (b) { free[b.name.toLowerCase() + '|' + b.due] = b.id; });
  rows_('BillEvents').reverse().forEach(function (r) { sheet_('BillEvents').deleteRow(r._row); });
  old.forEach(function (r) {
    if (!r.eventId) return;
    const k = String(r.name).toLowerCase() + '|' + ymdCell_(r.due), id = free[k];
    if (id) { append_('BillEvents', { id: id, sig: billSig_(r), eventId: r.eventId }); delete free[k]; }
    else if (!bool_(r.paid)) removeBillEvent_(r.eventId);
    else return;                                                    // an old paid bill stays on the calendar as history
    update_('Bills', r._row, { eventId: '' });
  });
  props_().deleteProperty('BUDGET_REV');
  props_().setProperty('BUDGET_FILE', f.id);
  BUDGET_VIEW_ = null;
  try { mirrorBudget_(); } catch (e) { Logger.log('Bills calendar: ' + e); }   // checkReminders finishes it
}
function budgetUnlink_() {
  if (!budgetOn_()) return;
  props_().deleteProperty('BUDGET_FILE');                           // from here on, 'Bills' means the sheet again
  const since = ymd_(new Date(Date.now() - 60 * 86400000));
  rows_('BillEvents').reverse().forEach(function (r) { removeBillEvent_(r.eventId); sheet_('BillEvents').deleteRow(r._row); });
  rows_('Bills').forEach(function (r) {
    if (!r.eventId && (!bool_(r.paid) || ymdCell_(r.due) >= since)) update_('Bills', r._row, { eventId: mirrorBill_(r) });
  });
}
/** What the phone's budget page asks for. rev is the version it started from: if someone else saved since, nothing
 *  is written and the page combines the two first. */
function budgetPut_(b) {
  const text = String(b.data || '');
  if (text.length > 5e6) throw new Error('That budget is too big to save.');
  const next = budgetParse_(text), f = budgetFile_();
  BUDGET_VIEW_ = null;
  if (f.headRevisionId !== b.rev) return { ok: true, changed: true };
  const cur = budgetRead_().st;
  if (!next.bills.length && !next.paychecks.length && cur.bills.length + cur.paychecks.length > 1) throw new Error('That would empty the shared budget, so it wasn’t saved.');
  const rev = budgetWrite_(f.id, text);
  if (JSON.stringify(next.bills) !== JSON.stringify(cur.bills)) { try { mirrorBudget_(); } catch (e) { Logger.log('Bills calendar: ' + e); } }
  return { ok: true, rev: rev };
}

/* ======================================================================
   Homework (Google Sheet) and reminders (ntfy)
   ====================================================================== */

/* Homework works for any number of kids (everyone with the child or student role). Rows saved before
   there was more than one kid have no name on them, and belong to the first kid. */
function kids_() { return CONFIG.PEOPLE.filter(function (p) { return p.role === 'student'; }).map(function (p) { return p.name; }); }
function kidOf_(row) { const k = String(row.kid || ''); return k && kids_().indexOf(k) >= 0 ? k : (kids_()[0] || ''); }
/** Which kid a homework change is for: a kid's own phone always means them; a parent or the board names one. */
function kidFor_(who, asked) {
  if (who && who.role === 'student') return who.name;
  return kids_().indexOf(String(asked || '')) >= 0 ? String(asked) : (kids_()[0] || '');
}
function homeworkForDisplay_() {
  const weekAgo = ymd_(new Date(Date.now() - 7 * 86400000));
  const kids = kids_();
  return {
    student: kids[0] || '',
    kids: kids,
    classes: rows_('Classes').map(function (c) { return { id: String(c.id), name: c.name, color: c.color || '#7C8A99', kid: kidOf_(c) }; }),
    items: rows_('Homework').filter(function (h) { return !bool_(h.done) || ymdCell_(h.due) >= weekAgo; }).map(function (h) {
      let rem = [];
      try { rem = JSON.parse(h.reminders || '[]'); } catch (e) {}
      return { id: String(h.id), cls: String(h.cls), title: h.title, due: ymdCell_(h.due), done: bool_(h.done), missing: bool_(h.missing), source: h.source || 'student', reminders: rem, kid: kidOf_(h) };
    })
  };
}
/** A kid's phone shows only their own homework and classes. */
function homeworkFor_(who) {
  const d = cached_('hw', 120, homeworkForDisplay_);
  if (who.role !== 'student') return d;
  return { student: who.name, kids: [who.name], classes: d.classes.filter(function (c) { return c.kid === who.name; }),
           items: d.items.filter(function (h) { return h.kid === who.name; }) };
}

function remind_(who, id, text) {
  const r = find_('Homework', id);
  if (!r) return { ok: false, error: 'not found' };
  let rem = [];
  try { rem = JSON.parse(r.reminders || '[]'); } catch (e) {}
  const today = ymd_(new Date());
  if (rem.some(function (x) { return ymd_(new Date(x.at)) === today; })) return { ok: false, error: 'already reminded today' };
  rem.push({ from: who.name, text: text || 'Don’t forget: ' + r.title, at: nowIso_() });
  update_('Homework', r._row, { reminders: JSON.stringify(rem) });

  const title = 'From ' + who.name;
  const body = (text || 'Don’t forget: ' + r.title) + ' (' + r.title + ', due ' + niceDue_(ymdCell_(r.due)) + ')';
  const later = nextSendTime_(), topic = topicFor_(kidOf_(r));
  if (later) queueNotice_(title, body, later.getTime(), topic);
  else notifyTopic_(topic, title, body, 'books');
  return { ok: true, sendsAt: later ? later.toISOString() : null };
}

/** Sends a phone notification through ntfy (free; the ntfy app subscribes to a private topic).
 *  The student's reminders use NTFY_TOPIC; bill alerts for the parents use NTFY_BILLS. */
function notify_(title, body, which) {
  const topic = PropertiesService.getScriptProperties().getProperty(which === 'bills' ? 'NTFY_BILLS' : 'NTFY_TOPIC');
  if (!topic) return;
  UrlFetchApp.fetch('https://ntfy.sh/' + topic, {
    method: 'post', payload: body, muteHttpExceptions: true,
    headers: { Title: title, Tags: which === 'bills' ? 'moneybag' : 'books', Click: CONFIG.SITE_URL + 'phone.html' }
  });
}

/** Each person's own ntfy topic. The first kid keeps the homework topic they already have; everyone else gets their own. */
function topicFor_(name) {
  const props = PropertiesService.getScriptProperties();
  if (name && name === kids_()[0] && props.getProperty('NTFY_TOPIC')) return props.getProperty('NTFY_TOPIC');
  const key = 'NTFY_' + name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let t = props.getProperty(key);
  if (!t) { t = 'lamplight-' + name.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 14); props.setProperty(key, t); }
  return t;
}
function notifyTopic_(topic, title, body, tags) {
  if (!topic) return;
  UrlFetchApp.fetch('https://ntfy.sh/' + topic, {
    method: 'post', payload: body, muteHttpExceptions: true,
    headers: { Title: title, Tags: tags || 'sunrise', Click: CONFIG.SITE_URL + 'phone.html' }
  });
}

/**
 * 7 am: one short note per person, and only when the day has something in it:
 *   their calendar and the Family calendar for today, To-do items with their name (parents also get
 *   unassigned ones), homework due today or tomorrow (the student), bills to pay today (parents).
 */
function morningSummary(dryRun) {
  if (!CONFIG.MORNING_SUMMARY && !dryRun) return;
  const tz = tz_(), today = new Date(), t0 = startOfToday_(), t1 = new Date(t0.getTime() + 86400000);
  const todayStr = ymd_(t0), tomorrowStr = ymd_(t1);
  const fmtT = function (d) { return Utilities.formatDate(d, tz, 'h:mma').replace(':00', '').replace('AM', 'a').replace('PM', 'p'); };
  const eventsOn = function (cfg) {
    const cal = calOf_(cfg);
    if (!cal) return [];
    return cal.getEvents(t0, t1).filter(function (e) { return !/^\s*(✓|✔)/.test(e.getTitle()); }).map(function (e) {
      return { at: e.isAllDayEvent() ? -1 : e.getStartTime().getTime(), text: (e.isAllDayEvent() ? '' : fmtT(e.getStartTime()) + ' ') + e.getTitle() };
    });
  };
  const famCfg = CONFIG.CALENDARS.filter(function (c) { return c.id === 'primary'; })[0];
  const family = famCfg ? eventsOn(famCfg) : [];

  // To-do items due today or overdue, by who's named at the start
  let todos = [];
  try {
    const list = (Tasks.Tasklists.list({ maxResults: 100 }).items || []).filter(function (l) { return l.title.toLowerCase() === String(CONFIG.TODO_LIST).toLowerCase(); })[0];
    if (list) todos = (Tasks.Tasks.list(list.id, { showCompleted: false, maxResults: 100 }).items || []).filter(function (x) { return x.title; })
      .map(function (x) { x.due = x.due || x.deadline || x.dueDate || ''; return x; });
  } catch (e) {}
  const names = CONFIG.PEOPLE.map(function (x) { return x.name; });
  const ownerOf = function (title) {
    for (let i = 0; i < names.length; i++) if (new RegExp('^\\s*' + escRe_(names[i]) + '\\b', 'i').test(title)) return names[i];
    return '';
  };

  const sent = [];
  CONFIG.PEOPLE.forEach(function (p) {
    const lines = [];
    const cfg = CONFIG.CALENDARS.filter(function (c) { return c.name === p.name; })[0];
    const mine = (cfg ? eventsOn(cfg) : []).concat(family).sort(function (a, b) { return a.at - b.at; });
    if (mine.length) lines.push('📅 ' + mine.map(function (e) { return e.text; }).join(' · '));

    const myTodos = todos.filter(function (x) {
      const who = ownerOf(x.title);
      if (who ? who !== p.name : p.role !== 'parent') return false;
      return x.due && x.due.slice(0, 10) <= todayStr;
    });
    if (myTodos.length) lines.push('✅ ' + myTodos.map(function (x) {
      const t = x.title.replace(new RegExp('^\\s*' + escRe_(p.name) + '\\s*[:\\-–—]?\\s*', 'i'), '');
      return t.charAt(0).toUpperCase() + t.slice(1) + (x.due.slice(0, 10) < todayStr ? ' (overdue)' : '');
    }).join(' · '));

    if (p.role === 'student') {
      const hw = rows_('Homework').filter(function (h) { return kidOf_(h) === p.name && !bool_(h.done) && (bool_(h.missing) || ymdCell_(h.due) === todayStr || ymdCell_(h.due) === tomorrowStr); });
      if (hw.length) lines.push('📚 ' + hw.map(function (h) {
        return h.title + (bool_(h.missing) ? ' (missing)' : ymdCell_(h.due) === todayStr ? ' (today)' : ' (tomorrow)');
      }).join(' · '));
    }
    if (p.role === 'parent') {
      const bills = rows_('Bills').filter(function (b) { return !bool_(b.paid) && !bool_(b.autopay) && (ymdCell_(b.payOn) || ymdCell_(b.due)) === todayStr; });
      if (bills.length) lines.push('💵 Pay today: ' + bills.map(function (b) { return b.name + (b.amount !== '' ? ' ' + money_(Number(b.amount)) : ''); }).join(' · '));
      const waiting = CONFIG.CHORE_STARS ? starsData_().pending.length : 0;
      if (waiting) lines.push('⭐ ' + waiting + (waiting === 1 ? ' chore' : ' chores') + ' waiting for your OK in Lamplight');
    }
    if (!lines.length) return;                                 // a quiet day: no notification
    const title = 'Good morning, ' + p.name + ' — ' + Utilities.formatDate(today, tz, 'EEEE');
    if (dryRun) Logger.log(title + '\n' + lines.join('\n') + '\n'); else notifyTopic_(topicFor_(p.name), title, lines.join('\n'), 'sunrise');
    sent.push(p.name);
  });
  if (dryRun && !sent.length) Logger.log('Nothing today for anyone, so no notifications would go out.');
  return sent;
}
/** Testing: shows today's morning notes in the log without sending them. */
function previewMorningSummary() { morningSummary(true); }

/* ======================================================================
   Paychecks and the weekly bill plan
   ====================================================================== */

/**
 * { paydays: [{ name, freq, dow, next, days, day, amount }], overrides: { 'yyyy-mm-dd': that week's total } }
 *   freq 'weekly'      every week on dow (0 = Sunday)
 *   freq 'biweekly'    every two weeks, counting from next (a payday date); two people on opposite weeks works
 *   freq 'semimonthly' on days[0] and days[1] of each month (31 = the last day)
 *   freq 'monthly'     on day of each month
 * Bills are planned week by week; each week counts whatever paychecks land in it.
 */
function getPay_() {
  if (budgetOn_()) return budgetView_().pay;
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('PAY') || '{"paydays":[],"overrides":{}}');
}
function dowOf_(d) { return Number(Utilities.formatDate(d, tz_(), 'u')) % 7; }   // 0 = Sunday
function payDatesIn_(p, s, e) {
  const out = [], f = p.freq || 'weekly', end = dateFromYmd_(e);
  for (let d = dateFromYmd_(s); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (f === 'weekly') { if (d.getDay() === Number(p.dow)) out.push(ymd_(d)); }
    else if (f === 'biweekly') { if (p.next && ((Math.round((d - dateFromYmd_(p.next)) / 864e5) % 14) + 14) % 14 === 0) out.push(ymd_(d)); }
    else {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const days = (f === 'monthly' ? [p.day] : (p.days || [15, 31])).map(function (x) { return Math.min(Math.max(1, Number(x) || 1), last); });
      if (days.indexOf(d.getDate()) >= 0) out.push(ymd_(d));
    }
  }
  return out;
}
function weekStartDow_(pay) {
  const w = pay.paydays.filter(function (x) { return (x.freq || 'weekly') === 'weekly'; })[0];
  const b = pay.paydays.filter(function (x) { return x.freq === 'biweekly' && x.next; })[0];
  if (w) return Number(w.dow);
  if (b) return dateFromYmd_(b.next).getDay();
  return 5;
}
/** The pay week holding `day`, and the paychecks that land in it. */
function payWeek_(pay, day) {
  const sd = weekStartDow_(pay), d = dateFromYmd_(ymd_(day));
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() - sd + 7) % 7));
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  const s = ymd_(start), e = ymd_(end);
  let income = 0; const who = [];
  pay.paydays.forEach(function (p) { const n = payDatesIn_(p, s, e).length; if (n) { income += n * (Number(p.amount) || 0); who.push(p.name); } });
  if (pay.overrides && pay.overrides[s] != null) income = Number(pay.overrides[s]);
  return { start: s, end: e, income: income, who: who };
}
function money_(n) { return '$' + Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/** 7 am daily: on payday, the week's plan; every day, "pay tomorrow" and past-grace warnings. */
function billAlerts() {
  const pay = getPay_(), now = new Date(), today = ymd_(now), tomorrow = ymd_(new Date(now.getTime() + 86400000));
  const open = billsForDisplay_().filter(function (b) { return !b.paid; });
  const props = PropertiesService.getScriptProperties();
  const sent = JSON.parse(props.getProperty('BILL_ALERTED') || '{}');

  const wk0 = pay.paydays.length ? payWeek_(pay, now) : null;
  if (wk0 && wk0.start === today) {                         // the first morning of each pay week
    const wk = wk0;
    const due = open.filter(function (b) { return b.payOn < wk.end; });
    const total = due.reduce(function (t, b) { return t + (b.amount || 0); }, 0);
    const left = wk.income - total;
    const lines = due.slice(0, 8).map(function (b) { return b.name + ' ' + (b.amount == null ? '(check amount)' : money_(b.amount)) + (b.autopay ? ' autopay' : ''); });
    const inLine = wk.who.length ? 'Coming in ' + money_(wk.income) + ' (' + wk.who.join(' and ') + ').' : 'No paycheck this week.';
    if (!due.length) notify_('This week: no bills', inLine, 'bills');
    else notify_('This week: ' + due.length + ' bill' + (due.length === 1 ? '' : 's') + ', ' + money_(total),
      inLine + ' Left after bills ' + money_(left) + (left < 0 ? ' (short)' : '') + '.\n' + lines.join('\n'), 'bills');
  }
  open.forEach(function (b) {
    if (!b.autopay && b.payOn === tomorrow && sent[b.id + ':tomorrow'] !== today) {
      notify_('Pay tomorrow: ' + b.name, b.amount == null ? 'Check the amount.' : money_(b.amount), 'bills');
      sent[b.id + ':tomorrow'] = today;
    }
    const lastOk = ymd_(new Date(dateFromYmd_(b.due).getTime() + (b.grace || 0) * 86400000));
    if (!b.autopay && today > lastOk && !sent[b.id + ':late']) {
      notify_(b.name + ' is past due', 'It was due ' + niceDue_(b.due) + (b.grace ? ' and the grace period has ended.' : '.'), 'bills');
      sent[b.id + ':late'] = today;
    }
  });
  const keys = Object.keys(sent);
  if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(function (k) { delete sent[k]; });
  props.setProperty('BILL_ALERTED', JSON.stringify(sent));
}
function queueNotice_(title, body, at, topic) {
  const props = PropertiesService.getScriptProperties();
  const q = JSON.parse(props.getProperty('PENDING') || '[]');
  q.push({ title: title, body: body, at: at, topic: topic || '' });
  props.setProperty('PENDING', JSON.stringify(q));
}
function hm_(s) { const p = s.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
/** null if a notice can go now; otherwise when it should go. */
function nextSendTime_() {
  const now = new Date(), tz = tz_();
  const mins = Number(Utilities.formatDate(now, tz, 'H')) * 60 + Number(Utilities.formatDate(now, tz, 'm'));
  const dow = Number(Utilities.formatDate(now, tz, 'u'));   // 1 = Monday ... 7 = Sunday
  const Q = CONFIG.QUIET, at = function (dayOffset, hhmm) {
    const d = startOfToday_(); d.setDate(d.getDate() + dayOffset); d.setMinutes(hm_(hhmm)); return d;
  };
  if (mins >= hm_(Q.night)) return at(1, Q.morning);
  if (mins < hm_(Q.morning)) return at(0, Q.morning);
  if (dow <= 5 && mins >= hm_(Q.schoolStart) && mins < hm_(Q.schoolEnd)) return at(0, Q.schoolEnd);
  return null;
}

/* ======================================================================
   Timers started from phones (the board picks them up every 15 seconds)
   ====================================================================== */

function getTimers_() {
  const all = JSON.parse(PropertiesService.getScriptProperties().getProperty('TIMERS') || '[]');
  return all.filter(function (t) { return t.end > Date.now() - 10 * 60000; });
}
function saveTimers_(list) {
  PropertiesService.getScriptProperties().setProperty('TIMERS', JSON.stringify(list.slice(-20)));
}

/* ======================================================================
   Photos (Google Drive folder)
   ====================================================================== */

function photoFolder_() {
  const f = DriveApp.getFoldersByName(CONFIG.PHOTO_FOLDER_NAME);
  return f.hasNext() ? f.next() : DriveApp.createFolder(CONFIG.PHOTO_FOLDER_NAME);
}
function getPhotos_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('photos2');
  if (hit) return JSON.parse(hit);
  // Newest first, straight from Drive, so new photos always make the 500 shown.
  const res = Drive.Files.list({ q: "'" + photoFolder_().getId() + "' in parents and trashed = false and mimeType contains 'image/'",
    orderBy: 'createdTime desc', pageSize: 500, fields: 'files(id,createdTime)' });
  const photos = (res.files || []).map(function (f) { return { id: f.id, t: new Date(f.createdTime).getTime() }; });
  const out = photos.map(function (p) { return { id: p.id, t: p.t }; });     // t: when it was added, so newer photos show more often
  try { cache.put('photos2', JSON.stringify(out), CONFIG.PHOTO_CACHE_SECONDS); } catch (e) {}
  return out;
}
function photoSummary_() {
  const all = getPhotos_();
  return { count: all.length, recent: all.slice(0, 30).map(function (p) { return { id: p.id, src: 'https://drive.google.com/thumbnail?id=' + p.id + '&sz=w600' }; }) };
}

/* ======================================================================
   Scheduled jobs (setup() installs the triggers)
   ====================================================================== */

/**
 * Every 10 minutes: Gemini (and some phones) can only add events to the family account's main calendar.
 * Name the person in the title and the event moves to their calendar, with the name taken off:
 *   "Dad: Doctor appointment"   "Sam - Dentist"   "Mom's haircut"   "Physical for Sam"   "Checkup (Dad)"
 * Repeating events are left alone, since moving them would break the series, and so are birthdays and
 * anniversaries ("Dad's Birthday" stays on Family, name and all).
 */
function routeFamilyEvents() {
  const main = CalendarApp.getDefaultCalendar();
  const skip = ['family', 'bills', 'holidays'];
  const targets = CONFIG.CALENDARS.filter(function (c) {
    return c.id !== 'primary' && c.name && skip.indexOf(c.name.toLowerCase()) < 0;
  });
  if (!targets.length) return 0;
  const from = new Date(Date.now() - 86400000), to = new Date(Date.now() + 365 * 86400000);
  let moved = 0;
  main.getEvents(from, to).forEach(function (ev) {
    if (ev.isRecurringEvent()) return;
    const title = ev.getTitle() || '';
    // Birthdays and anniversaries belong to the whole family, and the name is the point: leave them alone.
    if (/\b(birthday|bday|b-day|anniversary)\b/i.test(title)) return;
    for (let i = 0; i < targets.length; i++) {
      const name = targets[i].name, n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const patterns = [
        new RegExp('^\\s*' + n + '\\s*[:\\-–—]\\s*(.+)$', 'i'),     // Dad: Doctor
        new RegExp('^\\s*' + n + '[’\']s\\s+(.+)$', 'i'),               // Dad's doctor
        new RegExp('^(.+?)\\s+for\\s+' + n + '\\s*$', 'i'),            // Doctor for Dad
        new RegExp('^(.+?)\\s*\\(' + n + '\\)\\s*$', 'i')            // Doctor (Dad)
      ];
      let rest = null;
      for (let k = 0; k < patterns.length && rest === null; k++) {
        const m = title.match(patterns[k]);
        if (m) rest = m[1].trim();
      }
      if (rest === null) continue;
      const cal = calOf_(targets[i]);
      if (!cal) return;
      const newTitle = rest.charAt(0).toUpperCase() + rest.slice(1);
      const opts = { location: ev.getLocation() || '', description: ev.getDescription() || '' };
      if (ev.isAllDayEvent()) cal.createAllDayEvent(newTitle, ev.getAllDayStartDate(), ev.getAllDayEndDate(), opts);
      else cal.createEvent(newTitle, ev.getStartTime(), ev.getEndTime(), opts);
      ev.deleteEvent();
      moved++;
      return;
    }
  });
  if (moved) CacheService.getScriptCache().remove('board');
  Logger.log('Moved ' + moved + ' event' + (moved === 1 ? '' : 's') + ' to a person\'s calendar.');
  return moved;
}

/**
 * Birthdays and anniversaries repeat every year: any one-time event with "birthday", "bday" or
 * "anniversary" in its title, on any Lamplight calendar except Bills and Holidays, is replaced by a
 * yearly repeating event with the same title, time, location and notes.
 * If the calendar already has a yearly one with that title on the same date, the one-time copy is just removed.
 */
function makeCelebrationsYearly() {
  const from = new Date(Date.now() - 2 * 86400000), to = new Date(Date.now() + 400 * 86400000);
  const isParty = function (t) { return /\b(birthday|bday|b-day|anniversary)\b/i.test(t || ''); };
  const key = function (title, d) { return String(title).trim().toLowerCase() + '|' + (d.getMonth() + 1) + '-' + d.getDate(); };
  let made = 0;
  CONFIG.CALENDARS.forEach(function (c) {
    if (!c.name || /^(bills|holidays)$/i.test(c.name)) return;
    const cal = calOf_(c);
    if (!cal) return;
    let evs;
    try { evs = cal.getEvents(from, to); } catch (e) { return; }
    const yearly = {};
    evs.forEach(function (ev) {
      if (ev.isRecurringEvent() && isParty(ev.getTitle())) yearly[key(ev.getTitle(), ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime())] = true;
    });
    evs.forEach(function (ev) {
      const title = ev.getTitle() || '';
      if (ev.isRecurringEvent() || !isParty(title)) return;
      const start = ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime();
      if (start.getMonth() === 1 && start.getDate() === 29) return;       // Feb 29: leave it for a person to decide
      const k = key(title, start);
      try {
        if (!yearly[k]) {
          const rule = CalendarApp.newRecurrence().addYearlyRule();
          const opts = { location: ev.getLocation() || '', description: ev.getDescription() || '' };
          if (ev.isAllDayEvent()) cal.createAllDayEventSeries(title, start, rule, opts);
          else cal.createEventSeries(title, ev.getStartTime(), ev.getEndTime(), rule, opts);
          yearly[k] = true;
          made++;
        }
        ev.deleteEvent();
      } catch (e) { Logger.log('Could not make "' + title + '" yearly: ' + e); }
    });
  });
  if (made) CacheService.getScriptCache().removeAll(['board']);
  Logger.log('Made ' + made + ' birthday/anniversary event' + (made === 1 ? '' : 's') + ' repeat every year.');
  return made;
}

/* ======================================================================
   Forward an email, get an event (no AI, nothing leaves Google)
   ====================================================================== */

/**
 * Every 10 minutes: reads emails forwarded to the family Gmail's "+add" address, finds a date
 * (and time, if there is one), adds the event, and replies to whoever forwarded it.
 *   Subject "Sam"                → goes on Sam's calendar, titled from the original email
 *   Subject "Sam dentist Dec 3 3:30pm" → the date in the subject wins
 *   No name in the subject          → Family calendar
 */
function processForwards() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;                       // another run is already working through the inbox
  try { return processForwardsLocked_(); } finally { lock.releaseLock(); }
}

/*
 * How it avoids doing the same email twice: every forwarded message's ID is remembered once it's handled
 * (kept for 30 days, longer than the 14 days it looks back). Gmail sometimes groups a second forward of the
 * same email into the earlier conversation, so this works per message, not per conversation. The
 * Lamplight/Added and Lamplight/Skipped labels are only there so you can see what happened in Gmail.
 */
function processForwardsLocked_() {
  const me = Session.getEffectiveUser().getEmail();
  const plus = me.replace('@', '+add@').toLowerCase();
  const done = GmailApp.getUserLabelByName('Lamplight/Added') || GmailApp.createLabel('Lamplight/Added');
  const skipped = GmailApp.getUserLabelByName('Lamplight/Skipped') || GmailApp.createLabel('Lamplight/Skipped');
  const allowed = (CONFIG.FORWARD_FROM || []).map(function (a) { return String(a).toLowerCase().trim(); });
  const props = PropertiesService.getScriptProperties();
  const firstRun = !props.getProperty('FWD_SEEN');
  const seen = JSON.parse(props.getProperty('FWD_SEEN') || '{}');
  const threads = GmailApp.search('to:' + plus + ' newer_than:14d', 0, 30);
  let added = 0, unsaved = false;
  // Saved after every email, so if Google stops a long run partway, the next run doesn't add those emails again.
  const saveSeen = function () { if (unsaved) { props.setProperty('FWD_SEEN', JSON.stringify(seen)); unsaved = false; } };

  threads.forEach(function (th) {
    // Baseline: when this version first runs, anything already labeled was handled by the older version.
    const wasHandled = firstRun && th.getLabels().some(function (l) { return /^Lamplight\/(Added|Skipped)$/.test(l.getName()); });
    th.getMessages().forEach(function (raw) {
      saveSeen();
      const id = raw.getId();
      if (seen[id]) return;
      if (String(raw.getTo() + ',' + raw.getCc()).toLowerCase().indexOf(plus) < 0) return;   // not one sent to +add
      seen[id] = Date.now(); unsaved = true;
      if (wasHandled) return;
      const from = (raw.getFrom().match(/<([^>]+)>/) || [null, raw.getFrom()])[1].toLowerCase().trim();
      if (allowed.length && allowed.indexOf(from) < 0) { th.addLabel(skipped); return; }   // not one of us: ignore quietly
      const msg = withInstructions_(raw);

      try {
        if (/^\s*((fwd?|fw|re)\s*:\s*)*bills?\b/i.test(msg.getSubject() || '')) {   // "Bill" first: it's a bill
          const b = billFromEmail_(msg);
          msg.reply(b.ok ? b.text : 'Lamplight couldn’t find a due date in that bill, so nothing was added.\n\n' +
            'Add it in the app under Bills, or forward it again with the details on the first line, like:\n   Bill Electric $142.18 Dec 3');
          th.addLabel(b.ok ? done : skipped);
          if (b.ok) added++;
          return;
        }
        const r = eventFromEmail_(msg);
        if (!r.ok) {
          msg.reply('Lamplight couldn’t find a date in that email, so nothing was added.\n\n' +
            'Add it in the Lamplight app, or forward it again with the date on the first line, like:\n' +
            '   ' + exampleName_() + ' dentist Dec 3 3:30pm');
          th.addLabel(skipped);
          return;
        }
        const token = makeUndo_(r.calendarId, r.eventId);
        const undo = (CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl()) + '?action=undo&t=' + token;
        msg.reply('Added to ' + r.calName + '’s calendar:\n\n   ' + (r.multi ? '' : r.title + '\n   ') + r.whenText + (r.location ? '\n   ' + r.location : '') +
          (r.read && r.read.length ? '\n\n(Read from: ' + r.read.join(', ') + ')' : '') +
          '\n\nWrong? Undo it here: ' + undo +
          (r.more ? '\n\nThis email mentions more than one date. Only the first was added; add the others in the app.' : ''));
        th.addLabel(done);
        added++;
      } catch (err) {
        th.addLabel(skipped);
        Logger.log('Could not add from "' + msg.getSubject() + '": ' + err);
      }
    });
    saveSeen();
  });

  const cutoff = Date.now() - 30 * 86400000;
  Object.keys(seen).forEach(function (k) { if (seen[k] < cutoff) delete seen[k]; });
  props.setProperty('FWD_SEEN', JSON.stringify(seen));
  if (added) clearDataCache_();
  return added;
}

const MONTH_IDX_ = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const DAY_IDX_ = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };

/* ---------- Where the instructions are: the subject, or the first line typed above the forwarded email ---------- */

/**
 * On a phone, editing a forward's subject is fiddly, so the instructions can go in either place:
 *   Subject:  "Bill Electric"   or   "Sam"
 *   Or the first line of the note you type above the forwarded email: "Bill Electric", "Sam dentist"
 * "Fwd:" and "Re:" are ignored wherever they appear. If both have instructions, the note wins.
 */
/** A real name from this family for the examples in replies. */
function exampleName_() {
  const st = CONFIG.PEOPLE.filter(function (p) { return p.role === 'student'; })[0];
  return (st || CONFIG.PEOPLE[0] || { name: 'Sam' }).name;
}

function withInstructions_(msg) {
  const strip = function (t) { return String(t || '').replace(/\b(fwd?|fw|re)\s*:\s*/gi, '').replace(/\s+/g, ' ').trim(); };
  const body = String(msg.getPlainBody() || '');
  const cut = body.search(/^\s*(-{2,}\s*forwarded message\s*-{2,}|begin forwarded message:|-{2,}\s*original message\s*-{2,}|from:\s)/im);
  const note = (cut > 0 ? body.slice(0, cut) : '').split(/\r?\n/).map(function (l) { return l.trim(); })
    .filter(function (l) { return l && !/^(sent from my|get outlook)/i.test(l); })[0] || '';
  const names = CONFIG.CALENDARS.map(function (c) { return c.name; }).filter(function (n) { return n && !/^(bills|holidays)$/i.test(n); });
  const isInstruction = function (t) {
    return /^bills?\b/i.test(t) || names.some(function (n) { return new RegExp('^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(t); });
  };
  const subj = strip(msg.getSubject());
  const use = note && isInstruction(note) && note.length <= 80 ? note : subj;
  return {
    getSubject: function () { return use; },
    getPlainBody: function () { return msg.getPlainBody(); },
    getAttachments: function (o) { return msg.getAttachments(o); },
    getFrom: function () { return msg.getFrom(); },
    reply: function (t) { return msg.reply(t); }
  };
}

/* ---------- Reading everything in a forwarded email: body, attachments, calendar invites ---------- */

const HEADER_LINE_ = /^\s*>?\s*(from|sent|date|to|cc|bcc|reply-to)\s*:/i;
function cleanLines_(text) {
  return String(text || '').split(/\r?\n/)
    .filter(function (l) { return !HEADER_LINE_.test(l) && !/^\s*on .{5,80} wrote:\s*$/i.test(l); })
    .join('\n');
}

/**
 * Text from up to three attachments, plus any calendar invites (.ics) found.
 * PDFs, images (photos of flyers, appointment cards) and Word files are turned into text by Google Drive's
 * built-in text recognition, inside your own account; the temporary copy is deleted right away.
 */
function readAttachments_(msg) {
  const out = { text: '', invites: [], read: [] };
  let atts = [];
  try { atts = msg.getAttachments({ includeInlineImages: false, includeAttachments: true }); } catch (e) { return out; }
  atts.slice(0, 3).forEach(function (a) {
    const type = String(a.getContentType() || '').toLowerCase(), name = String(a.getName() || '');
    if (a.getSize && a.getSize() > 10 * 1024 * 1024) return;
    try {
      if (type.indexOf('calendar') >= 0 || /\.ics$/i.test(name)) {
        out.invites = out.invites.concat(parseIcs_(a.getDataAsString()));
        out.read.push(name || 'invite');
      } else if (type.indexOf('text/plain') === 0 || /\.txt$/i.test(name)) {
        out.text += '\n' + a.getDataAsString(); out.read.push(name);
      } else if (type.indexOf('message/rfc822') === 0 || /\.eml$/i.test(name)) {
        const raw = a.getDataAsString();
        const bodyStart = raw.search(/\r?\n\r?\n/);
        const subj = (raw.match(/^subject:\s*(.+)$/im) || [])[1];
        out.text += '\n' + (subj ? 'Subject: ' + subj + '\n' : '') + (bodyStart > 0 ? raw.slice(bodyStart) : raw).replace(/<[^>]+>/g, ' ');
        out.read.push(name || 'attached email');
      } else if (type === 'application/pdf' || type.indexOf('image/') === 0 ||
                 /officedocument\.wordprocessingml|msword/.test(type) || /\.(pdf|jpe?g|png|gif|webp|heic|docx?)$/i.test(name)) {
        out.text += '\n' + ocrText_(a.copyBlob()); out.read.push(name || 'attachment');
      }
    } catch (err) {
      Logger.log('Could not read attachment ' + name + ': ' + err);
    }
  });
  return out;
}

function ocrText_(blob) {
  const file = Drive.Files.create({ name: 'Lamplight reading (temporary)', mimeType: MimeType.GOOGLE_DOCS }, blob, { ocrLanguage: 'en', fields: 'id' });
  try {
    // Read the text back through Drive (already allowed), so this needs no separate Google Docs permission.
    const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + file.id + '/export?mimeType=text/plain',
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Google couldn’t read that picture (' + res.getResponseCode() + ')');
    return res.getContentText();
  } finally {
    try { Drive.Files.remove(file.id); } catch (e) { try { DriveApp.getFileById(file.id).setTrashed(true); } catch (e2) {} }
  }
}

/** Calendar invites: the most reliable source when an email has one. */
function parseIcs_(ics) {
  const text = String(ics || '').replace(/\r?\n[ \t]/g, '');            // unfold long lines
  const events = [];
  (text.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || []).slice(0, 5).forEach(function (block) {
    const get = function (k) { const m = block.match(new RegExp('^' + k + '(?:;[^:]*)?:(.*)$', 'mi')); return m ? m[1].trim() : ''; };
    const unesc = function (v) { return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim(); };
    const toDate = function (v) {
      const m = String(v).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
      if (!m) return null;
      if (!m[4]) return { date: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
      return { date: m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), allDay: false };
    };
    const s0 = toDate(get('DTSTART')), e0 = toDate(get('DTEND'));
    if (!s0) return;
    events.push({ title: unesc(get('SUMMARY')) || 'Event', location: unesc(get('LOCATION')), start: s0.date, end: e0 ? e0.date : null, allDay: s0.allDay });
  });
  return events;
}

function eventFromEmail_(msg, dryRun) {
  // Who is it for? A calendar name at the start of the subject.
  let subject = String(msg.getSubject() || '').replace(/^\s*((fwd?|fw|re)\s*:\s*)+/i, '').trim();
  let target = null;
  CONFIG.CALENDARS.forEach(function (c, i) {
    if (target || !c.name || /^(bills|holidays)$/i.test(c.name)) return;
    const m = subject.match(new RegExp('^' + c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b[\\s:,\\-–—]*', 'i'));
    if (m) { target = { index: i, cfg: c }; subject = subject.slice(m[0].length).trim(); }
  });
  if (!target) {
    const i = CONFIG.CALENDARS.map(function (c) { return c.id; }).indexOf('primary');
    target = { index: i >= 0 ? i : 0, cfg: CONFIG.CALENDARS[i >= 0 ? i : 0] };
  }

  // The forwarded text and attachments, without the "From: / Sent: / Date:" header lines (their dates aren't the event).
  const att = readAttachments_(msg);
  const body = cleanLines_(String(msg.getPlainBody() || '') + '\n' + att.text);
  const originalSubject = ((String(msg.getPlainBody() || '') + '\n' + att.text).match(/^\s*>?\s*subject\s*:\s*(.+)$/im) || [])[1] || '';
  const cal0 = calOf_(target.cfg);

  // A calendar invite (.ics) is exact: use it, unless a date was typed in the subject.
  const futureInvites = att.invites.filter(function (v) { return v.start >= startOfToday_(); });
  if (futureInvites.length && !findWhen_(subject, true)) {
    if (!cal0) throw new Error('calendar not found: ' + target.cfg.name);
    const lines = [];
    let firstId = '';
    futureInvites.forEach(function (v, k) {
      const t = (futureInvites.length === 1 && subject.length > 2 ? subject : v.title);
      const title = t.charAt(0).toUpperCase() + t.slice(1);
      const opts = { location: v.location, description: 'Added by Lamplight from a calendar invite.' };
      if (!dryRun) {
        const ev = v.allDay ? cal0.createAllDayEvent(title, v.start, opts)
                            : cal0.createEvent(title, v.start, v.end && v.end > v.start ? v.end : new Date(v.start.getTime() + 3600000), opts);
        if (!firstId) firstId = ev.getId();
      }
      lines.push(title + ', ' + (v.allDay ? Utilities.formatDate(v.start, tz_(), 'EEEE, MMMM d') + ', all day'
        : Utilities.formatDate(v.start, tz_(), "EEEE, MMMM d 'at' h:mm a").replace(':00 ', ' ')) + (v.location ? ' (' + v.location + ')' : ''));
    });
    return { ok: true, calendarId: cal0.getId(), eventId: firstId, calName: target.cfg.name,
             title: lines.length === 1 ? lines[0].split(', ')[0] : lines.length + ' events', whenText: lines.join('\n   '), location: '', more: false,
             multi: lines.length > 1, read: att.read };
  }

  // The date: subject first (lets you type it), then the email itself.
  let when = findWhen_(subject, true);
  let more = false;
  if (when) subject = (subject.slice(0, when.start) + ' ' + subject.slice(when.end)).replace(/\s+/g, ' ').trim();
  else {
    const all = findAllWhen_(body);
    when = all[0] || null;
    more = all.length > 1 && all.some(function (w) { return ymd_(w.date) !== ymd_(all[0].date); });
  }
  if (!when) return { ok: false };

  let title = subject.replace(/^[\s:,\-–—]+|[\s:,\-–—]+$/g, '');
  if (title.length < 3) title = originalSubject.replace(/^\s*((fwd?|fw|re)\s*:\s*)+/i, '').trim();
  if (title.length < 3) {
    // No subject to go on: name it by what kind of thing it is, or by the first short line.
    const kind = body.match(/\b(appointment|checkup|check-up|cleaning|physical|meeting|reservation|booking|concert|recital|game|practice|tryouts?|party|banquet|conference|field trip|potluck|service|class|lesson|exam|test|surgery|procedure|haircut)\b/i);
    if (kind) title = kind[1];
    else title = ((body.split('\n').map(function (l) { return l.replace(/^subject\s*:\s*/i, '').trim(); }).filter(function (l) { return l.length > 3; })[0] || 'Event')
      .split(/[.!?]/)[0]).slice(0, 50);
  }
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const location = ((body.match(/^\s*(?:location|where|address|place)\s*:\s*(.+)$/im) || [])[1] || '').trim().slice(0, 200);
  const cal = calOf_(target.cfg);
  if (!cal) throw new Error('calendar not found: ' + target.cfg.name);
  const note = 'Added by Lamplight from an email' + (originalSubject ? ': ' + originalSubject.trim() : '') + '.';

  let ev, whenText;
  if (dryRun) {
    const s0 = new Date(when.date); if (when.h != null) s0.setHours(when.h, when.m || 0, 0, 0);
    return { ok: true, dry: true, calName: target.cfg.name, title: title, location: location, read: att.read, more: more,
             whenText: when.h == null ? Utilities.formatDate(when.date, tz_(), 'EEEE, MMMM d') + ', all day'
                                      : Utilities.formatDate(s0, tz_(), "EEEE, MMMM d 'at' h:mm a").replace(':00 ', ' ') };
  }
  if (when.h == null) {
    ev = cal.createAllDayEvent(title, when.date, { location: location, description: note });
    whenText = Utilities.formatDate(when.date, tz_(), 'EEEE, MMMM d') + ', all day';
  } else {
    const s0 = new Date(when.date); s0.setHours(when.h, when.m || 0, 0, 0);
    let e0;
    if (when.eh != null) { e0 = new Date(when.date); e0.setHours(when.eh, when.em || 0, 0, 0); if (e0 <= s0) e0 = new Date(s0.getTime() + 3600000); }
    else e0 = new Date(s0.getTime() + 3600000);
    ev = cal.createEvent(title, s0, e0, { location: location, description: note });
    whenText = Utilities.formatDate(s0, tz_(), "EEEE, MMMM d 'at' h:mm a").replace(':00 ', ' ');
  }
  return { ok: true, calendarId: cal.getId(), eventId: ev.getId(), calName: target.cfg.name, title: title, whenText: whenText, location: location, more: more, read: att.read };
}

/**
 * A forwarded bill: "Bill" (optionally the biller's name, amount and due date) in the subject.
 *   "Bill"                          → biller from the email's sender, amount and due date from the email
 *   "Bill Electric"                 → named Electric (matches the Electric bill already in Lamplight)
 *   "Bill Electric $142.18 Dec 3"   → everything from the subject
 * If the same biller already has an unpaid bill due within about two weeks (for example next month's,
 * created by "Repeats every month"), that bill's amount and due date are updated instead of adding a new one.
 */
function billFromEmail_(msg, dryRun) {
  const att = readAttachments_(msg);
  const raw = String(msg.getPlainBody() || '') + '\n' + att.text;
  let subject = String(msg.getSubject() || '').replace(/^\s*((fwd?|fw|re)\s*:\s*)+/i, '').replace(/^\s*bills?\b[\s:,\-–—]*/i, '').trim();
  const body = cleanLines_(raw);
  const origFrom = ((raw.match(/^\s*>?\s*from\s*:\s*(.+)$/im) || [])[1] || '').replace(/<[^>]*>/, '').replace(/["']/g, '').trim();
  const origSubject = ((raw.match(/^\s*>?\s*subject\s*:\s*(.+)$/im) || [])[1] || '').trim();
  const money = function (str) { return Math.round(Number(String(str).replace(/,/g, '')) * 100) / 100; };

  // Amount and date typed into the subject win.
  let amount = null, due = null;
  const sa = subject.match(/\$\s?([\d,]+(?:\.\d{2})?)/);
  if (sa) { amount = money(sa[1]); subject = subject.replace(sa[0], ' '); }
  const sw = findWhen_(subject, true);
  if (sw) { due = sw.date; subject = (subject.slice(0, sw.start) + ' ' + subject.slice(sw.end)); }
  let name = subject.replace(/\s+/g, ' ').replace(/^[\s:,\-–—]+|[\s:,\-–—]+$/g, '').trim();

  // Otherwise read them from the email.
  if (amount == null) {
    const prefer = ['total amount due', 'amount due', 'total due', 'balance due', 'new balance', 'statement balance', 'payment amount', 'amount of', 'total', 'minimum payment'];
    for (let i = 0; i < prefer.length && amount == null; i++) {
      const m = body.match(new RegExp(prefer[i] + '[^$\\n]{0,40}\\$\\s?([\\d,]+\\.\\d{2})', 'i'));
      if (m) amount = money(m[1]);
    }
    if (amount == null) { const m = body.match(/\$\s?([\d,]+\.\d{2})/); if (m) amount = money(m[1]); }
  }
  if (!due) {
    const reDue = /(payment due|due date|due on|due by|pay by|due)\b/gi;
    let m;
    while (!due && (m = reDue.exec(body))) {
      const w = findWhen_(body.slice(m.index, m.index + 90), false);
      if (w) due = w.date;
    }
    if (!due) { const w = findWhen_(body, false); if (w) due = w.date; }
  }
  if (!due) return { ok: false };
  const dueStr = ymd_(due);

  // Biller name: subject, else the original sender, else the original subject.
  const bills = rows_('Bills');
  if (!name) name = origFrom || origSubject || 'Bill';
  const known = bills.map(function (b) { return String(b.name); });
  const match = known.filter(function (k) {
    const a = k.toLowerCase(), b = name.toLowerCase();
    return a === b || (a.length > 3 && b.indexOf(a) >= 0) || (b.length > 3 && a.indexOf(b) >= 0);
  })[0];
  if (match) name = match;
  name = name.slice(0, 60);
  const autopay = /\b(auto\s?pay|automatic payment|automatically (?:be )?(?:paid|deducted|drafted))\b/i.test(body);

  // Update a matching unpaid bill near this date, or add a new one.
  const near = bills.filter(function (b) {
    return String(b.name).toLowerCase() === name.toLowerCase() && !bool_(b.paid) &&
      Math.abs(dateFromYmd_(ymdCell_(b.due)) - due) <= 15 * 86400000;
  })[0];
  const nice = Utilities.formatDate(due, tz_(), 'EEE, MMM d');
  const amt = amount == null ? 'amount not found (check it in the app)' : money_(amount);
  const from = att.read.length ? '\n(Read from: ' + att.read.join(', ') + ')' : '';
  if (dryRun) return { ok: true, dry: true, text: (near ? 'Would update ' : 'Would add ') + name + ', ' + amt + ', due ' + nice + (autopay ? ', autopay' : '') + from };
  if (near) {
    const ch = { due: dueStr };
    if (amount != null) ch.amount = String(amount);
    if (!near.payOn || ymdCell_(near.payOn) === ymdCell_(near.due)) ch.payOn = dueStr;
    if (budgetOn_()) budgetChange_(function (st) { budgetEdit_(st, near.id, ch); });
    else update_('Bills', near._row, ch);
    if (near.eventId) { removeBillEvent_(near.eventId); update_('Bills', near._row, { eventId: mirrorBill_(Object.assign({}, near, ch)) }); }
    return { ok: true, text: 'Updated the ' + name + ' bill: ' + amt + ', due ' + nice + '.' + from +
      (near.amount !== '' && amount != null && Number(near.amount) !== amount ? '\n(It was ' + money_(Number(near.amount)) + '.)' : '') };
  }
  const last = bills.filter(function (b) { return String(b.name).toLowerCase() === name.toLowerCase(); })
    .sort(function (a, b) { return ymdCell_(b.due) < ymdCell_(a.due) ? -1 : 1; })[0];
  addBill_({ name: name, amount: amount, due: dueStr, payOn: dueStr,
             grace: last ? last.grace : 0, autopay: last ? bool_(last.autopay) : autopay, repeats: last ? bool_(last.repeats) : false, every: last ? everyOf_(last) : '' }, 'email');
  return { ok: true, text: 'Added a bill: ' + name + ', ' + amt + ', due ' + nice + '.' + from +
    (last ? '' : '\nIt’s new to Lamplight, so set its grace period and whether it repeats in the app (Bills, tap the bill).') +
    (autopay && !last ? '\nThe email mentions autopay, so it’s marked autopay.' : '') };
}

function findAllWhen_(text) {
  const out = []; let rest = text, offset = 0, guard = 0;
  while (guard++ < 12) {
    const w = findWhen_(rest, false);
    if (!w) break;
    out.push(w);
    rest = rest.slice(w.end); offset += w.end;
  }
  return out;
}

/** The first future date in the text, with a nearby time if there is one. Weekday words count only in subjects. */
function findWhen_(text, allowWeekday) {
  const today = startOfToday_(), limit = new Date(today.getTime() + 400 * 86400000);
  const cands = [];
  let m;
  const reMon = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/gi;
  while ((m = reMon.exec(text))) cands.push({ y: m[3] ? +m[3] : null, mo: MONTH_IDX_[m[1].toLowerCase()], d: +m[2], start: m.index, end: m.index + m[0].length });
  const reDayMon = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?\b/gi;   // 8 December 2026
  while ((m = reDayMon.exec(text))) cands.push({ y: m[3] ? +m[3] : null, mo: MONTH_IDX_[m[2].toLowerCase()], d: +m[1], start: m.index, end: m.index + m[0].length });
  const reIso = /\b(\d{4})-(\d{2})-(\d{2})\b/g;                                                              // 2026-12-08
  while ((m = reIso.exec(text))) cands.push({ y: +m[1], mo: +m[2] - 1, d: +m[3], start: m.index, end: m.index + m[0].length });
  const reNum = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
  while ((m = reNum.exec(text))) {
    let y = m[3] ? +m[3] : null; if (y && y < 100) y += 2000;
    cands.push({ y: y, mo: +m[1] - 1, d: +m[2], start: m.index, end: m.index + m[0].length });
  }
  const reRel = /\b(today|tonight|tomorrow)\b/gi;
  while ((m = reRel.exec(text))) {
    const d = new Date(today); if (/tomorrow/i.test(m[1])) d.setDate(d.getDate() + 1);
    cands.push({ y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(), start: m.index, end: m.index + m[0].length, evening: /tonight/i.test(m[1]) });
  }
  if (allowWeekday) {
    const reDay = /\b(?:next\s+)?(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)[a-z]*\b/gi;
    while ((m = reDay.exec(text))) {
      const want = DAY_IDX_[m[1].toLowerCase()]; if (want == null) continue;
      const d = new Date(today); d.setDate(d.getDate() + (((want - d.getDay() + 7) % 7) || 7));
      cands.push({ y: d.getFullYear(), mo: d.getMonth(), d: d.getDate(), start: m.index, end: m.index + m[0].length });
    }
  }
  cands.sort(function (a, b) { return a.start - b.start; });
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (c.mo < 0 || c.mo > 11 || c.d < 1 || c.d > 31) continue;
    let date = new Date(c.y || today.getFullYear(), c.mo, c.d);
    if (date.getMonth() !== c.mo) continue;
    if (!c.y && date < today) date = new Date(today.getFullYear() + 1, c.mo, c.d);
    if (date < today || date > limit) continue;
    // a time near the date (before or after)
    const winStart = Math.max(0, c.start - 60), win = text.slice(winStart, c.end + 120);
    const t = findTime_(win);
    const out = { date: date, start: c.start, end: c.end };
    if (t) {
      out.h = t.h; out.m = t.m; out.eh = t.eh; out.em = t.em;
      const absStart = winStart + t.start, absEnd = winStart + t.end;
      out.start = Math.min(out.start, absStart); out.end = Math.max(out.end, absEnd);
    }
    return out;
  }
  return null;
}

function findTime_(s) {
  const ampm = function (h, p) { p = (p || '').toLowerCase().replace(/\./g, ''); if (p === 'pm' && h < 12) h += 12; if (p === 'am' && h === 12) h = 0; return h; };
  let m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/i);
  if (m) {
    const p2 = m[6], p1 = m[3] || p2;
    return { h: ampm(+m[1], p1), m: +(m[2] || 0), eh: ampm(+m[4], p2), em: +(m[5] || 0), start: m.index, end: m.index + m[0].length };
  }
  m = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/i);
  if (m) return { h: ampm(+m[1], m[3]), m: +(m[2] || 0), start: m.index, end: m.index + m[0].length };
  m = s.match(/\bnoon\b/i);
  if (m) return { h: 12, m: 0, start: m.index, end: m.index + m[0].length };
  m = s.match(/\bat\s+(\d{1,2}):(\d{2})\b/i);                              // "at 15:30", or "at 3:30" (1 to 6 read as afternoon)
  if (m) { let h = +m[1]; if (h >= 1 && h <= 6) h += 12; return { h: h, m: +m[2], start: m.index, end: m.index + m[0].length }; }
  return null;
}

function makeUndo_(calendarId, eventId) {
  const props = PropertiesService.getScriptProperties();
  const map = JSON.parse(props.getProperty('UNDO') || '{}');
  const t = Utilities.getUuid().replace(/-/g, '');
  map[t] = { c: calendarId, e: eventId, at: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > 150) keys.sort(function (a, b) { return map[a].at - map[b].at; }).slice(0, keys.length - 150).forEach(function (k) { delete map[k]; });
  props.setProperty('UNDO', JSON.stringify(map));
  return t;
}
function undoAdd_(t) {
  const props = PropertiesService.getScriptProperties();
  const map = JSON.parse(props.getProperty('UNDO') || '{}');
  const page = function (msg) { return ContentService.createTextOutput(msg); };   // plain text: an HtmlService page could call this script
  const u = t && map[t];
  if (!u) return page('That event was already removed, or the link is too old.');
  try { const ev = CalendarApp.getCalendarById(u.c).getEventById(u.e); if (ev) ev.deleteEvent(); } catch (e) {}
  delete map[t]; props.setProperty('UNDO', JSON.stringify(map));
  CacheService.getScriptCache().remove('board');
  return page('Removed. It’s off the calendar now.');
}

/** Every 15 minutes: send reminders that were held for quiet hours. */
function sendPending() {
  const props = PropertiesService.getScriptProperties();
  if (!JSON.parse(props.getProperty('PENDING') || '[]').length) return;
  // Take the due ones off the list under the lock (a phone may be adding one right now), then send them.
  const due = [];
  withLock_(30000, function () {
    const q = JSON.parse(props.getProperty('PENDING') || '[]'), now = Date.now(), keep = [];
    q.forEach(function (n) { (n.at > now ? keep : due).push(n); });
    if (due.length) props.setProperty('PENDING', JSON.stringify(keep));
  });
  due.forEach(function (n) { if (n.topic) notifyTopic_(n.topic, n.title, n.body, 'books'); else notify_(n.title, n.body); });
}

/** Early each morning: autopay bills that came due are marked paid, repeating bills roll to next month,
 *  and new birthdays and anniversaries are made to repeat every year. */
function dailyJobs() {
  const today = ymd_(new Date());
  withLock_(120000, function () {
    rows_('Bills').forEach(function (b) {
      if (!bool_(b.paid) && bool_(b.autopay) && ymdCell_(b.due) < today && !(budgetOn_() && b.amount === '')) setBillPaid_(b.id, true);   // the budget needs an amount first
    });
    saveTimers_(getTimers_());
  });
  clearDataCache_();
  try { makeCelebrationsYearly(); } catch (e) { Logger.log('Yearly check skipped: ' + e); }
}

/** 7 pm: one quiet nudge to the student about tomorrow's homework. */
function eveningHomework() {
  if (!CONFIG.EVENING_HOMEWORK_REMINDER) return;
  const tomorrow = ymd_(new Date(Date.now() + 86400000));
  const due = rows_('Homework').filter(function (h) { return !bool_(h.done) && ymdCell_(h.due) === tomorrow; });
  kids_().forEach(function (kid) {
    const mine = due.filter(function (h) { return kidOf_(h) === kid; });
    if (!mine.length) return;
    notifyTopic_(topicFor_(kid), mine.length === 1 ? '1 thing due tomorrow' : mine.length + ' things due tomorrow',
      mine.map(function (h) { return h.title; }).join(', '), 'books');
  });
}

function installTriggers_() {
  const names = ['sendPending', 'dailyJobs', 'eveningHomework', 'billAlerts', 'routeFamilyEvents', 'processForwards', 'morningSummary', 'checkReminders'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (names.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendPending').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('dailyJobs').timeBased().atHour(5).everyDays(1).create();
  ScriptApp.newTrigger('eveningHomework').timeBased().atHour(19).everyDays(1).create();
  ScriptApp.newTrigger('billAlerts').timeBased().atHour(7).everyDays(1).create();
  ScriptApp.newTrigger('morningSummary').timeBased().atHour(7).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('checkReminders').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('routeFamilyEvents').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('processForwards').timeBased().everyMinutes(10).create();
}

/* ======================================================================
   Sheet helpers
   ====================================================================== */

const SHEETS = {
  Bills: ['id', 'name', 'amount', 'due', 'autopay', 'repeats', 'paid', 'source', 'paidOn', 'eventId', 'created', 'payOn', 'grace', 'every'],
  BillEvents: ['id', 'sig', 'eventId'],                          // only used with the shared budget
  Homework: ['id', 'cls', 'title', 'due', 'done', 'missing', 'source', 'created', 'reminders', 'kid'],
  Classes: ['id', 'name', 'color', 'kid'],
  Recipes: ['id', 'title', 'time', 'serves', 'tags', 'ingredients', 'steps', 'video', 'source', 'by', 'created'],
  Meals: ['date', 'title', 'recipeId', 'by', 'meal'],
  Stars: ['id', 'who', 'chore', 'day', 'status', 'stars', 'taskId', 'created', 'decided', 'by'],
  Notes: ['id', 'text', 'by', 'created', 'pinned', 'gone'],
  Rewards: ['id', 'title', 'stars', 'kind', 'kid', 'gone', 'mystery']
};
let SS_ = null;                                                  // opened once per request or job
function ss_() {
  if (SS_) return SS_;
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return (SS_ = SpreadsheetApp.openById(id));
}
function sheet_(name) {
  let sh = ss_().getSheetByName(name);
  const want = SHEETS[name];
  if (!sh && want) {                                           // a sheet added in a newer version: create it
    sh = ss_().insertSheet(name);
    sh.appendRow(want); sh.setFrozenRows(1); sh.getRange('A:Z').setNumberFormat('@');
  }
  if (sh && want && sh.getLastColumn() < want.length) {       // adds columns that newer versions use
    const have = sh.getLastColumn();
    sh.getRange(1, have + 1, 1, want.length - have).setValues([want.slice(have)]);
  }
  return sh;
}
function rows_(name) {
  if (name === 'Bills' && budgetOn_()) return budgetView_().bills;
  const v = sheet_(name).getDataRange().getValues();
  const head = v.shift() || [];
  return v.map(function (r, i) {                              // numbered before blank rows are skipped, so _row is the real row
    const o = { _row: i + 2 }; head.forEach(function (h, j) { o[h] = r[j]; }); return o;
  }).filter(function (o, i) { return v[i][0] !== ''; });
}
function find_(name, id) { return rows_(name).filter(function (r) { return String(r.id) === String(id); })[0] || null; }
function append_(name, obj) {
  sheet_(name).appendRow(SHEETS[name].map(function (h) { return obj[h] === undefined ? '' : obj[h]; }));
}
function update_(name, row, changes) {
  const sh = sheet_(name), head = SHEETS[name];
  const cur = sh.getRange(row, 1, 1, head.length).getValues()[0];
  sh.getRange(row, 1, 1, head.length).setValues([head.map(function (h, j) { return h in changes ? changes[h] : cur[j]; })]);
}

/* ======================================================================
   Small helpers
   ====================================================================== */

function tz_() { return Session.getScriptTimeZone(); }
function ymd_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-MM-dd'); }
function ymdCell_(v) { return v instanceof Date ? ymd_(v) : String(v || '').slice(0, 10); }
function ymdOk_(s) { s = String(s || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
function dateFromYmd_(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function niceDue_(s) {
  const d = dateFromYmd_(s), diff = Math.round((d - startOfToday_()) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return Utilities.formatDate(d, tz_(), 'EEE, MMM d');
}
function startOfToday_() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function nowIso_() { return new Date().toISOString(); }
// IDs start with a letter so Google Sheets never mistakes one for a number (like "12e45678").
function id_() { return 'x' + Utilities.getUuid().replace(/-/g, '').slice(0, 9); }
function bool_(v) { return v === true || String(v).toLowerCase() === 'true'; }
function clean_(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function ensureCalendar_(name) {
  return CalendarApp.getCalendarsByName(name)[0] || CalendarApp.createCalendar(name);
}

/* ======================================================================
   Run these from the editor
   ====================================================================== */

/**
 * One-time setup. Safe to run again: it keeps existing keys, sheets and folders.
 * Creates: the data sheet, the Bills and Countdowns calendars, the photo folder (shared view-only
 * by link so the tablet can show it), a key for the board and each person, the ntfy topic, and triggers.
 */
function setup() {
  const props = PropertiesService.getScriptProperties(), isNew = !Object.keys(keys_()).length;

  // Data sheet
  let ssId = props.getProperty('SHEET_ID'), ss;
  try { ss = ssId ? SpreadsheetApp.openById(ssId) : null; } catch (e) { ss = null; }
  if (!ss) {
    let bound = null; try { bound = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
    ss = bound || SpreadsheetApp.create(CONFIG.DATA_SHEET_NAME);    // a family that copied the Lamplight Sheet keeps its data in that Sheet
    props.setProperty('SHEET_ID', ss.getId());
  }
  Object.keys(SHEETS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
      sh.getRange('A:Z').setNumberFormat('@');   // keep dates and amounts as plain text
    }
  });
  const blank = ss.getSheetByName('Sheet1');
  if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);   // only an empty one

  try { ensureStaples_(); } catch (e) { Logger.log('Staples list not created (is the Tasks service on?): ' + e); }

  // Calendars and photo folder
  ensureCalendar_(CONFIG.BILLS_CALENDAR_NAME);
  ensureCalendar_(CONFIG.COUNTDOWN_CALENDAR_NAME);
  CONFIG.CALENDARS.forEach(function (c) { if (!c.id && c.name) ensureCalendar_(c.name); });   // one per person, by name
  const folder = photoFolder_();
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  // Keys: one for the board, one per person
  const keys = keys_();
  const haveName = function (n) { return Object.keys(keys).some(function (k) { return keys[k].name === n; }); };
  if (!haveName('Board')) keys[makeKey_()] = { name: 'Board', role: 'board' };
  CONFIG.PEOPLE.forEach(function (p) { if (!haveName(p.name)) keys[makeKey_()] = { name: p.name, role: p.role }; });
  props.setProperty('KEYS', JSON.stringify(keys));

  // Private ntfy topic for the student's reminders
  if (!props.getProperty('NTFY_TOPIC')) props.setProperty('NTFY_TOPIC', 'lamplight-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  if (!props.getProperty('NTFY_BILLS')) props.setProperty('NTFY_BILLS', 'lamplight-bills-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20));

  installTriggers_();

  // A new family starts with the full budget. If this fails, the setup page and the phone's Bills page still offer it.
  if (isNew && CONFIG.BUDGET !== false) { try { budgetLink_(); } catch (e) { Logger.log('Budget not turned on yet: ' + e); } }

  Logger.log('Setup finished.');
  Logger.log('Data sheet: ' + ss.getUrl());
  Logger.log('Photo folder: ' + folder.getUrl());
  listMyCalendars();
  Logger.log('Next: Deploy > New deployment > Web app (Execute as Me, access Anyone), then run printLinks().');
}

/** After deploying, prints the board link, each person's phone link, and the ntfy topic. */
function printLinks() {
  const exec = CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl();
  if (!exec) { Logger.log('Deploy the web app first (Deploy > New deployment > Web app).'); return; }
  if (!/\/exec$/.test(exec)) {
    Logger.log('This address ends in /dev, which only works for you while signed in:\n' + exec +
      '\nGo to Deploy > Manage deployments, copy the Web app URL that ends in /exec, paste it into CONFIG.WEB_APP_URL, save, and run printLinks again.');
    return;
  }
  const keys = keys_(), q = function (k) { return '?api=' + encodeURIComponent(exec) + '&key=' + k; };
  Object.keys(keys).forEach(function (k) {
    const who = keys[k];
    if (who.role === 'board') Logger.log('BOARD (tablet / Fully Kiosk start URL):\n' + CONFIG.SITE_URL + q(k));
    else Logger.log(who.name.toUpperCase() + ' (open once on their phone, then Add to Home screen):\n' + CONFIG.SITE_URL + 'phone.html' + q(k));
  });
  CONFIG.PEOPLE.forEach(function (p) {
    Logger.log('NTFY topic for ' + p.name + '\'s phone (ntfy app > + > subscribe): ' + topicFor_(p.name));
  });
  Logger.log('NTFY topic for bill alerts on the parents\' phones: ' + PropertiesService.getScriptProperties().getProperty('NTFY_BILLS'));
}

/** Lost phone? Put the person's name here and run it. Their old link stops working; printLinks() shows the new one. */
function newKeyFor() {
  const NAME = 'Sam';     // ← change to the person who needs a new link
  const keys = keys_();
  Object.keys(keys).forEach(function (k) { if (keys[k].name === NAME) delete keys[k]; });
  const person = CONFIG.PEOPLE.filter(function (p) { return p.name === NAME; })[0] || (NAME === 'Board' ? { name: 'Board', role: 'board' } : null);
  if (!person) { Logger.log('No one named ' + NAME + ' in CONFIG.PEOPLE.'); return; }
  keys[makeKey_()] = { name: person.name, role: person.role };
  PropertiesService.getScriptProperties().setProperty('KEYS', JSON.stringify(keys));
  Logger.log('New key made for ' + NAME + '. Run printLinks() to see the new link.');
}

/** Sends a test notification to the student's phone. */
function testNotification() { notify_('From Lamplight', 'If you can read this, reminders are working.'); }

/** Prints every calendar this account can see, with the ID to paste into CONFIG.CALENDARS. */
function listMyCalendars() {
  CalendarApp.getAllCalendars().forEach(function (cal) {
    Logger.log(cal.getName() + '  →  ' + cal.getId() + '  (' + cal.getColor() + ')');
  });
}

/**
 * Testing: shows what Lamplight would do with the last 10 emails sent to the +add address,
 * including ones already handled. Adds nothing, replies to no one.
 */
function previewForwards() {
  const plus = Session.getEffectiveUser().getEmail().replace('@', '+add@');
  const threads = GmailApp.search('to:' + plus + ' newer_than:30d', 0, 10);
  if (!threads.length) { Logger.log('No emails sent to ' + plus + ' in the last 30 days.'); return; }
  threads.forEach(function (th) {
    const msg = withInstructions_(th.getMessages().pop());
    let line;
    try {
      if (/^\s*((fwd?|fw|re)\s*:\s*)*bills?\b/i.test(msg.getSubject() || '')) {
        const b = billFromEmail_(msg, true);
        line = b.ok ? b.text : 'BILL: no due date found';
      } else {
        const r = eventFromEmail_(msg, true);
        line = r.ok ? r.calName + ': ' + r.title + ', ' + r.whenText + (r.location ? ' (' + r.location + ')' : '') +
          (r.read && r.read.length ? '  [read ' + r.read.join(', ') + ']' : '') + (r.more ? '  [more dates in the email]' : '')
          : 'NO DATE FOUND';
      }
    } catch (err) { line = 'ERROR: ' + err; }
    Logger.log('"' + msg.getSubject() + '"  →  ' + line);
  });
}

/**
 * If the phone or board ever shows "You do not have permission to call ...", run this once in the editor
 * and approve, then deploy a New version. It touches every Google service Lamplight uses so Google asks for all of them.
 */
function authorize() {
  CalendarApp.getDefaultCalendar(); GmailApp.getUserLabels(); DriveApp.getRootFolder(); SpreadsheetApp.getActive;
  Tasks.Tasklists.list({ maxResults: 1 }); UrlFetchApp.getRequest('https://www.google.com');
  ScriptApp.getOAuthToken(); Session.getEffectiveUser().getEmail();
  Logger.log('All set. Now deploy a New version.');
}

/** Run once after pasting a new version of this file, so new scheduled jobs are switched on. */
function updateTriggers() { installTriggers_(); Logger.log('Scheduled jobs are up to date.'); }

/** Builds everything fresh and prints a summary. Run it after changing CONFIG. */
function testBoard() {
  const d = boardData_(true);
  Logger.log('Calendars: ' + d.calendars.map(function (c) { return c.name + (c.missing ? ' (NOT FOUND)' : ''); }).join(', '));
  Logger.log('Events in the next ' + CONFIG.DAYS_AHEAD + ' days: ' + d.events.length + '   Countdowns: ' + d.countdowns.length);
  Logger.log('Bills: ' + d.bills.length + '   Homework items: ' + d.homework.items.length);
  try { Logger.log('Lists: ' + getLists_().map(function (l) { return l.title + ' (' + l.items.length + ')'; }).join(', ')); }
  catch (e) { Logger.log('Lists: add the "Google Tasks API" service (Services +).'); }
  Logger.log('Photos: ' + getPhotos_().length);
}

/** Forces the board to pull fresh calendar and photo data on its next refresh. */
function clearCache() { CacheService.getScriptCache().removeAll(['board', 'photos']); }

/* ======================================================================
   Family setup (no code editing)
   1. Paste Code.gs and appsscript.json into a script in the family's own Google account.
   2. Deploy > New deployment > Web app, and open the web app address: it is the setup page.
      (A copied Lamplight Sheet can open the same page from its Lamplight menu.)
   3. It asks who's in the family and which calendars to use, builds everything, and shows each link.
   Everything they choose is saved in Script Properties (CONFIG_JSON), so this file never needs editing.

   The page can be opened by its plain address only until setup is finished. After that it needs its own
   private link (SETUP_KEY). Run setupLink() to see it. Every function the page calls checks that key.
   ====================================================================== */

const PERSON_COLORS = ['#2C66D4', '#C43C6E', '#7A4CD0', '#D0481F', '#1E8A9A', '#8A6D1E', '#5B8C2A', '#B0457A', '#3D7DB8', '#9A4FB0'];
const RESERVED_NAMES = /^(family|bills|holidays|board|countdowns|church|birthdays|everyone|anyone)$/i;

function setupKey_() {
  let k = props_().getProperty('SETUP_KEY');
  if (!k) { k = makeKey_(); props_().setProperty('SETUP_KEY', k); }
  return k;
}
function setupOk_(t) { if (!t || t !== props_().getProperty('SETUP_KEY')) throw new Error('This setup page is out of date. Open the setup link again.'); }

/** The web app address with no key. Plain text for everyone else: a page made with HtmlService could call this script. */
function setupPage_(t) {
  const p = props_(), fresh = !p.getProperty('KEYS') || (p.getProperty('SETUP_KEY') && p.getProperty('SETUP_OPEN'));
  if (fresh) p.setProperty('SETUP_OPEN', '1');
  if (!fresh && (!t || t !== p.getProperty('SETUP_KEY'))) {
    return ContentService.createTextOutput('Lamplight is already set up here.\n\nTo add people or see the links again, use the setup link from your "Your Lamplight links" email, or run setupLink in the script editor.');
  }
  return HtmlService.createHtmlOutput(setupHtml_(fresh ? 'setup' : 'links')).setTitle('Set up Lamplight').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
/** Prints the private link to the setup page, to add people or see everyone's links again. */
function setupLink() {
  const u = execUrl_();
  Logger.log(u ? 'Your setup page (keep it private):\n' + u + '?setup=' + setupKey_() : 'Deploy the web app first (Deploy > New deployment > Web app).');
}

/** Adds the Lamplight menu when the Sheet opens. */
function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('Lamplight')
      .addItem('Set up my family', 'lamplightSetup')
      .addItem('Show our links', 'lamplightLinks')
      .addSeparator()
      .addItem('Add or change people', 'lamplightSetup')
      .addToUi();
  } catch (e) { /* not opened from a Sheet */ }
}
function lamplightSetup() {
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(setupHtml_('setup')).setWidth(620).setHeight(640), 'Set up Lamplight');
}
function lamplightLinks() {
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(setupHtml_('links')).setWidth(620).setHeight(640), 'Lamplight links');
}

/** What the page starts with: the family as saved so far. */
function getSetupState(t) {
  setupOk_(t);
  const saved = JSON.parse(props_().getProperty('CONFIG_JSON') || 'null');
  const calId = function (name) { const c = saved.CALENDARS.filter(function (x) { return x.name === name; })[0]; return c && c.id !== 'primary' ? c.id || '' : ''; };
  return {
    configured: !!saved,
    people: saved ? saved.PEOPLE.map(function (p) { return { name: p.name, role: p.role === 'parent' ? 'parent' : 'child', cal: calId(p.name) }; }) : [],
    church: saved ? saved.CALENDARS.some(function (c) { return /^church$/i.test(c.name); }) : false,
    forward: saved ? (saved.FORWARD_FROM || []).join('\n') : '',
    exec: execUrl_(), tz: tz_(), budget: budgetOn_(),
    account: Session.getEffectiveUser().getEmail()
  };
}

/** Calendars someone could use as theirs: anything this account can see that Lamplight didn't make itself. */
function setupCalendars(t) {
  setupOk_(t);
  const own = CalendarApp.getDefaultCalendar().getId(), made = {};
  CONFIG.PEOPLE.forEach(function (p) { made[p.name.toLowerCase()] = true; });
  return CalendarApp.getAllCalendars().filter(function (c) {
    const n = c.getName();
    return c.getId() !== own && !/#(holiday|contacts|weeknum)@/.test(c.getId()) && !RESERVED_NAMES.test(n) && !(c.isOwnedByMe() && made[n.toLowerCase()]);
  }).map(function (c) { return { id: c.getId(), name: c.getName() }; });
}
/** Finds a calendar someone shared with this account, by their Google address, and checks that Lamplight can add to it. */
function findSharedCalendar(email, t) {
  setupOk_(t);
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter their full Google address, like name@gmail.com.');
  const me = Session.getEffectiveUser().getEmail();
  if (email === me.toLowerCase()) throw new Error('That’s the family account itself. Its calendar is already on the board as Family.');
  let cal = null;
  try { cal = CalendarApp.getCalendarById(email) || CalendarApp.subscribeToCalendar(email); } catch (e) {}
  if (!cal) throw new Error('It isn’t shared with ' + me + ' yet. Follow the steps above, wait a minute, and try again.');
  try { cal.createAllDayEvent('Lamplight setup check', new Date(2001, 0, 1)).deleteEvent(); }
  catch (e) { throw new Error('It’s shared, but only for viewing. Change it to “Make changes to events” and try again.'); }
  const name = cal.getName();
  return { id: cal.getId(), name: name === email ? email : name + ' (' + email + ')' };
}

/** Saves the family and builds everything (safe to run again to add or rename people). */
function saveFamilySetup(form, t) {
  setupOk_(t);
  const seen = {}, used = {};
  const people = (form.people || []).map(function (p) {
    return { name: clean_(p.name, 30).replace(/[^\w .'’-]/g, '').trim(), role: p.role === 'parent' ? 'parent' : 'student', cal: p.cal };
  }).filter(function (p) { return p.name; });
  if (!people.length) throw new Error('Add at least one person.');
  if (!people.some(function (p) { return p.role === 'parent'; })) throw new Error('Mark at least one person as a parent.');
  people.forEach(function (p) {
    if (RESERVED_NAMES.test(p.name)) throw new Error('“' + p.name + '” is used by Lamplight itself. Try a name like Mom, Dad, or a first name.');
    if (seen[p.name.toLowerCase()]) throw new Error('Two people are named ' + p.name + '. Give each person a different name.');
    seen[p.name.toLowerCase()] = true;
  });

  const props = props_();
  const old = JSON.parse(props.getProperty('CONFIG_JSON') || 'null');
  const had = function (name) { return (old && old.CALENDARS.filter(function (c) { return c.name === name; })[0]) || null; };
  const mine = people.map(function (p, i) {              // a person's color and calendar are kept when the family is changed later
    const o = had(p.name), id = p.cal === undefined ? (o ? o.id || '' : '') : String(p.cal || '');
    if (id && id !== 'primary') {
      if (used[id]) throw new Error(p.name + ' and ' + used[id] + ' have the same calendar picked. Give each person their own.');
      used[id] = p.name;
      if (!CalendarApp.getCalendarById(id)) throw new Error(p.name + '’s calendar can’t be opened anymore. Pick it again.');
    }
    return { id: id, name: p.name, color: o ? o.color : PERSON_COLORS[i % PERSON_COLORS.length] };
  });
  let rest = [{ id: 'primary', name: 'Family', color: '#178A62' }, { id: '', name: 'Bills', color: '#0F8A9A' }, { id: 'en.usa#holiday@group.v.calendar.google.com', name: 'Holidays', color: '#5B6B7C' }];
  if (old) {                                             // calendars that aren't a person's stay exactly as they were
    const was = {}; old.PEOPLE.forEach(function (p) { was[p.name.toLowerCase()] = true; });
    rest = old.CALENDARS.filter(function (c) { return !was[c.name.toLowerCase()] && !seen[c.name.toLowerCase()]; });
  }
  const church = rest.some(function (c) { return /^church$/i.test(c.name); });
  if (church && !form.church) rest = rest.filter(function (c) { return !/^church$/i.test(c.name); });
  if (!church && form.church) rest.splice(1, 0, { id: '', name: 'Church', color: '#A8670F' });
  const forward = String(form.forward || '').split(/[\s,;]+/).map(function (x) { return x.trim().toLowerCase(); })
    .filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); }).slice(0, 20);

  const cfg = old || {};
  cfg.PEOPLE = people.map(function (p) { return { name: p.name, role: p.role }; }); cfg.CALENDARS = mine.concat(rest); cfg.FORWARD_FROM = forward;
  props.setProperty('CONFIG_JSON', JSON.stringify(cfg));
  Object.keys(cfg).forEach(function (k) { CONFIG[k] = cfg[k]; });

  // People taken off the list lose their link; everyone else keeps theirs.
  const keys = keys_();
  Object.keys(keys).forEach(function (k) { if (keys[k].role !== 'board' && !seen[keys[k].name.toLowerCase()]) delete keys[k]; });
  Object.keys(keys).forEach(function (k) {                // a changed role (child → parent) takes effect on their link
    const p = people.filter(function (x) { return x.name.toLowerCase() === keys[k].name.toLowerCase(); })[0];
    if (p) keys[k].role = p.role;
  });
  props.setProperty('KEYS', JSON.stringify(keys));

  setup();                                                 // sheets, calendars, photo folder, keys, triggers
  clearDataCache_();
  return getSetupState(t);
}

/** The deployed web app address. Returns the links. */
function finishSetup(url, t) {
  setupOk_(t);
  url = String(url || '').trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) throw new Error('That isn’t the web app address. It starts with https://script.google.com and ends with /exec.');
  const cfg = JSON.parse(props_().getProperty('CONFIG_JSON') || '{}');
  cfg.WEB_APP_URL = url; CONFIG.WEB_APP_URL = url;
  props_().setProperty('CONFIG_JSON', JSON.stringify(cfg));
  return familyLinks(t);
}
/** The links work, so from now on the setup page needs its private link. */
function closeSetup(t) { setupOk_(t); props_().deleteProperty('SETUP_OPEN'); }

function setupBudget(t) {
  setupOk_(t);
  if (!withLock_(20000, budgetLink_)) throw new Error('Lamplight is busy for a moment. Try again.');
  clearDataCache_();
}

function execUrl_() {
  const u = CONFIG.WEB_APP_URL || (function () { try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; } })();
  return /\/exec$/.test(u) ? u : '';
}

/** The board's link, each person's phone link, and their notification topic. */
function familyLinks(t) {
  setupOk_(t);
  const exec = execUrl_();
  if (!exec) return { ok: false, needDeploy: true };
  const keys = keys_(), q = function (k) { return '?api=' + encodeURIComponent(exec) + '&key=' + k; };
  const out = { ok: true, exec: exec, board: '', people: [], bills: props_().getProperty('NTFY_BILLS') || '', setup: exec + '?setup=' + setupKey_(), budget: budgetOn_() };
  Object.keys(keys).forEach(function (k) {
    const who = keys[k];
    if (who.role === 'board') { out.board = CONFIG.SITE_URL + q(k); out.check = exec + '?action=ping&key=' + k; }
    else out.people.push({ name: who.name, role: who.role, link: CONFIG.SITE_URL + 'phone.html' + q(k), topic: topicFor_(who.name) });
  });
  const order = CONFIG.PEOPLE.map(function (p) { return p.name; });
  out.people.sort(function (a, b) { return order.indexOf(a.name) - order.indexOf(b.name); });
  return out;
}

/** Emails the links to this family account, so they're easy to open on each phone. */
function emailFamilyLinks(t) {
  const L = familyLinks(t);
  if (!L.ok) throw new Error('Deploy first, then try again.');
  const me = Session.getEffectiveUser().getEmail();
  const body = ['Your Lamplight links. Each link is like a key: send each person only their own.', '',
    'KITCHEN BOARD (open on the tablet):', L.board, ''].concat(L.people.map(function (p) {
      return p.name.toUpperCase() + ' (open on their phone, then Add to Home screen):\n' + p.link + '\n' +
        'Notifications: install the ntfy app, tap +, and subscribe to: ' + p.topic + '\n';
    })).concat(L.bills ? ['Bill alerts for parents (also in ntfy): ' + L.bills] : [])
    .concat(['', 'SETUP PAGE (parents only: add people, or see these links again):', L.setup]).join('\n');
  GmailApp.sendEmail(me, 'Your Lamplight links', body);
  return me;
}

function setupHtml_(start) {
  return `<!doctype html><html lang="en"><head><base target="_blank"><meta charset="utf-8">
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2a37;background:#fff;margin:0 auto;padding:12px 16px 40px;font-size:17px;line-height:1.5;max-width:620px}
h2{font-size:23px;line-height:1.25;margin:10px 0 6px}h3{font-size:18px;margin:0 0 4px}p{margin:6px 0}.muted{color:#4d5866;font-size:15px}
.row{display:grid;grid-template-columns:1fr 120px 44px;gap:8px;margin:8px 0}
input,select,textarea{font:inherit;color:inherit;background:#fff;padding:10px 12px;border:1.5px solid #8a94a1;border-radius:10px;width:100%;box-sizing:border-box;min-height:46px}
input[type=checkbox]{width:22px;height:22px;min-height:0;vertical-align:-5px;margin-right:6px}
button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 16px;min-height:46px;cursor:pointer;background:#e8ecf1;color:#1f2a37}
button:disabled{opacity:.55}button.go{background:#1f2a37;color:#fff}button.x{padding:6px;background:transparent;color:#4d5866;font-size:20px}
:focus-visible{outline:3px solid #e9a82b;outline-offset:2px}
ol{padding-left:24px;margin:6px 0}li{margin:7px 0}code{background:#f1f3f6;padding:1px 5px;border-radius:5px;overflow-wrap:anywhere}
.err{color:#b4232c;font-weight:600;min-height:1.4em}.ok{color:#0f6b4b;font-weight:600}
.card{border:1.5px solid #d5dbe2;border-radius:12px;padding:12px 14px;margin:12px 0}.note{background:#fff6e0;border-color:#e9a82b}
.lnk{display:grid;grid-template-columns:132px 1fr;gap:14px;align-items:center}.lnk input{font-size:13px}.qr{width:132px;height:132px}.lnk button{margin-top:6px;min-height:40px;padding:6px 12px}
.how{display:none;border-top:1px solid #d5dbe2;margin-top:10px;padding-top:8px}.how.on{display:block}
.step{display:none}.step.on{display:block}.bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:14px}
@media(max-width:430px){.lnk{grid-template-columns:1fr}.row{grid-template-columns:1fr 104px 44px}}
</style></head><body>
<p id="wait" class="muted">Opening setup…</p><p class="err" id="e0" role="alert"></p>

<div class="step" id="s1">
<h2>Who is in your family?</h2>
<div class="card note" id="tz" hidden></div>
<p class="muted">Use the names you call each other, like Mom, Dad or first names. Parents see everything, including bills. Kids get homework, chores and stars.</p>
<div id="people"></div><button id="addP">+ Add a person</button>
<div class="card"><label><input type="checkbox" id="church">Add a Church calendar</label></div>
<details class="card"><summary><b>Forwarding emails into Lamplight (optional)</b></summary><p class="muted">The everyday email addresses allowed to forward invitations and bills to this account, one per line.</p><textarea id="fwd" rows="3" aria-label="Email addresses"></textarea></details>
<p class="err" id="e1" role="alert"></p><div class="bar"><button class="go" id="toCals">Next: calendars</button></div></div>

<div class="step" id="s2">
<h2>Does anyone already keep a Google calendar?</h2>
<p class="muted">If not, leave these alone. Lamplight makes a new calendar for each person. If someone does, Lamplight can use theirs, so what they add on their own phone shows on the board.</p>
<div id="cals"></div>
<p class="err" id="e2" role="alert"></p><div class="bar"><button id="back1">Back</button><button class="go" id="save">Set up Lamplight</button></div></div>

<div class="step" id="s3">
<h2>One last step: turn on the app</h2>
<p id="s3why">Lamplight made your calendars, lists and keys. Now publish it once, so the board and phones can reach it:</p>
<ol><li>Go to the script (from a Sheet: <b>Extensions › Apps Script</b>).</li>
<li>Top right, click <b>Deploy › New deployment</b>. If you already deployed, use <b>Deploy › Manage deployments</b> and copy the address there.</li>
<li>Click the gear next to “Select type” and choose <b>Web app</b>.</li>
<li>Set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then click <b>Deploy</b>. Allow access if Google asks.</li>
<li>Copy the <b>Web app URL</b> (it ends in <code>/exec</code>) and paste it here:</li></ol>
<input id="url" aria-label="Web app URL" placeholder="https://script.google.com/macros/s/…/exec">
<p class="err" id="e3" role="alert"></p><div class="bar"><button class="go" id="fin">Show our links</button></div></div>

<div class="step" id="s4">
<h2>Lamplight is ready</h2>
<p>Each link works like a key, so give each person only their own. On a phone, point the camera at the code, open the link, then use <b>Add to Home screen</b>.</p>
<div class="bar" style="justify-content:flex-start"><button class="go" id="mail">Email these to me</button><button id="edit">Change people or calendars</button></div>
<p class="err" id="e4" role="alert"></p>
<div id="links"></div>
<div class="card" id="budget"></div>
<div class="card"><h3>Phone notifications (optional)</h3><p class="muted">Install the free <b>ntfy</b> app, tap <b>+</b>, and subscribe to the topic under that person’s name. On Android, set ntfy’s battery use to Unrestricted.</p><p class="muted" id="billTopic"></p></div>
</div>

<script>
var START='${start}',KEY='${setupKey_()}',S=null,LIST=[],ran=google.script.run;
function $(i){return document.getElementById(i)}
function show(n){$("wait").hidden=true;["s1","s2","s3","s4"].forEach(function(s,i){$(s).classList.toggle("on",i===n-1)});window.scrollTo(0,0)}
function esc(t){return String(t).replace(/[&<>"']/g,function(c){return "&#"+c.charCodeAt(0)+";"})}
function busy(on){document.querySelectorAll("button").forEach(function(b){b.disabled=on})}
function call(fn,args,good,errId,after){$(errId).textContent="";busy(true);
  var r=ran.withSuccessHandler(function(v){busy(false);if(after)after();good(v)}).withFailureHandler(function(e){busy(false);if(after)after();$("wait").hidden=true;$(errId).textContent=(e&&e.message||String(e)).replace(/^Error: /,"")});
  r[fn].apply(r,args.concat([KEY]))}

/* People */
function row(p){var d=document.createElement("div");d.className="row";d.innerHTML='<input class="nm" aria-label="Name" placeholder="Name" value="'+esc(p.name||"")+'"><select class="rl" aria-label="Parent or child"><option value="parent">Parent</option><option value="child">Child</option></select><button class="x" aria-label="Remove">✕</button>';
  d.dataset.cal=p.cal||"";d.querySelector(".rl").value=p.role||"child";d.querySelector(".x").onclick=function(){d.remove()};$("people").appendChild(d)}
function family(){return [].map.call(document.querySelectorAll(".row"),function(r){return{el:r,name:r.querySelector(".nm").value.trim(),role:r.querySelector(".rl").value,cal:r.dataset.cal||""}}).filter(function(p){return p.name})}
$("addP").onclick=function(){row({role:"child"});$("people").lastChild.querySelector("input").focus()};
$("toCals").onclick=function(){var f=family();if(!f.length){$("e1").textContent="Add at least one person.";return}if(!f.some(function(p){return p.role==="parent"})){$("e1").textContent="Mark at least one person as a parent.";return}
  $("toCals").textContent="Looking at your calendars…";call("setupCalendars",[],function(l){LIST=l;drawCals();show(2)},"e1",function(){$("toCals").textContent="Next: calendars"})};

/* Calendars */
function drawCals(){$("cals").innerHTML="";family().forEach(function(p){
  var c=document.createElement("div");c.className="card";
  c.innerHTML='<h3>'+esc(p.name)+'</h3><select aria-label="'+esc(p.name)+'’s calendar"><option value="">Make a new one for '+esc(p.name)+'</option>'+LIST.map(function(x){return '<option value="'+esc(x.id)+'">Use “'+esc(x.name)+'”</option>'}).join("")+'<option value="?">Connect a calendar they already have…</option></select>'+
  '<div class="how"><p>'+esc(p.name)+' does this once, on a computer, signed in to their own Google account:</p><ol><li>Open <a href="https://calendar.google.com/calendar/r/settings">Google Calendar settings</a>.</li><li>On the left, under <b>Settings for my calendars</b>, click their calendar.</li><li>Under <b>Share with specific people</b>, click <b>Add people</b> and enter <code>'+esc(S.account)+'</code></li><li>Choose <b>Make changes to events</b>, then <b>Send</b>.</li></ol>'+
  '<p>Then enter '+esc(p.name)+'’s own Google address:</p><input type="email" aria-label="Google address" placeholder="name@gmail.com" autocapitalize="off" autocomplete="off"><div class="bar"><button>Find it</button></div></div><p class="err" role="alert"></p>';
  var s=c.querySelector("select"),how=c.querySelector(".how"),err=c.querySelector(".err");err.id="c"+Math.random().toString(36).slice(2);
  if(p.cal&&!LIST.some(function(x){return x.id===p.cal})){var o=document.createElement("option");o.value=p.cal;o.textContent="Keep the one in use now";s.insertBefore(o,s.lastChild)}
  s.value=p.cal;s.onchange=function(){how.classList.toggle("on",s.value==="?");err.textContent="";p.el.dataset.cal=s.value==="?"?"":s.value};
  c.querySelector(".how button").onclick=function(){var b=this;b.textContent="Looking…";call("findSharedCalendar",[c.querySelector("input").value],function(x){
    if(!LIST.some(function(y){return y.id===x.id}))LIST.push(x);p.el.dataset.cal=x.id;drawCals()},err.id,function(){b.textContent="Find it"})};
  $("cals").appendChild(c)})}
$("back1").onclick=function(){show(1)};
$("save").onclick=function(){if([].some.call(document.querySelectorAll("#cals select"),function(s){return s.value==="?"})){$("e2").textContent="Finish connecting that calendar, or choose “Make a new one” for now.";return}
  $("save").textContent="Setting up… (about a minute)";
  call("saveFamilySetup",[{people:family().map(function(p){return{name:p.name,role:p.role,cal:p.cal}}),church:$("church").checked,forward:$("fwd").value}],function(st){S=st;if(st.exec)finish(st.exec);else show(3)},"e2",function(){$("save").textContent="Set up Lamplight"})};

/* Links */
function finish(url){$("url").value=url;show(3);$("s3why").textContent="Checking that phones can reach Lamplight…";call("finishSetup",[url],check,"e3",function(){$("s3why").textContent="Publish Lamplight once, so the board and phones can reach it:"})}
function check(L){if(!L.ok){show(3);return}busy(true);
  fetch(L.check).then(function(r){return r.json()}).then(function(d){if(!d.ok)throw 0;busy(false);links(L);ran.closeSetup(KEY)}).catch(function(){busy(false);show(3);$("e3").textContent="Phones can’t reach that address yet. Check that “Who has access” is set to Anyone, and that this is the address from your newest deployment."})}
$("fin").onclick=function(){finish($("url").value)};
$("edit").onclick=function(){show(1)};
$("mail").onclick=function(){call("emailFamilyLinks",[],function(m){$("e4").innerHTML='<span class="ok">Sent to '+esc(m)+'.</span>'},"e4")};
function card(title,sub,link){var c=document.createElement("div");c.className="card lnk";c.innerHTML='<div class="qr"></div><div><h3>'+esc(title)+'</h3><div class="muted">'+sub+'</div><input readonly aria-label="Link" value="'+esc(link)+'"><button>Copy link</button></div>';
  c.querySelector("button").onclick=function(){var i=c.querySelector("input");i.select();var ok=false;try{ok=document.execCommand("copy")}catch(e){}this.textContent=ok?"Copied":"Press and hold the link to copy"};
  $("links").appendChild(c);try{new QRCode(c.querySelector(".qr"),{text:link,width:132,height:132,correctLevel:QRCode.CorrectLevel.L})}catch(e){c.querySelector(".qr").remove()}}
function links(L){$("links").innerHTML="";card("Kitchen board","Open this on the wall tablet, or easiest: sign in to this family account’s email there and tap it.",L.board);
  L.people.forEach(function(p){card(p.name,(p.role==="parent"?"Parent":"Child")+"’s phone. ntfy topic: <code>"+esc(p.topic)+"</code>",p.link)});
  $("billTopic").innerHTML=L.bills?"Parents can also subscribe to bill alerts: <code>"+esc(L.bills)+"</code>":"";budget(L.budget);show(4)}

/* Budget */
function budget(on){var b=$("budget");
  if(on){b.innerHTML='<h3>Budget</h3><p class="ok">On. Parents have it in the Budget tab on their phone.</p><p class="muted">Nothing to install or sign in to. Start with your next paycheck and the bills due soon.</p>';return}
  b.innerHTML='<h3>The full budget</h3><p class="muted">Plan each paycheck, track spending, and see bills on the calendar and board. Any bills and paychecks already in Lamplight come along, and you can switch back.</p><p class="err" id="e5" role="alert"></p><div class="bar"><button class="go">Turn on the budget</button></div>';
  b.querySelector("button").onclick=function(){call("setupBudget",[],function(){budget(true)},"e5")}}

/* The script's clock decides when reminders go out */
function clock(z,m){try{return new Intl.DateTimeFormat("en-US",{timeZone:z,dateStyle:"short",timeStyle:"short"}).format(new Date(2026,m,15,12))}catch(e){return ""}}
call("getSetupState",[],function(st){S=st;$("church").checked=st.church;$("fwd").value=st.forward;
  var here=Intl.DateTimeFormat().resolvedOptions().timeZone;
  if(here&&(clock(here,0)!==clock(st.tz,0)||clock(here,6)!==clock(st.tz,6))){$("tz").hidden=false;$("tz").innerHTML="<b>Check the time zone.</b> Lamplight is set to "+esc(st.tz)+", but this device is in "+esc(here)+". To change it: in the script, click the gear (<b>Project Settings</b>), pick your <b>Time zone</b>, then <b>Deploy › Manage deployments › pencil › New version › Deploy</b>, and open this page again."}
  (st.people.length?st.people:[{role:"parent"},{role:"parent"},{role:"child"}]).forEach(row);
  if(START==="links"&&st.configured&&st.exec)call("familyLinks",[],function(L){if(L.ok)links(L);else show(1)},"e0");else show(1)},"e0");
</script></body></html>`;
}
