/**
 * Lamplight, a family almanac — Apps Script backend
 *
 * Serves the kitchen board (index.html) and the phone app (phone.html):
 *   calendar, countdowns, lists (Google Tasks), bills, homework + reminders,
 *   kitchen timers, and screensaver photos.
 *
 * Lives in one parent's Google account. Deploy as a web app:
 *   Execute as: Me    Who has access: Anyone
 * Every request needs a key. Each person (and the board) has their own, so one can be
 * turned off without touching the others. A student's key can't see bills.
 *
 * One-time setup (details in README.md):
 *   1. Project Settings: time zone = Eastern Time.
 *   2. Services (+): add "Google Tasks API" (identifier: Tasks).
 *   3. Fill in CONFIG below, then run setup().
 *   4. Deploy > New deployment > Web app. Then run printLinks().
 */

const CONFIG = {
  // Where the GitHub Pages site lives, ending with a slash.
  SITE_URL: 'https://coonfamilycalander-gif.github.io/Lamplight/',

  // The web app address from Deploy > Manage deployments (it ends in /exec). Paste it here so
  // printLinks() uses it. Apps Script sometimes reports a /dev address instead, which only works
  // for you while signed in, so the board and phones can't use it.
  WEB_APP_URL: '',

  // People who get a phone link: use your own names. role: 'parent' sees everything;
  // 'student' has no bills and owns the homework list. Reminders show the parent's name,
  // so "Mom" and "Dad" read naturally on a student's phone.
  PEOPLE: [
    { name: 'Dad',    role: 'parent' },
    { name: 'Mom',    role: 'parent' },
    { name: 'Willow', role: 'student' }
  ],

  // Calendars on the board, in legend order. 'primary' is this account's main calendar.
  // Run listMyCalendars() to see the IDs to paste here.
  CALENDARS: [
    { id: '9feabf640d4f1e2814ff90b86557307e3c6fcd4c32e672766b72b34eb8794dc7@group.calendar.google.com', name: 'Dad',      color: '#2C66D4' },
    { id: '5ecf6d286ad11fdf6662040a8a07f0d863aa7c691c530cbfe487825e1abbee32@group.calendar.google.com', name: 'Mom',      color: '#C43C6E' },
    { id: 'e81c96010074ed9af97d228450df424578dd1593a8ef68ea268e70fc734d90d3@group.calendar.google.com', name: 'Willow',   color: '#7A4CD0' },
    { id: 'primary',                                                                                       name: 'Family',   color: '#178A62' },
    { id: 'dcb9fd45f792efe9aa7b5f338cc76a7a3dc86e935bbf92f865bd0e885b398105@group.calendar.google.com', name: 'Church',   color: '#A8670F' },
    { id: '872b98bd99248c8d490cc0ce956e959f146aa1f6707896df017baaa6d90f52a7@group.calendar.google.com', name: 'Bills',    color: '#0F8A9A' },
    { id: 'en.usa#holiday@group.v.calendar.google.com',                                                     name: 'Holidays', color: '#5B6B7C' }
  ],

  COUNTDOWN_CALENDAR_NAME: 'Countdowns',   // all-day events here become countdowns
  BILLS_CALENDAR_NAME: 'Bills',            // unpaid bills are mirrored here (setup() creates it)
  PHOTO_FOLDER_NAME: 'Lamplight Photos',
  DATA_SHEET_NAME: 'Lamplight Data',        // bills and homework live in this Google Sheet
  TASK_LISTS: [],                          // e.g. ['Shopping', 'To-do']; empty shows every list

  // Homework reminders: no notifications during school or overnight, one per item per day.
  QUIET: { schoolStart: '07:30', schoolEnd: '14:30', night: '21:00', morning: '07:00' },
  EVENING_HOMEWORK_REMINDER: true,         // 7 pm "2 things due tomorrow" to the student

  DAYS_AHEAD: 14,
  COUNTDOWN_DAYS_AHEAD: 366,
  CACHE_SECONDS: 300,
  PHOTO_CACHE_SECONDS: 1800,
  DONE_HOURS: 24
};

