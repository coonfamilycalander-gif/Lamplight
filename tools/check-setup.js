// Checks the family setup page in Code.gs, start to finish, with a stand-in Google account. Needs Playwright.
//   node tools/check-setup.js [--shots DIR]
const vm = require('vm'), fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto'), assert = require('assert/strict'), { execSync } = require('child_process');
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : ''; if (shots) fs.mkdirSync(shots, { recursive: true });
const CODE = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8'), ME = 'smithfamily@example.com', EXEC = 'https://script.google.com/macros/s/TEST/exec';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function account(o = {}) {
  const props = o.props || {}, cache = {}, cals = [{ id: ME, name: 'Smith', own: true }], shared = {}, book = {}, triggers = [], mail = [], files = []; let n = 0;
  const g = { props, cals, shared, book, triggers, mail, files, exec: EXEC };
  const cal = c => ({ getId: () => c.id, getName: () => c.name, isOwnedByMe: () => !!c.own, getColor: () => '#000', createAllDayEvent: () => { if (c.readOnly) throw new Error('Action not allowed'); return { deleteEvent() {}, getId: () => 'e' + ++n, addPopupReminder() {}, removeAllReminders() {} }; }, getEventById: () => null, getEvents: () => [] });
  const sheet = k => ({ getLastRow: () => book[k].length, getLastColumn: () => (book[k][0] || []).length, appendRow: r => book[k].push(r.map(String)), setFrozenRows() {}, deleteRow: i => book[k].splice(i - 1, 1), getDataRange: () => ({ getValues: () => book[k].map(r => [...r]) }), getRange: (r, c, h, w) => ({ setNumberFormat() {}, getValues: () => [book[k][r - 1].slice(c - 1, c - 1 + w)], setValues: v => v[0].forEach((x, i) => { book[k][r - 1][c - 1 + i] = String(x); }) }) });
  const ss = { getId: () => 'S1', getUrl: () => 'u', getSheetByName: k => book[k] ? sheet(k) : null, insertSheet: k => { book[k] = []; return sheet(k); }, getSheets: () => Object.keys(book), deleteSheet() {} };
  const folder = { getId: () => 'P', getUrl: () => 'u', setSharing() {} };
  const box = { console, Logger: { log: m => (g.log = (g.log || '') + m + '\n') },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => delete cache[k]) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) }, Utilities: { getUuid: () => crypto.randomUUID(), sleep() {}, newBlob: t => ({ t }), formatDate: (d, z, f) => f === 'u' ? String(d.getDay() || 7) : ymd(d) },
    Session: { getScriptTimeZone: () => o.tz || 'America/New_York', getEffectiveUser: () => ({ getEmail: () => ME }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => { const x = { text: t, setMimeType: () => x }; return x; } }, HtmlService: { createHtmlOutput: t => { const x = { html: t, setTitle: () => x, addMetaTag: () => x }; return x; } },
    SpreadsheetApp: { create: () => ss, openById: () => ss, getActiveSpreadsheet: () => null }, GmailApp: { sendEmail: (to, s, b) => mail.push({ to, b }) }, MimeType: {},
    CalendarApp: { getDefaultCalendar: () => cal(cals[0]), getAllCalendars: () => cals.map(cal), getCalendarsByName: k => cals.filter(c => c.name === k).map(cal), getCalendarById: id => { const c = cals.find(x => x.id === id); return c ? cal(c) : null; }, createCalendar: k => { const c = { id: 'c' + ++n + '@group', name: k, own: true }; cals.push(c); return cal(c); }, subscribeToCalendar: id => { if (!shared[id]) throw new Error('nope'); cals.push(shared[id]); return cal(shared[id]); } },
    DriveApp: { Access: {}, Permission: {}, getFoldersByName: () => ({ hasNext: () => true, next: () => folder }), createFolder: () => folder, getFileById: id => ({ getBlob: () => ({ getDataAsString: () => files.find(f => f.id === id).text }) }) }, Drive: { Files: { create: (o, b) => { if (o.name !== 'Lamplight Budget (do not edit).json' || g.noDrive) throw new Error('Drive is off'); const f = { id: 'B' + ++n, name: o.name, headRevisionId: 'r1', text: b.t }; files.push(f); return f; }, list: () => ({ files }), get: id => files.find(f => f.id === id) } },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, getService: () => ({ getUrl: () => g.exec }), newTrigger: k => { triggers.push(k); const x = new Proxy({}, { get: () => () => x }); return x; } } };
  vm.createContext(box); vm.runInContext(CODE, box); vm.runInContext('ensureStaples_ = () => {}', box);
  // Every request starts a fresh copy of the script, so CONFIG is what was saved
  g.fresh = () => { const b2 = { ...box }; const c = vm.createContext(Object.fromEntries(['console', 'Logger', 'PropertiesService', 'CacheService', 'LockService', 'Utilities', 'Session', 'ContentService', 'HtmlService', 'SpreadsheetApp', 'GmailApp', 'MimeType', 'CalendarApp', 'DriveApp', 'Drive', 'ScriptApp'].map(k => [k, b2[k]]))); vm.runInContext(CODE, c); vm.runInContext('ensureStaples_ = () => {}', c); return c; };
  g.open = q => g.fresh().doGet({ parameter: q || {} });
  g.call = (fn, args) => { const c = g.fresh(); c.A_ = JSON.stringify(args); return JSON.parse(vm.runInContext(`JSON.stringify({ v: ${fn}.apply(null, JSON.parse(A_)) })`, c)).v; };
  return g;
}
const PUBLIC = new Set([...CODE.matchAll(/^function ([a-zA-Z]+)\(/gm)].map(m => m[1]));
(async () => {
  const browser = await pw.chromium.launch(); let bad = 0;
  async function page(g, q, o = {}) {
    const out = g.open(q); assert.ok(out.html, 'no page: ' + out.text);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', deviceScaleFactor: shots ? 2 : 1, ...o }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(e.message));
    await ctx.route('**/*', r => { const u = r.request().url(); if (u === 'https://setup.test/') return r.fulfill({ contentType: 'text/html', body: out.html }); if (/qrcode/.test(u)) return r.fulfill({ contentType: 'text/javascript', body: 'function QRCode(e,o){e.style.background="#ddd"}QRCode.CorrectLevel={L:1}' }); if (u.startsWith(EXEC)) return g.private ? r.fulfill({ status: 401, body: 'sign in' }) : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: g.open(Object.fromEntries(new URL(u).searchParams)).text }); return r.abort(); });
    await p.exposeFunction('gas', (fn, args) => { assert.ok(PUBLIC.has(fn), fn + ' is not callable from a page'); try { return { v: g.call(fn, args) }; } catch (e) { return { e: e.message }; } });
    await p.addInitScript(() => { const mk = (ok, no) => new Proxy({}, { get: (t, k) => k === 'withSuccessHandler' ? f => mk(f, no) : k === 'withFailureHandler' ? f => mk(ok, f) : (...a) => { gas(k, a).then(r => r.e ? no && no(new Error(r.e)) : ok && ok(r.v)); } }); window.google = { script: { run: mk() } }; });
    await p.goto('https://setup.test/'); return { p, errs, ctx, shot: async n => { if (shots) await p.screenshot({ path: `${shots}/${n}.png`, fullPage: true }); } };
  }
  const check = async (name, f) => { try { await f(); console.log('✓ ' + name); } catch (e) { bad++; console.log('✗ ' + name + '\n    ' + String(e.stack).split('\n').slice(0, 10).join('\n    ')); } };
  const people = async (p, l) => { await p.waitForSelector('#s1.on'); for (const [i, [name, role]] of l.entries()) { await p.locator('.nm').nth(i).fill(name); await p.locator('.rl').nth(i).selectOption(role); } };
  const cfg = g => JSON.parse(g.props.CONFIG_JSON), key = g => g.props.SETUP_KEY;
  await Promise.all([
    check('a new family, start to finish: people, a shared calendar, links, budget, email', async () => {
      const g = account(), { p, errs, shot } = await page(g); await people(p, [['Anna', 'parent'], ['Ben', 'parent'], ['Lily', 'child']]); await shot('1-people'); await p.click('#toCals'); await p.waitForSelector('#s2.on');
      const anna = p.locator('#cals .card').first(); await anna.locator('select').selectOption('?'); assert.match(await anna.innerText(), new RegExp(ME)); await shot('2-calendars'); await p.click('#save'); assert.match(await p.locator('#e2').innerText(), /Finish connecting/);
      const find = async () => { await anna.locator('input').fill('Anna@gmail.example '); await anna.locator('.how button').click(); }; await find(); await anna.locator('text=isn’t shared with').waitFor(); g.shared['anna@gmail.example'] = { id: 'anna@gmail.example', name: 'Anna Smith', readOnly: true }; await find(); await anna.locator('text=only for viewing').waitFor(); g.shared['anna@gmail.example'].readOnly = false; await find(); await p.waitForFunction(() => document.querySelector('#cals select').value === 'anna@gmail.example');
      await p.click('#save'); await p.waitForSelector('#s4.on'); await shot('3-links');
      assert.deepEqual(cfg(g).PEOPLE, [{ name: 'Anna', role: 'parent' }, { name: 'Ben', role: 'parent' }, { name: 'Lily', role: 'student' }]); assert.deepEqual(cfg(g).CALENDARS.map(c => [c.name, c.id]), [['Anna', 'anna@gmail.example'], ['Ben', ''], ['Lily', ''], ['Family', 'primary'], ['Bills', ''], ['Holidays', 'en.usa#holiday@group.v.calendar.google.com']]);
      assert.deepEqual(g.cals.filter(c => c.own).map(c => c.name).sort(), ['Ben', 'Bills', 'Countdowns', 'Lily', 'Smith']); assert.ok(g.triggers.includes('checkReminders')); assert.equal(await p.locator('#links .card').count(), 4); assert.match(await p.locator('#links input').first().inputValue(), /Lamplight\/\?api=https%3A.*&key=\w{40}/);
      assert.match(await p.locator('#budget').innerText(), /Parents have it in the Budget tab/); assert.equal(await p.locator('#budget button').count(), 0); assert.equal(g.files.length, 1); assert.equal(g.props.BUDGET_FILE, g.files[0].id); assert.deepEqual(JSON.parse(g.files[0].text).bills, []);
      await p.click('#mail'); await p.locator('text=Sent to').waitFor(); assert.match(g.mail[0].b, new RegExp('SETUP PAGE[^]*setup=' + key(g))); assert.deepEqual(errs, []);
      // Finished: the plain address is closed, the private one opens on the links
      assert.match(g.open().text, /already set up/); assert.match(g.open({ setup: 'wrong' }).text, /already set up/); const b = await page(g, { setup: key(g) }); await b.p.waitForSelector('#s4.on'); assert.equal(await b.p.locator('#links .card').count(), 4);
    }),
    check('the budget: a family that already had one keeps it; if Drive fails, setup still finishes and the button turns it on', async () => {
      const go = async g => { const { p, shot } = await page(g); await people(p, [['Anna', 'parent']]); await p.click('#toCals'); await p.click('#save'); await p.waitForSelector('#s4.on'); return { p, shot }; };
      const a = account(); a.files.push({ id: 'F', headRevisionId: 'r', text: JSON.stringify({ app: 'lamplight-budget', v: 1, bills: [] }) }); await go(a); assert.equal(a.files.length, 1); assert.equal(a.props.BUDGET_FILE, 'F');
      const g = account(); g.noDrive = true; const { p, shot } = await go(g); assert.equal(g.props.BUDGET_FILE, undefined); await p.click('#budget .go'); await p.locator('text=Drive is off').waitFor(); await shot('4-budget'); g.noDrive = false; await p.click('#budget .go'); await p.locator('text=Parents have it in the Budget tab').waitFor(); assert.equal(g.files.length, 1);
    }),
    check('closing the page halfway: it opens again and picks up where it was', async () => { const g = account(); g.private = true; let a = await page(g); await people(a.p, [['Anna', 'parent']]); await a.p.click('#toCals'); await a.p.click('#save'); await a.p.locator('text=set to Anyone').waitFor(); g.private = false; a = await page(g); await a.p.waitForSelector('#s1.on'); assert.equal(await a.p.locator('.nm').first().inputValue(), 'Anna'); await a.p.click('#toCals'); await a.p.click('#save'); await a.p.waitForSelector('#s4.on'); assert.equal(Object.keys(JSON.parse(g.props.KEYS)).length, 2); }),
    check('from a copied Sheet, before it’s deployed: asks for the address, and refuses a wrong one', async () => { const g = account(); g.exec = ''; const { p } = await page(g); await people(p, [['Anna', 'parent']]); await p.click('#toCals'); await p.click('#save'); await p.waitForSelector('#s3.on'); await p.fill('#url', 'https://example.com'); await p.click('#fin'); await p.locator('text=isn’t the web app address').waitFor(); await p.fill('#url', EXEC); await p.click('#fin'); await p.waitForSelector('#s4.on'); }),
    check('a different time zone is pointed out; the same one isn’t', async () => { const a = await page(account(), {}, { timezoneId: 'America/Chicago' }); await a.p.waitForSelector('#tz:visible'); const b = await page(account({ tz: 'America/Detroit' })); await b.p.waitForSelector('#s1.on'); assert.equal(await b.p.locator('#tz').isVisible(), false); }),
    check('a family already set up: nothing open to strangers, and changing people keeps everything else', async () => {
      const cals = [{ id: 'dad@x', name: 'Dad', color: '#1' }, { id: '', name: 'Mom', color: '#2' }, { id: 'primary', name: 'Family', color: '#3' }, { id: 'church@x', name: 'Church', color: '#4' }, { id: 'work@x', name: 'Work', color: '#5' }, { id: '', name: 'Bills', color: '#6' }];
      const g = account({ props: { KEYS: JSON.stringify({ k1: { name: 'Board', role: 'board' }, k2: { name: 'Dad', role: 'parent' }, k3: { name: 'Mom', role: 'parent' } }), CONFIG_JSON: JSON.stringify({ PEOPLE: [{ name: 'Dad', role: 'parent' }, { name: 'Mom', role: 'parent' }], CALENDARS: cals, FORWARD_FROM: ['a@b.co'], STAR_GOAL: 33 }) } }); g.cals.push({ id: 'dad@x', name: 'D' });
      assert.match(g.open().text, /already set up/); assert.equal(g.props.SETUP_KEY, undefined); for (const fn of ['getSetupState', 'familyLinks', 'emailFamilyLinks', 'setupCalendars', 'setupBudget', 'closeSetup']) for (const t of [undefined, '', 'undefined', 'x']) assert.throws(() => g.call(fn, [t]), /out of date/); assert.throws(() => g.call('saveFamilySetup', [{ people: [] }, '']), /out of date/); assert.throws(() => g.call('finishSetup', [EXEC, '']), /out of date/); assert.equal(g.open({ action: 'undo', t: 'x' }).html, undefined); assert.match(g.open({ key: 'zzz' }).text, /unauthorized/);
      g.fresh().setupLink(); assert.match(g.log, /setup=\w{40}/); const { p } = await page(g, { setup: key(g) }); await p.waitForSelector('#s4.on'); await p.click('#edit'); await p.click('#addP'); await p.locator('.nm').last().fill('Lily'); await p.click('#toCals'); await p.click('#save'); await p.waitForSelector('#s4.on');
      assert.equal(g.props.BUDGET_FILE, undefined); assert.equal(g.files.length, 0); assert.equal(await p.locator('#budget .go').innerText(), 'Turn on the budget');      // only a new family gets it on its own
      const c = cfg(g); assert.deepEqual(c.CALENDARS, [cals[0], cals[1], { id: '', name: 'Lily', color: '#7A4CD0' }, ...cals.slice(2)]); assert.equal(c.STAR_GOAL, 33); assert.deepEqual(c.FORWARD_FROM, ['a@b.co']); const k = JSON.parse(g.props.KEYS); assert.equal(k.k2.name, 'Dad'); assert.equal(Object.keys(k).length, 4);
    }),
  ]);
  await browser.close(); console.log(bad ? `\n${bad} failed` : '\nAll setup checks passed'); process.exit(bad ? 1 : 0);
})();
