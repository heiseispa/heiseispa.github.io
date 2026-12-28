/* Heisei Japanese Spa – shared settings for the website (index.html) and staff page (desk.html). */
/* ============ SETTINGS (safe to edit) ============ */
// Paste the Web app URL from Google Apps Script here (see SETUP.md). Leave empty for preview mode.
const BOOKING_URL = 'https://script.google.com/macros/s/AKfycbxytMGe5E0kotkWjwTSRqK5nw4Ad6sEH6b57mEP7-AKZkAZ3IqMFAR42gI9ir1Cs_5f3g/exec';
const OPEN_HOUR = 13;                     // first booking at 1 PM
const LAST_CALL_HOUR = 19;                // last call (latest START time) on normal days: 7 PM
// Special days (24h clock). The Google Sheet script reads these too, so keep each list on ONE line. Old dates can be deleted any time.
// LAST_CALL: latest START that day, 0 = closed all day. OPEN_AT: first booking that day. CLOSE_AT: every service must be finished by then.
const LAST_CALL = { '2026-12-24': 18, '2026-12-25': 0, '2026-12-31': 0, '2027-01-01': 0 };
const OPEN_AT = { '2026-12-26': 12, '2026-12-27': 12, '2026-12-28': 12, '2026-12-29': 12, '2026-12-30': 12 };
const CLOSE_AT = { '2026-12-24': 19, '2026-12-26': 22, '2026-12-27': 22, '2026-12-28': 22, '2026-12-29': 22, '2026-12-30': 22 };
const CLOSE_HOUR = 24;                    // on other days, a service that starts by last call may run until midnight
function lastCallMin(date) { return (LAST_CALL[date] != null ? LAST_CALL[date] : LAST_CALL_HOUR) * 60; }
function openMin(date) { return (OPEN_AT[date] != null ? OPEN_AT[date] : OPEN_HOUR) * 60; }
function closeMin(date) { return (CLOSE_AT[date] != null ? CLOSE_AT[date] : CLOSE_HOUR) * 60; }
function isClosed(date) { return LAST_CALL[date] === 0; }
const DAYS_AHEAD = 14;                    // how many days customers can book ahead
const CAPACITY = { bed: 6, seat: 6, staff: 9 }; // massage beds, foot spa seats, staff on duty

// res: 'bed' = massage bed, 'seat' = foot spa / nail seat. min = minutes.
// Names, inclusions and prices follow the spa's printed menus. The website shows name and desc exactly as written here.
// Each package has a fixed length and price (no 1 hr / longer choice).
const GROUPS = [
 { name: 'Best seller', items: [
  { id:'zhen', name:'Zhen Shin Seitai', desc:'Full body massage', min:60, price:499, res:'bed' } ]},
 { name: 'Regular', items: [
  { id:'koshi', name:'Koshi Seitai', desc:'Full body massage, back and hips', min:90, price:699, res:'bed' },
  { id:'senaka', name:'Senaka Seitai', desc:'Full body massage, back and shoulder', min:90, price:699, res:'bed' },
  { id:'ashite', name:'Ashi-te Reflex', desc:'Full body massage + hand and foot reflex', min:90, price:699, res:'bed' },
  { id:'ventoza', name:'Ventoza Seitai', desc:'Full body massage + ventosa', min:90, price:799, res:'bed' },
  { id:'kazan', name:'Kazan Hot Stone', desc:'Full body massage + volcanic hot stone', min:90, price:799, res:'bed' },
  { id:'take', name:'Take Bamboo', desc:'Full body massage + bamboo', min:90, price:799, res:'bed' } ]},
 { name: 'Premium care', items: [
  { id:'kami', name:'Kami & Hada Seitai', desc:'Full body massage + hair spa + body scrub', min:120, price:1199, res:'bed' } ]},
 { name: 'Special', items: [
  { id:'sauna', name:'Sauna Seitai', desc:'Full body massage + sauna', min:120, price:1199, res:'bed' },
  { id:'air', name:'Air Cupping Seitai', desc:'Full body massage + air cupping', min:90, price:799, res:'bed' },
  { id:'mimi', name:'Mimi Seitai', desc:'Full body massage + ear candling', min:90, price:799, res:'bed' } ]},
 { name: 'Japanese foot spa', items: [
  { id:'ftrad', name:'Traditional Foot Spa', desc:'Foot spa and scrub with pedicure', min:60, price:400, res:'seat' },
  { id:'frelax', name:'Foot Spa Relaxation', desc:'Foot spa + manicure pedicure + foot reflex + lemon', min:60, price:499, res:'seat' },
  { id:'fult', name:'Ultimate Heisei Signature Foot Spa', desc:'Foot scrub + manicure / pedicure + foot reflex + lemon with Kazan stone massage', min:60, price:699, res:'seat' } ]},
 { name: 'Basic nail care', items: [
  { id:'nbuff', name:'Nail Buff and Shine', desc:'', min:60, price:180, res:'seat' },
  { id:'ngel', name:'Gel Polish Application', desc:'', min:60, price:350, res:'seat' },
  { id:'nrem', name:'Gel Polish Removal', desc:'', min:60, price:300, res:'seat' } ]},
 { name: 'Add-ons & waxing', addon: true, items: [
  { id:'ear', name:'Ear Candling only', desc:'', min:30, price:200, res:'bed' },
  { id:'hair', name:'Hair Spa only', desc:'', min:30, price:200, res:'bed' },
  { id:'scrub', name:'Body Scrub only', desc:'', min:30, price:300, res:'bed' },
  { id:'uwax', name:'Underarm Wax', desc:'', min:30, price:250, res:'bed' },
  { id:'hwax', name:'Half Legs Wax', desc:'', min:40, price:400, res:'bed' },
  { id:'fwax', name:'Full Legs Wax', desc:'', min:60, price:650, res:'bed' } ]}
];
/* ================================================= */
