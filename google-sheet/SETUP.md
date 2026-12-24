# Heisei Spa website: setup (about 10 minutes, once)

Do this on a computer if you can. The Google script editor is hard to use on a phone.

## 1. Make the bookings sheet
1. Go to sheets.google.com with the spa's Google account and make a new blank sheet.
2. Name it **Heisei Bookings**.

## 2. Add the booking script
1. In the sheet, open **Extensions > Apps Script**.
2. Delete everything in the editor, then paste all of `Code.gs`.
3. Near the top, put the email that should get new-booking alerts between the quotes:
   `const OWNER_EMAIL = 'youremail@gmail.com';`
4. Click the save icon.
5. Choose **setup** in the function menu at the top and click **Run**. Google asks for permission: click **Review permissions**, pick your account, then **Advanced > Go to project (unsafe) > Allow**. (It says "unsafe" only because you wrote the script yourself.)

## 3. Turn it on
1. Click **Deploy > New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
4. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
5. Send that URL to Claude in the project thread. Claude puts it into the website.

## Updating the script later (keeps the same website link)
1. In the sheet, open **Extensions > Apps Script**. Copy your own `OWNER_EMAIL`, `STAFF_PIN` and `STAFF_NAMES` lines somewhere safe.
2. Select all, delete, and paste the new `Code.gs`. Put your three lines back, then save.
3. Choose **setup** in the function menu and click **Run**. If Google asks for permission, allow it. **Do this before deploying:** without the new permission the script can't read prices or run the robot check.
4. Read the **Execution log** at the bottom. Fix anything marked **TO DO** that you want on.
5. Click **Deploy > Manage deployments**, tap the pencil, set **Version: New version**, and click **Deploy**. The link stays the same.

## Turnstile robot check (optional, free)
1. In Cloudflare, open **Turnstile** and add a widget. Hostname: `heiseispa.github.io`. Mode: **Managed**. You get a Site key and a Secret key.
2. In Apps Script, open **Project Settings** (the gear), then **Script properties**, and add these two:
   - `TURNSTILE_SITE_KEY` with the Site key
   - `TURNSTILE_SECRET_KEY` with the Secret key. Never put this one on the website, in GitHub or in a chat.
3. Go back to the editor and run **checkSetup**. The log should say the robot check is on.
4. Make one test booking on the website, then cancel it.

The check is on only while both keys are there. To turn it off, delete either one. No redeploy is needed for that.

## How the sheet works
- The **Overview** tab, first in the list, shows the day's earnings: total, Cash, GCash, BDO bank transfer, how many paid, and earnings per staff. It shows today; type another date in the yellow cell to see that day.
- Staff fill in **Staff** and **Payment** (Cash / GCash / BDO) on each row. To get a dropdown of staff names, put them in `STAFF_NAMES` at the top of the script.
- Each date gets its own tab, like **2026-12-21 Mon**, made the first time someone books that day. Tabs stay in date order.
- Rows are sorted by time. On a phone you see **Time, Name, Service, Status** without scrolling. Swipe left for mobile number, price and notes.
- Tap a Status cell to pick from the list. Rows change color: pink = Arrived, green = Done, red = No-show, gray and crossed out = Cancelled.
- Change **Status** to Arrived, Done, No-show or Cancelled. A **Cancelled** booking frees its time slot on the website right away.
- To add a phone or walk-in booking so the website knows that slot is taken, it's easiest to book it through the website yourself.

## Staff page
- Staff use **heiseispa.github.io/desk.html** on their phones: see each day's bookings, tap to set Status, Staff and Payment, add walk-ins, and see the day's Cash / GCash / BDO totals.
- Set a PIN of 8 or more digits in `STAFF_PIN` at the top of the script and redeploy. Staff enter it once per phone. After 10 wrong PINs nobody new can sign in for 30 minutes, but phones that are already signed in keep working.
- To change the PIN, edit `STAFF_PIN` and redeploy (New version). Every phone then has to enter the new PIN. Do this when a staff phone is lost or someone leaves.
- Deleted bookings are copied to a hidden tab, **Deleted bookings**. To see it: **View > Hidden sheets**.

## Logbook (automatic archive)
- Every night around 3 AM, day tabs older than 3 days move into a monthly **Log** tab (like **Log 2026-12**), one row per customer with the date added. The day's totals go onto one line of the **Daily totals** tab. Then the day tab is removed, so the tab bar stays short. Nothing is lost.
- The nightly job is switched on when you run **fixAllTabs** (or **setup**). To archive right away, run **archiveOldDays**.
- Change `KEEP_DAYS` at the top of the script to keep more days as separate tabs.
- The Overview tab still works for archived days: type the date and it reads from Daily totals.

## Limits the website follows
6 massage beds, 6 foot spa / nail seats, 9 staff at the same time. Bookings start from 1 PM, last call (latest start) 7 PM, up to 14 days ahead. Holidays go in `LAST_CALL` (0 = closed), `OPEN_AT` and `CLOSE_AT` in config.js.
The script reads services, prices and last call from the website's config.js and checks every online booking against them, so a price is changed in one place only.
One mobile number can make 3 online bookings a day, and the website takes 40 a day in total (`MAX_PER_PHONE` and `MAX_ONLINE` in `Code.gs`). Staff are not limited.
To change beds, seats, staff or opening time, edit the settings at the top of both `config.js` and `Code.gs` (or ask Claude).
