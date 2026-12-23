/**
 * Heisei Japanese Spa – booking backend (Google Apps Script)
 * Saves each booking into this Google Sheet, one tab per date, and emails the owner.
 * Setup steps are in SETUP.md.
 */

// ====== SETTINGS (safe to edit) ======
const OWNER_EMAIL = '';          // e.g. 'heiseispa@gmail.com'. Leave empty to skip email alerts.
const TIMEZONE = 'Asia/Manila';
const OPEN_HOUR = 13, CLOSE_HOUR = 24; // first start 1 PM; a service may run until midnight (last call is set on the website, config.js)
const CAPACITY = { bed: 6, seat: 6, staff: 9 };
// Staff names for the Staff dropdown, e.g. ['Ana', 'Joy', 'Mae']. Leave empty to type names freely.
const STAFF_NAMES = [];
const PAYMENT_TYPES = ['Cash', 'GCash', 'BDO'];
const STAFF_PIN = '';  // PIN for the staff page (heiseispa.github.io/desk.html), e.g. '4821'. Empty = staff page is off.
const KEEP_DAYS = 3;   // day tabs older than this many days are moved into the logbook every night
// =====================================

// Phone-first order: the first 4 columns fit on a phone screen.
const HEADERS = ['Time', 'Name', 'Service', 'Status', 'Staff', 'Payment', 'Mobile', 'Length', 'Price', 'Note', 'Booked at', '_start', '_min', '_res', '_id'];
const C = { status: 4, staff: 5, pay: 6, price: 9, start: 12 }; // column numbers (A = 1)