/* ======================================================================
   Entry points
   ====================================================================== */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const who = whoIs_(p.key);
  if (!who) return json_({ ok: false, error: 'unauthorized' });
  try {
    const action = p.action || 'board';
    if (action === 'phone') return json_(phoneData_(who));
    if (action === 'ping') return json_({ ok: true, me: who.name });
    if (who.role !== 'board' && who.role !== 'parent') return json_({ ok: false, error: 'not allowed' });
    switch (action) {
      case 'board':  return json_(boardData_(p.nocache === '1'));
      case 'lists':  return json_({ ok: true, lists: getLists_() });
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
  billPaid: ['board', 'parent'], addBill: ['parent'], billUpdate: ['parent'], setPay: ['parent'],
  hwAdd: ['student'], hwDone: ['student'], hwClass: ['student'], hwRemind: ['parent'],
  addEvent: ['parent', 'student'], addCountdown: ['parent', 'student'], addPhoto: ['parent', 'student'],
  addTimer: ['board', 'parent', 'student'], timerStop: ['board', 'parent', 'student']
};

/** Changes arrive as POST with a text/plain JSON body (no CORS preflight). */
function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) {}
  const who = whoIs_(b.key);
  if (!who) return json_({ ok: false, error: 'unauthorized' });
  if (!PERMS[b.action]) return json_({ ok: false, error: 'unknown action' });
  if (PERMS[b.action].indexOf(who.role) < 0) return json_({ ok: false, error: 'not allowed' });

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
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
        return json_({ ok: true, task: taskJson_(Tasks.Tasks.patch(patch, b.listId, b.taskId)) });
      }
      case 'clear':
        Tasks.Tasks.clear(b.listId);
        return json_({ ok: true });

      /* Bills */
      case 'addBill': return json_({ ok: true, bill: addBill_(b.bill || {}, 'manual') });
      case 'billPaid': setBillPaid_(b.id, !!b.paid); return json_({ ok: true });
      case 'billUpdate': {
        const r = find_('Bills', b.id);
        if (!r) return json_({ ok: false, error: 'not found' });
        const ch = {};
        if ('amount' in b) ch.amount = b.amount === null || b.amount === '' ? '' : String(Math.round(Number(b.amount) * 100) / 100);
        if ('payOn' in b) ch.payOn = ymdOk_(b.payOn) || ymdCell_(r.due);
        if ('grace' in b) ch.grace = String(Math.max(0, Math.min(60, Math.round(Number(b.grace) || 0))));
        update_('Bills', r._row, ch);
        if ('amount' in ch && r.eventId){ removeBillEvent_(r.eventId); update_('Bills', r._row, { eventId: mirrorBill_(Object.assign({}, r, ch)) }); }
        return json_({ ok: true });
      }
      case 'setPay': {
        const pay = b.pay || {};
        const clean = {
          paydays: (pay.paydays || []).slice(0, 4).map(function (p) {
            return { name: clean_(p.name, 30) || 'Paycheck', dow: Math.max(0, Math.min(6, Math.round(Number(p.dow) || 0))), amount: Math.max(0, Math.round(Number(p.amount) * 100) / 100 || 0) };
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
        const row = { id: clean_(c.id, 40) || id_(), name: clean_(c.name, 60), color: clean_(c.color, 9) || '#7C8A99' };
        if (!row.name) return json_({ ok: false, error: 'empty' });
        append_('Classes', row);
        return json_({ ok: true, cls: row });
      }
      case 'hwAdd': {
        const it = b.item || {};
        const row = { id: id_(), cls: clean_(it.cls, 40), title: clean_(it.title, 300), due: ymdOk_(it.due),
                      done: false, missing: false, source: 'student', created: nowIso_(), reminders: '[]' };
        if (!row.title || !row.due) return json_({ ok: false, error: 'missing title or date' });
        append_('Homework', row);
        return json_({ ok: true, item: { id: row.id } });
      }
      case 'hwDone': {
        const r = find_('Homework', b.id);
        if (!r) return json_({ ok: false, error: 'not found' });
        update_('Homework', r._row, { done: !!b.done, missing: b.done ? false : r.missing });
        return json_({ ok: true });
      }
      case 'hwRemind': return json_(remind_(who, b.id, clean_(b.text, 300)));

      /* Calendar */
      case 'addEvent': {
        const cal = calendarByKey_(b.calendarId);
        if (!cal) return json_({ ok: false, error: 'calendar not found' });
        cal.createEventFromDescription(clean_(b.text, 300));    // same "quick add" as Google Calendar
        CacheService.getScriptCache().remove('board');
        return json_({ ok: true });
      }
      case 'addCountdown': {
        const day = ymdOk_(b.date), title = clean_(b.title, 120);
        if (!day || !title) return json_({ ok: false, error: 'missing title or date' });
        ensureCalendar_(CONFIG.COUNTDOWN_CALENDAR_NAME).createAllDayEvent(title, dateFromYmd_(day));
        CacheService.getScriptCache().remove('board');
        return json_({ ok: true });
      }

      /* Photos */
      case 'addPhoto': {
        const bytes = Utilities.base64Decode(String(b.data || ''));
        if (!bytes.length || bytes.length > 8 * 1024 * 1024) return json_({ ok: false, error: 'bad photo' });
        const name = 'From ' + who.name + ' ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH.mm.ss') + '.jpg';
        photoFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name));
        CacheService.getScriptCache().remove('photos');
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
    lock.releaseLock();
  }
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
  data.bills = billsForDisplay_();
  data.pay = getPay_();
  data.homework = homeworkForDisplay_();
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
  const calendars = [], events = [];

  CONFIG.CALENDARS.forEach(function (c, i) {
    const calKey = 'c' + i;
    const cal = c.id === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(c.id);
    if (!cal) { calendars.push({ key: calKey, id: c.id, name: c.name || c.id, color: c.color || '#888888', missing: true }); return; }
    calendars.push({ key: calKey, id: cal.getId(), name: c.name || cal.getName(), color: c.color || cal.getColor() });
    cal.getEvents(start, end).forEach(function (ev) {
      const allDay = ev.isAllDayEvent();
      events.push({
        id: ev.getId() + '|' + ev.getStartTime().getTime(),
        title: ev.getTitle() || '(No title)',
        location: ev.getLocation() || '',
        calKey: calKey,
        allDay: allDay,
        start: allDay ? ymd_(ev.getAllDayStartDate()) : ev.getStartTime().toISOString(),
        end:   allDay ? ymd_(ev.getAllDayEndDate())   : ev.getEndTime().toISOString(),
        startIso: ev.getStartTime().toISOString(),
        endIso: ev.getEndTime().toISOString()
      });
    });
  });

  const countdowns = [];
  const cdCal = CalendarApp.getCalendarsByName(CONFIG.COUNTDOWN_CALENDAR_NAME)[0];
  if (cdCal) {
    const cdEnd = new Date(start.getTime() + CONFIG.COUNTDOWN_DAYS_AHEAD * 86400000);
    cdCal.getEvents(start, cdEnd).forEach(function (ev) {
      countdowns.push({ title: ev.getTitle(), date: ymd_(ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()) });
    });
  }

  const data = { ok: true, generated: new Date().toISOString(), timeZone: tz, calendars: calendars, events: events, countdowns: countdowns };
  try { cache.put('board', JSON.stringify(data), CONFIG.CACHE_SECONDS); } catch (e) {}
  return data;
}

