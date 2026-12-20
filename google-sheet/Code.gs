/**
 * Heisei Japanese Spa – booking backend (Google Apps Script)
 * Saves each booking into this Google Sheet, one tab per date, and emails the owner.
 * Setup steps are in SETUP.md.
 */

// ====== SETTINGS (safe to edit) ======
const OWNER_EMAIL = '';          // e.g. 'heiseispa@gmail.com'. Leave empty to skip email alerts.
const TIMEZONE = 'Asia/Manila';
const OPEN_HOUR = 12, CLOSE_HOUR = 23;
const CAPACITY = { bed: 6, seat: 6, staff: 9 };
// =====================================

const HEADERS = ['Time', 'Service', 'Length', 'Price', 'Name', 'Mobile', 'Note', 'Status', 'Booked at', '_start', '_min', '_res'];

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
    const start = Number(b.start), min = Number(b.min), res = String(b.res);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json({ ok: false, error: 'bad date' });
    if (!(res in CAPACITY) || res === 'staff') return json({ ok: false, error: 'bad service' });
    if (!(min >= 30 && min <= 180) || start < OPEN_HOUR * 60 || start + min > CLOSE_HOUR * 60) return json({ ok: false, error: 'bad time' });
    const name = clean(b.name, 60), phone = String(b.phone || '').replace(/[^0-9+]/g, '').slice(0, 20);
    if (name.length < 2 || !/^(09\d{9}|\+639\d{9})$/.test(phone)) return json({ ok: false, error: 'bad contact' });

    // capacity check
    const u = {};
    readDay(b.date).forEach(x => { for (let t = x.start; t < x.start + x.min; t += 30) { const k = u[t] || (u[t] = { bed: 0, seat: 0, staff: 0 }); k[x.res]++; k.staff++; } });
    for (let t = start; t < start + min; t += 30) {
      const k = u[t] || { bed: 0, seat: 0, staff: 0 };
      if (k[res] >= CAPACITY[res] || k.staff >= CAPACITY.staff) return json({ ok: false, error: 'full' });
    }

    const sh = dayTab(b.date);
    const now = Utilities.formatDate(new Date(), TIMEZONE, 'MMM d, h:mm a');
    sh.appendRow([hm(start), clean(b.service, 80), lenText(min), '₱' + Number(b.price || 0), name, "'" + phone, clean(b.note, 300), 'Booked', now, start, min, res]);
    const last = sh.getLastRow();
    if (last > 2) sh.getRange(2, 1, last - 1, HEADERS.length).sort({ column: 10, ascending: true });

    if (OWNER_EMAIL) {
      MailApp.sendEmail(OWNER_EMAIL, 'New booking: ' + b.date + ' ' + hm(start) + ' – ' + name,
        clean(b.service, 80) + ' (' + lenText(min) + ')\n' + b.date + ' at ' + hm(start) + '\n' + name + ' · ' + phone + (b.note ? '\nNote: ' + clean(b.note, 300) : '') +
        '\n\nOpen the sheet: ' + SpreadsheetApp.getActive().getUrl());
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally { lock.releaseLock(); }
}

/** Bookings for one day (no personal details), skipping rows marked Cancelled. */
function readDay(date) {
  const sh = SpreadsheetApp.getActive().getSheetByName(tabName(date));
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues()
    .filter(r => String(r[7]).toLowerCase().indexOf('cancel') === -1 && r[9] !== '')
    .map(r => ({ start: Number(r[9]), min: Number(r[10]), res: String(r[11]) }));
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
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#1C1A18').setFontColor('#FBFAF7');
  sh.setFrozenRows(1); sh.setFrozenColumns(1);
  sh.getRange('A:I').setFontSize(12).setVerticalAlignment('middle');
  [80, 190, 70, 70, 130, 120, 160, 95, 120].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.hideColumns(10, 3);
  const status = SpreadsheetApp.newDataValidation().requireValueInList(['Booked', 'Arrived', 'Done', 'No-show', 'Cancelled'], true).build();
  sh.getRange('H2:H500').setDataValidation(status);
  const rules = [
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$H2="Cancelled"').setBackground('#EEEEEE').setFontColor('#888888').setRanges([sh.getRange('A2:I500')]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$H2="Done"').setBackground('#E7F3EA').setRanges([sh.getRange('A2:I500')]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$H2="Arrived"').setBackground('#FCEFF2').setRanges([sh.getRange('A2:I500')]).build()
  ];
  sh.setConditionalFormatRules(rules);
  return sh;
}

function hm(mins) { const h = Math.floor(mins / 60), m = mins % 60; return (h % 12 || 12) + ':' + ('0' + m).slice(-2) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function lenText(m) { return m < 60 ? m + ' mins' : (m === 60 ? '1 hr' : (m / 60) + ' hrs'); }
function clean(v, n) { return String(v || '').replace(/^[=+\-@]+/, '').trim().slice(0, n); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Run this once from the editor to allow email and sheet access. */
function setup() { SpreadsheetApp.getActive(); if (OWNER_EMAIL) MailApp.getRemainingDailyQuota(); }