function doGet(e) {
  try {
    const date = String(e.parameter.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ ok: false, error: 'bad date' });
    return json({ ok: true, bookings: readDay(date) });
  } catch (err) { return json({ ok: false, error: String(err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents);
    const staff = pinOk(b.pin);
    if (b.action === 'list' || b.action === 'update' || b.action === 'config' || b.action === 'delete') {
      if (!staff) return json({ ok: false, error: 'pin' });
      if (b.action === 'config') return json({ ok: true, staff: STAFF_NAMES, payments: PAYMENT_TYPES });
      if (b.action === 'list') return json({ ok: true, rows: listDay(String(b.date)) });
      if (b.action === 'delete') return json(deleteRow(String(b.date), String(b.id)));
      return json(updateRow(String(b.date), String(b.id), b.fields || {}));
    }
    // the website sends one id per booking: if the same id comes again (weak signal, tapped twice), it is already saved
    const seen = CacheService.getScriptCache(), idKey = b.id ? 'book:' + String(b.id).slice(0, 60) : '';
    if (idKey && seen.get(idKey)) return json({ ok: true, repeat: true });
    const start = Number(b.start);
    const guests = Math.max(1, Math.min(4, Number(b.guests) || 1));
    // time blocks for one person: [{ res, off, min }] (older website versions send just min + res)
    const segs = Array.isArray(b.segs) && b.segs.length ? b.segs.slice(0, 3).map(x => ({ res: String(x.res), off: Number(x.off), min: Number(x.min) }))
                                                         : [{ res: String(b.res), off: 0, min: Number(b.min) }];
    const min = segs.reduce((t, x) => Math.max(t, x.off + x.min), 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json({ ok: false, error: 'bad date' });
    if (segs.some(x => !(x.res === 'bed' || x.res === 'seat') || !(x.off >= 0) || !(x.min >= 10))) return json({ ok: false, error: 'bad service' });
    if (!(min >= 30 && min <= 360) || start < OPEN_HOUR * 60 || start + min > CLOSE_HOUR * 60) return json({ ok: false, error: 'bad time' });
    const name = clean(b.name, 60), phone = String(b.phone || '').replace(/[^0-9+]/g, '').slice(0, 20);
    if (!staff && (name.length < 2 || !/^(09\d{9}|\+639\d{9})$/.test(phone))) return json({ ok: false, error: 'bad contact' });
    if (staff && name.length < 1) return json({ ok: false, error: 'bad contact' });

    // capacity check: every 10 minutes, for every guest
    const u = usage(readDay(b.date));
    for (const sg of segs) for (let t = floor10(start + sg.off); t < start + sg.off + sg.min; t += 10) {
      const k = u[t] || { bed: 0, seat: 0, staff: 0 };
      if (!(staff && b.force) && (k[sg.res] + guests > CAPACITY[sg.res] || k.staff + guests > CAPACITY.staff)) return json({ ok: false, error: 'full' });
    }

    const sh = dayTab(b.date);
    const now = Utilities.formatDate(new Date(), TIMEZONE, 'MMM d, h:mm a');
    const code = segs.map(x => x.res + ':' + x.off + ':' + x.min).join('|');
    const service = clean(b.service, 200), note = clean(b.note, 300);
    for (let g = 1; g <= guests; g++) {   // one row per person, so each gets their own staff and payment
      const who = g === 1 ? name : name + ' (guest ' + g + ')';
      sh.appendRow([hm(start), who, service, staff && b.walkin ? 'Arrived' : 'Booked', '', '', phone ? "'" + phone : '', lenText(min), Number(b.price || 0), note, now, start, min, code, Utilities.getUuid().slice(0, 8)]);
    }
    if (idKey) seen.put(idKey, '1', 21600); // remember for 6 hours
    const last = sh.getLastRow();
    if (last > 2) sh.getRange(2, 1, last - 1, HEADERS.length).sort({ column: C.start, ascending: true });

    if (OWNER_EMAIL && !(staff && b.walkin)) {
      MailApp.sendEmail(OWNER_EMAIL, 'New booking: ' + b.date + ' ' + hm(start) + ' – ' + name + (guests > 1 ? ' +' + (guests - 1) : ''),
        (guests > 1 ? guests + ' people · ' : '') + service + ' (' + lenText(min) + ')\n' + b.date + ' at ' + hm(start) + '\n' + name + ' · ' + phone + (note ? '\nNote: ' + note : '') +
        '\n\nOpen the sheet: ' + SpreadsheetApp.getActive().getUrl());
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally { lock.releaseLock(); }
}

/* ================= Staff page (desk.html) ================= */
function pinOk(pin) {
  if (!STAFF_PIN || !pin) return false;
  const cache = CacheService.getScriptCache(), fails = Number(cache.get('pinfails') || 0);
  if (fails >= 10) return false;                       // too many wrong tries: locked for 10 minutes
  if (String(pin) === String(STAFF_PIN)) return true;
  cache.put('pinfails', String(fails + 1), 600);
  return false;
}

function listDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const sh = SpreadsheetApp.getActive().getSheetByName(tabName(date));
  if (!sh || sh.getLastRow() < 2) return [];
  const range = sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length), vals = range.getValues();
  let changed = false;
  vals.forEach(r => { if (r[1] !== '' && !r[14]) { r[14] = Utilities.getUuid().slice(0, 8); changed = true; } });
  if (changed) sh.getRange(2, 15, vals.length, 1).setValues(vals.map(r => [r[14]]));
  return vals.filter(r => r[1] !== '').map(r => ({
    id: r[14], time: hm(Number(r[11])), name: r[1], service: r[2], status: r[3], staff: r[4], payment: r[5],
    mobile: String(r[6]), length: r[7], price: Number(r[8]) || 0, note: r[9], start: Number(r[11]), min: Number(r[12]) || 0
  }));
}

function updateRow(date, id, f) {
  const sh = SpreadsheetApp.getActive().getSheetByName(tabName(date));
  if (!sh || sh.getLastRow() < 2) return { ok: false, error: 'not found' };
  const ids = sh.getRange(2, 15, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(id); if (i < 0) return { ok: false, error: 'not found' };
  const row = i + 2;
  if ('status' in f && ['Booked', 'Arrived', 'Done', 'No-show', 'Cancelled'].indexOf(f.status) > -1) {
    sh.getRange(row, C.status).setValue(f.status);
    if (f.status === 'Cancelled' || f.status === 'No-show') { sh.getRange(row, C.pay).setValue(''); delete f.payment; } // no payment is recorded for these
  }
  const curStatus = String(sh.getRange(row, C.status).getValue());
  if (f.payment && (curStatus === 'Cancelled' || curStatus === 'No-show')) return { ok: false, error: 'cancelled' };
  if ('start' in f) {   // staff moved the start time
    const st = Math.round(Number(f.start));
    if (!(st >= 0 && st < 24 * 60) || st % 5) return { ok: false, error: 'bad time' };
    sh.getRange(row, 1).setValue(hm(st)); sh.getRange(row, C.start).setValue(st);
  }
  if ('staff' in f) sh.getRange(row, C.staff).setValue(clean(f.staff, 120)); // one or more names, "Ana, Mae"
  if ('payment' in f && (f.payment === '' || PAYMENT_TYPES.indexOf(f.payment) > -1)) sh.getRange(row, C.pay).setValue(f.payment);
  if ('price' in f && Number(f.price) >= 0) sh.getRange(row, C.price).setValue(Number(f.price));
  if (Array.isArray(f.items) && f.items.length && f.items.length <= 12) {   // order edited at the desk (cart): replace the whole order
    const items = f.items.map(x => ({ name: clean(x.name, 80), price: Math.max(0, Number(x.price) || 0), min: Math.max(0, Math.min(240, Number(x.min) || 0)), res: x.res === 'seat' ? 'seat' : 'bed' })).filter(x => x.name);
    if (!items.length) return { ok: false, error: 'empty order' };
    let off = 0; const segs = [];
    items.forEach(x => { if (!x.min) return; const last = segs[segs.length - 1];
      if (last && last.res === x.res) last.min += x.min; else segs.push({ res: x.res, off, min: x.min }); off += x.min; });
    const total = items.reduce((t, x) => t + x.price, 0), mins = Math.max(off, 10);
    sh.getRange(row, 3).setValue(items.map(x => x.name).join(' + '));
    sh.getRange(row, C.price).setValue(total);
    sh.getRange(row, 8).setValue(lenText(mins));
    sh.getRange(row, 13).setValue(mins);
    sh.getRange(row, 14).setValue(segs.length ? segs.map(s => s.res + ':' + s.off + ':' + s.min).join('|') : 'bed:0:' + mins);
    return { ok: true, order: { service: items.map(x => x.name).join(' + '), price: total, length: lenText(mins), min: mins } };
  }
  if (f.add && f.add.name) {   // extra item added at the desk: append to service, price and time
    const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    const add = { name: clean(f.add.name, 80), price: Math.max(0, Number(f.add.price) || 0), min: Math.max(0, Math.min(180, Number(f.add.min) || 0)), res: f.add.res === 'seat' ? 'seat' : 'bed' };
    const oldMin = Number(r[12]) || 0, code = String(r[13]);
    const segs = code.indexOf(':') > -1 ? code : code + ':0:' + oldMin;
    sh.getRange(row, 3).setValue(String(r[2]) + ' + ' + add.name);
    sh.getRange(row, C.price).setValue((Number(r[8]) || 0) + add.price);
    if (add.min) {
      sh.getRange(row, 8).setValue(lenText(oldMin + add.min));
      sh.getRange(row, 13).setValue(oldMin + add.min);
      sh.getRange(row, 14).setValue(segs + '|' + add.res + ':' + oldMin + ':' + add.min);
    }
  }
  return { ok: true };
}

/** Staff page "Delete": removes a booking row completely (for duplicates). */
function deleteRow(date, id) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(tabName(date));
    if (!sh || sh.getLastRow() < 2) return { ok: false, error: 'not found' };
    const ids = sh.getRange(2, 15, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
    const i = ids.indexOf(id); if (i < 0) return { ok: false, error: 'not found' };
    sh.deleteRow(i + 2);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/**
 * Used by the Overview tab: earnings per staff for one day.
 * A booking can have more than one staff ("Ana, Mae"): each gets an equal share of its price.
 * @customfunction
 */
function STAFF_EARNINGS(rows) {
  const t = {};
  (rows || []).forEach(r => {
    if (!r[1] || !r[5] || r[3] === 'Cancelled' || r[3] === 'No-show') return; // only paid, real visits
    const names = String(r[4]).split(',').map(x => x.trim()).filter(Boolean); if (!names.length) return;
    const share = (Number(r[8]) || 0) / names.length;
    names.forEach(n => { const k = t[n] || (t[n] = [n, 0, 0]); k[1]++; k[2] += share; });
  });
  const out = Object.keys(t).map(k => [t[k][0], t[k][1], Math.round(t[k][2])]).sort((a, b) => b[2] - a[2]);
  if (!out.length) return 'No paid bookings with a staff name yet';
  return [['Staff', 'Customers', 'Earned']].concat(out);
}

const floor10 = n => Math.floor(n / 10) * 10; // a 3:05 start also uses the 3:00 block
function usage(list) {
  const u = {};
  list.forEach(x => x.segs.forEach(sg => { for (let t = floor10(x.start + sg.off); t < x.start + sg.off + sg.min; t += 10) { const k = u[t] || (u[t] = { bed: 0, seat: 0, staff: 0 }); k[sg.res]++; k.staff++; } }));
  return u;
}

/** Bookings for one day (no personal details), skipping rows marked Cancelled. */
function readDay(date) {
  const sh = SpreadsheetApp.getActive().getSheetByName(tabName(date));
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues()
    .filter(r => String(r[3]).toLowerCase().indexOf('cancel') === -1 && String(r[3]) !== 'No-show' && r[11] !== '') // cancelled and no-show free their slot
    .map(r => {
      const code = String(r[13]), start = Number(r[11]);
      const segs = code.indexOf(':') > -1 ? code.split('|').map(p => { const q = p.split(':'); return { res: q[0], off: Number(q[1]), min: Number(q[2]) }; })
                                          : [{ res: code, off: 0, min: Number(r[12]) }];
      return { start, segs };
    });
}

/** Tab name like "2026-12-21 Mon". Creates a phone-friendly tab the first time. */
function tabName(date) {
  const [y, m, d] = date.split('-').map(Number);
  return date + ' ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(y, m - 1, d).getDay()];
}
function dayTab(date) {
  const ss = SpreadsheetApp.getActive(), name = tabName(date);
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  // keep tabs in date order
  const tabs = ss.getSheets(); let index = tabs.length;
  for (let i = 0; i < tabs.length; i++) { if (/^\d{4}-\d{2}-\d{2}/.test(tabs[i].getName()) && tabs[i].getName() > name) { index = i; break; } }
  sh = ss.insertSheet(name, index);
  formatTab(sh);
  return sh;
}

/** Phone-friendly look: big text, frozen header and time, wrapped service, Status dropdown with colors. */
function formatTab(sh) {
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#1C1A18').setFontColor('#FBFAF7');
  sh.setFrozenRows(1); sh.setFrozenColumns(1);
  sh.setRowHeight(1, 34);
  sh.getRange('A:A').setNumberFormat('@');   // keep times as plain text like 12:30 PM
  sh.getRange('A:K').setFontSize(13).setVerticalAlignment('middle').setWrap(true);
  sh.getRange('A:A').setFontWeight('bold');
  [72, 110, 150, 100, 100, 90, 120, 70, 80, 170, 120].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.setRowHeights(2, 199, 44);
  sh.hideColumns(12, 4);
  sh.getRange('I2:I500').setNumberFormat('₱#,##0');
  const status = SpreadsheetApp.newDataValidation().requireValueInList(['Booked', 'Arrived', 'Done', 'No-show', 'Cancelled'], true).build();
  sh.getRange('D2:D500').setDataValidation(status);
  sh.getRange('F2:F500').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PAYMENT_TYPES, true).build());
  if (STAFF_NAMES.length) sh.getRange('E2:E500').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STAFF_NAMES, true).setAllowInvalid(true).build());
  else sh.getRange('E2:E500').clearDataValidations();
  const r = sh.getRange('A2:K500'), f = t => SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(t).setRanges([r]);
  sh.setConditionalFormatRules([
    f('=$D2="Cancelled"').setBackground('#EEEEEE').setFontColor('#999999').setStrikethrough(true).build(),
    f('=$D2="No-show"').setBackground('#F6E3E3').build(),
    f('=$D2="Done"').setBackground('#E5F2E8').build(),
    f('=$D2="Arrived"').setBackground('#FCEFF2').build()
  ]);
}