function calendarByKey_(key) {
  const i = Number(String(key || '').replace(/^c/, ''));
  const c = CONFIG.CALENDARS[i];
  if (!c) return null;
  return c.id === 'primary' ? CalendarApp.getDefaultCalendar() : CalendarApp.getCalendarById(c.id);
}

/* ======================================================================
   Phone data (one call fills the whole app)
   ====================================================================== */

function phoneData_(who) {
  const isParent = who.role === 'parent';
  const can = ['today', 'lists', 'add', 'homework', 'photos'];
  if (isParent) can.push('bills');
  const student = (CONFIG.PEOPLE.filter(function (p) { return p.role === 'student'; })[0] || {}).name || '';

  const cal = calendarData_(false);
  const today = startOfToday_(), dayAfter = new Date(today.getTime() + 2 * 86400000);
  const events = cal.events.filter(function (e) {
    return new Date(e.startIso) < dayAfter && new Date(e.endIso) > today;
  }).map(function (e) {
    return { cal: e.calKey, title: e.title, start: e.startIso, end: e.endIso, allDay: e.allDay, where: e.location };
  });

  let lists = [];
  try {
    const by = taskByMap_();
    lists = getLists_().map(function (l) {
      return { id: l.id, title: l.title, items: l.items.map(function (t) { t.by = by[t.id] || ''; return t; }) };
    });
  } catch (e) { /* Tasks service not added yet */ }

  return {
    ok: true,
    me: { name: who.name, can: can, homework: isParent ? 'parent' : 'student', student: student },
    calendars: cal.calendars.filter(function (c) { return !c.missing; }).map(function (c) { return { id: c.key, name: c.name, color: c.color }; }),
    events: events,
    countdowns: cal.countdowns,
    lists: lists,
    bills: isParent ? billsForDisplay_() : [],
    pay: isParent ? getPay_() : null,
    homework: homeworkForDisplay_(),
    photos: photoSummary_()
  };
}

