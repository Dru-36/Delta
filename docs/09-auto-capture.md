# Bank SMS capture (Android, free)

Bank SMS (and, optionally, alert emails) flow into a small inbox that runs in **your own Google account** at no cost. Delta collects them and files each payment it is sure about by itself ([the rules](06-domain-logic.md#sorting-payments)). The rest wait under **Money › Sort payments** and in the evening review, where one tap on a category files them.

```
Bank SMS ──► MacroDroid (your phone) ──► Apps Script inbox (your Google account) ──► Delta (Money › Sort payments)
Alert email ──────────────────────────► (same inbox, optional)
```

Nothing goes to any third party, and one-time passwords are never stored. Cost: ₹0. MacroDroid's free tier allows 5 macros and this needs one. Apps Script's free limits are far above one person's alerts.

## 1. The inbox (Google Apps Script), on a computer, about 5 minutes

1. Open **https://script.google.com** › **New project**.
2. Delete what's there and paste the whole of [`public/capture-inbox.txt`](../public/capture-inbox.txt), also served at `/capture-inbox.txt` on Delta's site. Save.
3. In the function menu at the top, choose **setup** › **Run**. Approve the access Google asks for; it's your own script.
4. Open **Execution log** and copy the line `Your token: …`. That is your secret token.
5. **Deploy › New deployment**, type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (the token is what keeps it private)
   - **Deploy**, then copy the **Web app URL**, which ends in `/exec`.
6. Your **inbox link** is that URL plus `?token=` and your token. Keep it private: anyone with the link can read your alerts.

## 2. Delta

**Money › Bank SMS capture** › paste the inbox link › **Save and check**. The link is synced, so your other devices collect from the inbox too. The same screen says which account each bank alert means.

## 3. MacroDroid on your Android phone, about 5 minutes

Install **MacroDroid** from the Play Store (free) and allow SMS access. Then **Add macro**:

- **Trigger:** **SMS Received**, any number, any content. There's no word filter on purpose: the inbox keeps only what came from a bank or reads like money moving, and drops the rest without storing it.
- **Constraint (optional):** message content **does not contain** `OTP`, if you'd rather OTPs never leave the phone.
- **Action:** **HTTP Request**, method **POST**, URL = your web app URL ending in `/exec` (no `?token=` here), query parameters `token` = your token, `text` = `[sms_message]`, `sender` = `[sms_number]` (insert the last two from MacroDroid's magic-text menu).

Test it by sending yourself a fake alert from another phone, such as `INR 10.00 debited from A/c XX1234 to TEST SHOP. Axis Bank`. It should appear in the Google Sheet within seconds, and in Delta when Money opens, under **Needs you** or **Filed for you**. Then skip it, or delete the entry if it was filed.

## 4. Optional: card alert emails

Some card spends only arrive by email. In the script, set `GMAIL_QUERY` to your banks' sender domains, then run **installGmailTrigger**. Every 10 minutes the script copies new alert emails into the inbox and labels them `arc-captured` in Gmail.

## 5. Optional: phone times for a habit

A habit can tick itself from **Phone times**: no phone before one time in the morning, and phone down by another that night (Habits › edit the habit › **Ticks itself from** › **Phone times**). MacroDroid sends one message a day, with the first unlock after 04:00, to the same inbox. Only the two times are sent. Delta collects them when it opens, and they never show in Money.

The inbox script must be the current version: see **Updating the script** below. Then add two macros. The time now is `{hour}:{minute}` (24-hour, so 22:05 and not 10:05) and today's date is `{dayofmonth} {month}`. If your version shows those as plain text, pick them from the magic-text menu (**…**) instead.

First create these **global variables** in MacroDroid: `phone_in_use` (Boolean), `phone_sent` (Boolean, set to true), and `phone_last`, `phone_up`, `phone_down`, `phone_day` and `phone_reply` (all String).

**Macro 1: Phone last use**
- **Trigger:** Screen On/Off › **Screen Off**
- **Constraint:** `phone_in_use` is true (so a glance at the lock screen doesn't count)
- **Actions:** set `phone_last` to the time now, then set `phone_in_use` to false

**Macro 2: Phone first unlock**
- **Trigger:** **Screen Unlocked** (some versions say Device Unlocked)
- **Actions**, in this order:
  1. Set `phone_in_use` to true
  2. **If** the time is between 04:00 and 23:59 **and** `phone_day` is not today's date: set `phone_day` to today's date, `phone_up` to the time now, `phone_down` to the value of `phone_last`, and `phone_sent` to false. **End If**
  3. **If** `phone_sent` is false: set `phone_reply` to an empty value (so an old reply can't pass for a new one), then **HTTP Request**, method **POST**, URL = your web app URL ending in `/exec`, query parameters `token` = your token, `kind` = `phone`, `up` = the value of `phone_up`, `down` = the value of `phone_down`. Save the response in `phone_reply` and turn on **Block next action until complete**; leave **Prettify JSON response** off
  4. Still inside that If: **If** `phone_reply` contains `"ok":true`, set `phone_sent` to true. **End If**, **End If**

If the phone is offline, the next unlock tries again with the same times.

## 6. Optional: phone use for the Phone card

Today's **Phone** card (first use, unlocks, screen time and a line of the day) and its pop-up read when your phone was in use. MacroDroid keeps a short list of those times and sends it on the first unlock of each clock hour. Only times are sent: no apps, no messages. It builds on the two macros in section 5, which stay as they are apart from one added action. The inbox script must be the current version.

Create these **global variables**, all String: `phone_from`, `phone_log`, `phone_sending`, `phone_hour` and `use_reply`.

**Macro 1: Phone last use** (one more action)
- Put this **first**, before the two actions already there: set `phone_log` to `{v=phone_log}{v=phone_from}-{hour}:{minute},` (the comma at the end matters)

**Macro 3: Phone use** (new)
- **Trigger:** **Screen Unlocked**
- **Actions**, in this order:
  1. Set `phone_from` to `{dayofmonth} {hour}:{minute}`
  2. **If** `phone_hour` is not equal to `{hour}`:
  3. Set `phone_sending` to `{v=phone_sending}{v=phone_log}`
  4. Set `phone_log` to an empty value
  5. Set `use_reply` to an empty value
  6. **HTTP Request**, method **POST**, URL = your web app URL ending in `/exec`, query parameters `token` = your token, `kind` = `use`, `log` = `{v=phone_sending}{v=phone_from}-`. Save the response in `use_reply` and turn on **Block next action until complete**; leave **Prettify JSON response** off
  7. **If** `use_reply` contains `"ok":true`: set `phone_sending` to an empty value and `phone_hour` to `{hour}`. **End If**, **End If**

A new row in the Google Sheet should read like `log=24 08:05-08:08,24 08:27-`: the day of the month, when you unlocked, when the screen went off, and nothing yet for the time in progress. With no signal the list waits and goes with the next unlock.

The card appears after the first message. The day you start is a part day, so it never counts towards your usual. The usual needs 3 full days, and the two-week view fills in day by day.

## Updating the script

Paste the new version into the Apps Script project, keep your own `GMAIL_QUERY` line, save, then **Deploy › Manage deployments › Edit › Version: New version › Deploy**. The URL stays the same, so Delta and MacroDroid need nothing. Without the new version, the live inbox keeps running the old code.

Alerts older than 90 days are ignored. Run `prune` in the script now and then, or add a monthly trigger, to keep the sheet small.