/** Re-apply the phone layout to every date tab, rebuild Overview, and turn on the nightly archive. */
function fixAllTabs() {
  SpreadsheetApp.getActive().getSheets().forEach(sh => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(sh.getName())) return;
    if (sh.getRange(1, 5).getValue() !== 'Staff') {          // older layout: add Staff + Payment after Status
      sh.insertColumnsAfter(4, 2);
      const n = sh.getLastRow() - 1;
      if (n > 0) {
        const pr = sh.getRange(2, C.price, n, 1);
        pr.setValues(pr.getValues().map(r => [Number(String(r[0]).replace(/[^0-9.]/g, '')) || 0]));
      }
    }
    formatTab(sh);
  });
  const old = SpreadsheetApp.getActive().getSheetByName('Today'); if (old) SpreadsheetApp.getActive().deleteSheet(old);
  makeOverviewTab();
  installArchiveTrigger();
}

/** "Overview" tab: earnings for one day (today by default), split Cash / GCash / BDO, and per staff. */
function makeOverviewTab() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TIMEZONE);
  let sh = ss.getSheetByName('Overview') || ss.insertSheet('Overview', 0);
  ss.setActiveSheet(sh); ss.moveActiveSheet(1);
  sh.clear(); sh.clearConditionalFormatRules();
  const T = '"\'"&TEXT($B$2,"yyyy-mm-dd")&" "&CHOOSE(WEEKDAY($B$2),"Sun","Mon","Tue","Wed","Thu","Fri","Sat")&"\'!"';
  const col = c => 'INDIRECT(' + T + '&"' + c + '2:' + c + '")';
  const KEY = 'TEXT($B$2,"yyyy-mm-dd")&" "&CHOOSE(WEEKDAY($B$2),"Sun","Mon","Tue","Wed","Thu","Fri","Sat")';
  const old = n => 'IFERROR(VLOOKUP(' + KEY + ',\'Daily totals\'!A:I,' + n + ',FALSE),0)'; // archived days
  const sumPay = (t, n) => '=IFERROR(SUMIFS(' + col('I') + ',' + col('F') + ',"' + t + '",' + col('D') + ',"<>Cancelled",' + col('D') + ',"<>No-show")+0*ROWS(' + col('A') + '),' + old(n) + ')';
  sh.getRange('A1').setValue('Overview').setFontSize(18).setFontWeight('bold');
  sh.getRange('A2:B2').setValues([['Day', '']]);
  sh.getRange('B2').setFormula('=TODAY()').setNumberFormat('ddd, mmm d, yyyy').setBackground('#FFF4D6');
  sh.getRange('C2').setValue('← type another date to see that day').setFontColor('#888888');
  sh.getRange('A4:B10').setValues([['Total earned', ''], ['Cash', ''], ['GCash', ''], ['BDO bank transfer', ''], ['Customers paid', ''], ['Not paid yet', ''], ['Cancelled / No-show', '']]);
  sh.getRange('B4').setFormula('=B5+B6+B7');
  sh.getRange('B5').setFormula(sumPay('Cash', 3));
  sh.getRange('B6').setFormula(sumPay('GCash', 4));
  sh.getRange('B7').setFormula(sumPay('BDO', 5));
  sh.getRange('B8').setFormula('=IFERROR(COUNTIFS(' + col('F') + ',"?*",' + col('D') + ',"<>Cancelled",' + col('D') + ',"<>No-show"),' + old(6) + ')');
  sh.getRange('B9').setFormula('=IFERROR(COUNTIFS(' + col('B') + ',"?*",' + col('F') + ',"",' + col('D') + ',"<>Cancelled",' + col('D') + ',"<>No-show"),' + old(9) + ')');
  sh.getRange('B10').setFormula('=IFERROR(COUNTIF(' + col('D') + ',"Cancelled")+COUNTIF(' + col('D') + ',"No-show"),' + old(7) + '+' + old(8) + ')');
  sh.getRange('B4:B7').setNumberFormat('₱#,##0');
  sh.getRange('A4:B4').setFontWeight('bold').setFontSize(16);
  sh.getRange('A12').setValue('By staff').setFontSize(15).setFontWeight('bold');
  sh.getRange('A13').setFormula('=IFERROR(STAFF_EARNINGS(INDIRECT(' + T + '&"A2:I")),IF(ISERROR(ROWS(' + col('A') + ')),"Archived day: see its Log tab","No paid bookings with a staff name yet"))');
  sh.getRange('C14:C40').setNumberFormat('₱#,##0');
  sh.getRange('A:C').setFontSize(13).setVerticalAlignment('middle');
  sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 120);
  sh.setRowHeights(1, 40, 36);
}

