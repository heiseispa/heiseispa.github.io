/* Heisei Japanese Spa – shared settings for the website (index.html) and staff page (desk.html). */
/* ============ SETTINGS (safe to edit) ============ */
// Paste the Web app URL from Google Apps Script here (see SETUP.md). Leave empty for preview mode.
const BOOKING_URL = 'https://script.google.com/macros/s/AKfycbxytMGe5E0kotkWjwTSRqK5nw4Ad6sEH6b57mEP7-AKZkAZ3IqMFAR42gI9ir1Cs_5f3g/exec';
const OPEN_HOUR = 13;                     // first booking at 1 PM
const LAST_CALL_HOUR = 19;                // last call (latest START time) on normal days: 7 PM
// Special days, e.g. holidays: a different last call for that date only (24h clock). Old lines can be deleted any time.
const LAST_CALL = { '2026-12-21': 20 };   // Mon Dec 21 holiday: last call 8 PM
const CLOSE_HOUR = 24;                    // a service that starts by last call may run until midnight
function lastCallMin(date) { return (LAST_CALL[date] != null ? LAST_CALL[date] : LAST_CALL_HOUR) * 60; }
function hoursText(date) { const h = (LAST_CALL[date] != null ? LAST_CALL[date] : LAST_CALL_HOUR); return 'Open 1 PM · last call ' + ((h % 12) || 12) + ' PM'; }
const DAYS_AHEAD = 14;                    // how many days customers can book ahead
const CAPACITY = { bed: 6, seat: 6, staff: 9 }; // massage beds, foot spa seats, staff on duty

// Home page slideshow. To add a photo: put it in the photos folder and add a line here.
const PHOTOS = [
  { src: 'photos/sign.jpg', alt: 'The Heisei Japanese Spa sign on the reception wall', pos: 'right center' },
  { src: 'photos/quote-wall.jpg', alt: 'The foot spa room wall: Remain calm and peaceful in the world full of chaos.', pos: 'center' },
  { src: 'photos/lounge.jpg', alt: 'The calm waiting lounge with wooden chairs and shoji doors', pos: 'center 60%' },
  { src: 'photos/storefront.jpg', alt: 'The Heisei Japanese Spa storefront sign at dusk', pos: 'center 55%' }
];
const SLIDE_SECONDS = 4.5;

// res: 'bed' = massage bed, 'seat' = foot spa / nail seat. min = minutes.
// short: true means the "1 hour for ₱499" option is offered.
const GROUPS = [
 { name: 'Best seller', items: [
  { id:'zhen', name:'Zhen Shin Seitai', desc:'Full body massage', min:60, price:499, res:'bed' } ]},
 { name: 'Regular', items: [
  { id:'koshi', name:'Koshi Seitai', desc:'Full body massage, focus on back and hips', min:90, price:699, res:'bed', short:true },
  { id:'senaka', name:'Senaka Seitai', desc:'Full body massage, focus on back and shoulders', min:90, price:699, res:'bed', short:true },
  { id:'ashite', name:'Ashi-te Reflex', desc:'Full body massage + hand and foot reflex', min:90, price:699, res:'bed', short:true },
  { id:'ventoza', name:'Ventoza Seitai', desc:'Full body massage + ventosa', min:90, price:799, res:'bed', short:true },
  { id:'kazan', name:'Kazan Hot Stone', desc:'Full body massage + volcanic hot stone', min:90, price:799, res:'bed', short:true },
  { id:'take', name:'Take Bamboo', desc:'Full body massage + bamboo', min:90, price:799, res:'bed', short:true } ]},
 { name: 'Premium care', items: [
  { id:'kami', name:'Kami & Hada Seitai', desc:'Full body massage + hair spa + body scrub', min:120, price:1199, res:'bed', short:true } ]},
 { name: 'Special', items: [
  { id:'sauna', name:'Sauna Seitai', desc:'Full body massage + sauna', min:120, price:1199, res:'bed', short:true },
  { id:'air', name:'Air Cupping Seitai', desc:'Full body massage + air cupping', min:90, price:799, res:'bed', short:true },
  { id:'mimi', name:'Mimi Seitai', desc:'Full body massage + ear candling', min:90, price:799, res:'bed', short:true } ]},
 { name: 'Japanese foot spa', items: [
  { id:'ftrad', name:'Traditional Foot Spa', desc:'Foot spa and scrub with pedicure', min:60, price:400, res:'seat' },
  { id:'frelax', name:'Foot Spa Relaxation', desc:'Foot spa + manicure, pedicure + foot reflex + lemon', min:60, price:499, res:'seat' },
  { id:'fult', name:'Ultimate Heisei Signature Foot Spa', desc:'Foot scrub + manicure / pedicure + foot reflex + lemon, with Kazan stone massage', min:60, price:699, res:'seat' } ]},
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