/* ======================================================================
   Lists (Google Tasks)
   ====================================================================== */

function getLists_() {
  let all = Tasks.Tasklists.list({ maxResults: 100 }).items || [];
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
  const t = ymd_(new Date()), monthAgo = ymd_(new Date(Date.now() - 30 * 86400000));
  return rows_('Bills').filter(function (b) { return !bool_(b.paid) || b.due >= monthAgo; }).map(function (b) {
    return { id: b.id, name: b.name, amount: b.amount === '' ? null : Number(b.amount), due: ymdCell_(b.due),
             payOn: ymdCell_(b.payOn) || ymdCell_(b.due), grace: Number(b.grace) || 0,
             autopay: bool_(b.autopay), repeats: bool_(b.repeats), paid: bool_(b.paid), source: b.source || 'manual' };
  });
}
function addBill_(bill, source) {
  const row = {
    id: id_(), name: clean_(bill.name, 80), amount: bill.amount === null || bill.amount === '' || bill.amount === undefined ? '' : String(Math.round(Number(bill.amount) * 100) / 100),
    due: ymdOk_(bill.due), autopay: !!bill.autopay, repeats: !!bill.repeats, paid: false, source: source || 'manual',
    paidOn: '', eventId: '', created: nowIso_(),
    payOn: ymdOk_(bill.payOn) || ymdOk_(bill.due), grace: String(Math.max(0, Math.min(60, Math.round(Number(bill.grace) || 0))))
  };
  if (!row.name || !row.due) throw new Error('A bill needs a name and a due date.');
  row.eventId = mirrorBill_(row);
  append_('Bills', row);
  return { id: row.id };
}
function setBillPaid_(id, paid) {
  const r = find_('Bills', id);
  if (!r) throw new Error('Bill not found.');
  const changes = { paid: paid, paidOn: paid ? ymd_(new Date()) : '' };
  if (paid) { removeBillEvent_(r.eventId); changes.eventId = ''; }
  else { changes.eventId = mirrorBill_(r); }
  update_('Bills', r._row, changes);
  if (paid && bool_(r.repeats)) nextMonthBill_(r);
}
function nextMonthBill_(r) {
  const nextDue = addMonth_(ymdCell_(r.due));
  const exists = rows_('Bills').some(function (b) { return b.name === r.name && ymdCell_(b.due) === nextDue; });
  if (!exists) addBill_({ name: r.name, amount: r.amount === '' ? null : r.amount, due: nextDue, autopay: bool_(r.autopay), repeats: true, grace: r.grace }, 'repeat');
}
function mirrorBill_(b) {
  const cal = CalendarApp.getCalendarsByName(CONFIG.BILLS_CALENDAR_NAME)[0];
  if (!cal) return '';
  const title = b.name + (b.amount !== '' && b.amount !== null ? ' $' + Number(b.amount).toFixed(2) : '') + (bool_(b.autopay) ? ' (autopay)' : '');
  const ev = cal.createAllDayEvent(title, dateFromYmd_(ymdCell_(b.due)));
  try { ev.addPopupReminder(3 * 24 * 60); } catch (e) {}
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
   Homework (Google Sheet) and reminders (ntfy)
   ====================================================================== */

function homeworkForDisplay_() {
  const weekAgo = ymd_(new Date(Date.now() - 7 * 86400000));
  const student = (CONFIG.PEOPLE.filter(function (p) { return p.role === 'student'; })[0] || {}).name || '';
  return {
    student: student,
    classes: rows_('Classes').map(function (c) { return { id: c.id, name: c.name, color: c.color || '#7C8A99' }; }),
    items: rows_('Homework').filter(function (h) { return !bool_(h.done) || ymdCell_(h.due) >= weekAgo; }).map(function (h) {
      let rem = [];
      try { rem = JSON.parse(h.reminders || '[]'); } catch (e) {}
      return { id: h.id, cls: h.cls, title: h.title, due: ymdCell_(h.due), done: bool_(h.done), missing: bool_(h.missing), source: h.source || 'student', reminders: rem };
    })
  };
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
  const later = nextSendTime_();
  if (later) queueNotice_(title, body, later.getTime());
  else notify_(title, body);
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

/* ======================================================================
   Paychecks and the weekly bill plan
   ====================================================================== */

/** { paydays: [{ name, dow (0 = Sunday), amount }], overrides: { 'yyyy-mm-dd': total for that payday's week } } */
function getPay_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('PAY') || '{"paydays":[],"overrides":{}}');
}
function dowOf_(d) { return Number(Utilities.formatDate(d, tz_(), 'u')) % 7; }   // 0 = Sunday
/** The pay week holding `day`: from the main payday on or before it, for 7 days. */
function payWeek_(pay, day) {
  const main = pay.paydays[0];
  const d = dateFromYmd_(ymd_(day));
  const back = (dowOf_(d) - main.dow + 7) % 7;
  const start = new Date(d); start.setDate(d.getDate() - back);
  const end = new Date(start); end.setDate(start.getDate() + 7);
  const s = ymd_(start), e = ymd_(end);
  let income = 0;
  pay.paydays.forEach(function (p) {
    const off = (p.dow - main.dow + 7) % 7, when = new Date(start); when.setDate(start.getDate() + off);
    if (ymd_(when) < e) income += Number(p.amount) || 0;
  });
  if (pay.overrides && pay.overrides[s] != null) income = Number(pay.overrides[s]);
  return { start: s, end: e, income: income };
}
function money_(n) { return '$' + Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/** 7 am daily: on payday, the week's plan; every day, "pay tomorrow" and past-grace warnings. */
function billAlerts() {
  const pay = getPay_(), now = new Date(), today = ymd_(now), tomorrow = ymd_(new Date(now.getTime() + 86400000));
  const open = billsForDisplay_().filter(function (b) { return !b.paid; });
  const props = PropertiesService.getScriptProperties();
  const sent = JSON.parse(props.getProperty('BILL_ALERTED') || '{}');

  if (pay.paydays.length && pay.paydays.some(function (p) { return p.dow === dowOf_(now); }) && pay.paydays[0].dow === dowOf_(now)) {
    const wk = payWeek_(pay, now);
    const due = open.filter(function (b) { return b.payOn < wk.end; });
    const total = due.reduce(function (t, b) { return t + (b.amount || 0); }, 0);
    const left = wk.income - total;
    const lines = due.slice(0, 8).map(function (b) { return b.name + ' ' + (b.amount == null ? '(check amount)' : money_(b.amount)) + (b.autopay ? ' autopay' : ''); });
    if (!due.length) notify_('Payday: no bills this week', 'Coming in ' + money_(wk.income) + '.', 'bills');
    else notify_('Payday: ' + due.length + ' bill' + (due.length === 1 ? '' : 's') + ', ' + money_(total),
      'Coming in ' + money_(wk.income) + '. Left after bills ' + money_(left) + (left < 0 ? ' (short)' : '') + '.\n' + lines.join('\n'), 'bills');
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
function queueNotice_(title, body, at) {
  const props = PropertiesService.getScriptProperties();
  const q = JSON.parse(props.getProperty('PENDING') || '[]');
  q.push({ title: title, body: body, at: at });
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
  const hit = cache.get('photos');
  if (hit) return JSON.parse(hit);
  const files = photoFolder_().getFiles(), photos = [];
  while (files.hasNext() && photos.length < 500) {
    const f = files.next();
    if (/^image\//.test(f.getMimeType())) photos.push({ id: f.getId(), t: f.getDateCreated().getTime() });
  }
  photos.sort(function (a, b) { return b.t - a.t; });
  const out = photos.map(function (p) { return { id: p.id }; });
  try { cache.put('photos', JSON.stringify(out), CONFIG.PHOTO_CACHE_SECONDS); } catch (e) {}
  return out;
}
function photoSummary_() {
  const all = getPhotos_();
  return { count: all.length, recent: all.slice(0, 9).map(function (p) { return { src: 'https://drive.google.com/thumbnail?id=' + p.id + '&sz=w600' }; }) };
}

/* ======================================================================
   Scheduled jobs (setup() installs the triggers)
   ====================================================================== */

/** Every 15 minutes: send reminders that were held for quiet hours. */
function sendPending() {
  const props = PropertiesService.getScriptProperties();
  const q = JSON.parse(props.getProperty('PENDING') || '[]');
  if (!q.length) return;
  const now = Date.now(), keep = [];
  q.forEach(function (n) { if (n.at <= now) notify_(n.title, n.body); else keep.push(n); });
  props.setProperty('PENDING', JSON.stringify(keep));
}

/** Early each morning: autopay bills that came due are marked paid, and repeating bills roll to next month. */
function dailyJobs() {
  const today = ymd_(new Date());
  rows_('Bills').forEach(function (b) {
    if (!bool_(b.paid) && bool_(b.autopay) && ymdCell_(b.due) < today) setBillPaid_(b.id, true);
  });
  saveTimers_(getTimers_());
}

/** 7 pm: one quiet nudge to the student about tomorrow's homework. */
function eveningHomework() {
  if (!CONFIG.EVENING_HOMEWORK_REMINDER) return;
  const tomorrow = ymd_(new Date(Date.now() + 86400000));
  const due = rows_('Homework').filter(function (h) { return !bool_(h.done) && ymdCell_(h.due) === tomorrow; });
  if (!due.length) return;
  notify_(due.length === 1 ? '1 thing due tomorrow' : due.length + ' things due tomorrow',
    due.map(function (h) { return h.title; }).join(', '));
}

function installTriggers_() {
  const names = ['sendPending', 'dailyJobs', 'eveningHomework', 'billAlerts'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (names.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendPending').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('dailyJobs').timeBased().atHour(5).everyDays(1).create();
  ScriptApp.newTrigger('eveningHomework').timeBased().atHour(19).everyDays(1).create();
  ScriptApp.newTrigger('billAlerts').timeBased().atHour(7).everyDays(1).create();
}

/* ======================================================================
   Sheet helpers
   ====================================================================== */

const SHEETS = {
  Bills: ['id', 'name', 'amount', 'due', 'autopay', 'repeats', 'paid', 'source', 'paidOn', 'eventId', 'created', 'payOn', 'grace'],
  Homework: ['id', 'cls', 'title', 'due', 'done', 'missing', 'source', 'created', 'reminders'],
  Classes: ['id', 'name', 'color']
};
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id);
}
function sheet_(name) {
  const sh = ss_().getSheetByName(name), want = SHEETS[name];
  if (sh && want && sh.getLastColumn() < want.length) {       // adds columns that newer versions use
    const have = sh.getLastColumn();
    sh.getRange(1, have + 1, 1, want.length - have).setValues([want.slice(have)]);
  }
  return sh;
}
function rows_(name) {
  const v = sheet_(name).getDataRange().getValues();
  const head = v.shift() || [];
  return v.filter(function (r) { return r[0] !== ''; }).map(function (r, i) {
    const o = { _row: i + 2 }; head.forEach(function (h, j) { o[h] = r[j]; }); return o;
  });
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
function addMonth_(s) {
  const p = s.split('-').map(Number), d = new Date(p[0], p[1], p[2]);   // month index p[1] = next month
  if (d.getDate() !== p[2]) d.setDate(0);                                // Jan 31 -> Feb 28
  return ymd_(d);
}
function niceDue_(s) {
  const d = dateFromYmd_(s), diff = Math.round((d - startOfToday_()) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  return Utilities.formatDate(d, tz_(), 'EEE, MMM d');
}
function startOfToday_() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
function nowIso_() { return new Date().toISOString(); }
function id_() { return Utilities.getUuid().slice(0, 8); }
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
  const props = PropertiesService.getScriptProperties();

  // Data sheet
  let ssId = props.getProperty('SHEET_ID'), ss;
  try { ss = ssId ? SpreadsheetApp.openById(ssId) : null; } catch (e) { ss = null; }
  if (!ss) { ss = SpreadsheetApp.create(CONFIG.DATA_SHEET_NAME); props.setProperty('SHEET_ID', ss.getId()); }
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
  if (blank && ss.getSheets().length > 1) ss.deleteSheet(blank);

  // Calendars and photo folder
  ensureCalendar_(CONFIG.BILLS_CALENDAR_NAME);
  ensureCalendar_(CONFIG.COUNTDOWN_CALENDAR_NAME);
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
  Logger.log('NTFY topic for the student\'s phone (ntfy app > + > subscribe): ' + PropertiesService.getScriptProperties().getProperty('NTFY_TOPIC'));
  Logger.log('NTFY topic for bill alerts on the parents\' phones: ' + PropertiesService.getScriptProperties().getProperty('NTFY_BILLS'));
}

/** Lost phone? Put the person's name here and run it. Their old link stops working; printLinks() shows the new one. */
function newKeyFor() {
  const NAME = 'Willow';   // ← change to the person who needs a new link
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