/* ================= Logbook / archive =================
 * Every night at 3 AM, day tabs older than KEEP_DAYS are:
 *   1. copied row by row into a monthly log tab, e.g. "Log 2026-12" (with a Date column), and
 *   2. summed into one line on the "Daily totals" tab (total, cash, gcash, customers…),
 * then the day tab is deleted so the tab bar stays short. Nothing is lost.
 * You can also run archiveOldDays by hand from the editor.
 */
function archiveOldDays() {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActive();
    const cutoff = Utilities.formatDate(new Date(Date.now() - KEEP_DAYS * 86400000), TIMEZONE, 'yyyy-MM-dd');
    const tabs = ss.getSheets().filter(sh => /^\d{4}-\d{2}-\d{2} /.test(sh.getName()) && sh.getName().slice(0, 10) < cutoff)
                               .sort((a, b) => a.getName() < b.getName() ? -1 : 1);
    tabs.forEach(sh => {
      const date = sh.getName().slice(0, 10), day = sh.getName().slice(11);
      const n = sh.getLastRow() - 1;
      const rows = n > 0 ? sh.getRange(2, 1, n, 11).getValues().filter(r => r[1] !== '') : [];
      // 1. monthly log
      if (rows.length) {
        const log = logTab('Log ' + date.slice(0, 7));
        log.getRange(log.getLastRow() + 1, 1, rows.length, 12).setValues(rows.map(r => [date + ' ' + day].concat(r)));
      }
      // 2. daily totals
      const paid = rows.filter(r => r[5] !== '' && r[3] !== 'Cancelled' && r[3] !== 'No-show'), sum = t => paid.filter(r => r[5] === t).reduce((a, r) => a + (Number(r[8]) || 0), 0);
      const cash = sum('Cash'), gcash = sum('GCash'), bdo = sum('BDO');
      const totals = totalsTab();
      totals.appendRow([date + ' ' + day, cash + gcash + bdo, cash, gcash, bdo, paid.length,
        rows.filter(r => r[3] === 'No-show').length, rows.filter(r => r[3] === 'Cancelled').length,
        rows.filter(r => r[5] === '' && r[3] !== 'Cancelled' && r[3] !== 'No-show').length]);
      // 3. remove the day tab
      ss.deleteSheet(sh);
    });
  } finally { lock.releaseLock(); }
}

function logTab(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name); if (sh) return sh;
  sh = ss.insertSheet(name, ss.getSheets().length);
  sh.getRange(1, 1, 1, 12).setValues([['Date'].concat(HEADERS.slice(0, 11))]).setFontWeight('bold').setBackground('#1C1A18').setFontColor('#FBFAF7');
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  sh.getRange('J:J').setNumberFormat('₱#,##0');
  [120, 72, 110, 150, 90, 90, 80, 110, 70, 80, 160, 120].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  return sh;
}

function totalsTab() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('Daily totals');
  if (sh) {
    // Older sheets had no BDO column: add it after GCash.
    if (sh.getRange('E1').getValue() !== 'BDO') {
      sh.insertColumnAfter(4);
      sh.getRange('E1').setValue('BDO').setFontWeight('bold').setBackground('#1C1A18').setFontColor('#FBFAF7');
      if (sh.getLastRow() > 1) sh.getRange(2, 5, sh.getLastRow() - 1, 1).setValue(0);
      sh.getRange('E:E').setNumberFormat('₱#,##0');
    }
    return sh;
  }
  sh = ss.insertSheet('Daily totals', Math.min(1, ss.getSheets().length));
  sh.getRange(1, 1, 1, 9).setValues([['Date', 'Total', 'Cash', 'GCash', 'BDO', 'Customers paid', 'No-shows', 'Cancelled', 'Not marked paid']])
    .setFontWeight('bold').setBackground('#1C1A18').setFontColor('#FBFAF7').setWrap(true);
  sh.setFrozenRows(1); sh.setFrozenColumns(1);
  sh.getRange('B:E').setNumberFormat('₱#,##0');
  sh.getRange('A:I').setFontSize(13);
  [120, 90, 90, 90, 90, 90, 80, 80, 90].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  return sh;
}

/** Runs archiveOldDays every night around 3 AM. Safe to run more than once. */
function installArchiveTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'archiveOldDays').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('archiveOldDays').timeBased().everyDays(1).atHour(3).inTimezone(TIMEZONE).create();
  totalsTab();
}

function hm(mins) { const h = Math.floor(mins / 60), m = mins % 60; return (h % 12 || 12) + ':' + ('0' + m).slice(-2) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function lenText(m) { if (m < 60) return m + ' mins'; if (m === 60) return '1 hr'; if (m % 30 === 0) return (m / 60) + ' hrs'; const h = Math.floor(m / 60); return h + (h > 1 ? ' hrs ' : ' hr ') + (m % 60) + ' mins'; }
function clean(v, n) { return String(v || '').replace(/^[=+\-@]+/, '').trim().slice(0, n); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Run this once from the editor to allow email and sheet access. */
function setup() { SpreadsheetApp.getActive(); if (OWNER_EMAIL) MailApp.getRemainingDailyQuota(); fixAllTabs(); }
