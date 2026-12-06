# Newstead Academy app

Our own child care management app, replacing Lillio (formerly HiMama) for Newstead Academy's two Ontario centres, Richmond Hill and Markham. It is separate from the older single-page admin in `admin/`. The licensing rules and forecast engine were ported from that admin.

The app has no third-party dependencies and no build step. It uses only Node's built-in modules (`http`, `crypto`, `fs`, `url`) and the built-in `fetch`, plain HTML and CSS, and vanilla ES modules in the browser.

It runs two ways:
- **Locally**, with `node app/server.js`. Data lives in JSON files in `app/.data`, and `seed.js` adds fake demo data with the demo logins below.
- **Hosted** on Vercel, with a Supabase Postgres database in Canada (Central). The hosted site starts empty and is set up at `/setup`. See [Deploying](#deploying).

## Run it

```
node app/seed.js --reset      # create FAKE demo data in app/.data (git-ignored)
node app/server.js            # http://127.0.0.1:3000
```

- `PORT` and `HOST` change the address. The default is `127.0.0.1:3000`.
- `node app/seed.js --reset --quiet-day` seeds without today's sample attendance, staff shifts and entries.
- `DATA_DIR=/some/folder` keeps data somewhere other than `app/.data`.
- Requires Node 20 or later. Tested with Node 22.
- To try the hosted mode on this machine, without a Supabase project, use the mock database in `app/dev/`:
  ```
  node app/dev/mock-postgrest.js --port 54321 &
  SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=dev-service-key \
  SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))") \
  SETUP_TOKEN=local-setup-token-0123456789 node app/server.js
  ```
  Then open http://127.0.0.1:3000/setup. `python3 app/dev/verify_sync.py` runs the whole check automatically: setup, two servers sharing the database, two browsers, conflicts and concurrency.

## Demo logins (fake data, local only)

These passwords are in a public repository, so they work only locally. A hosted site (Vercel, or any run with the Supabase variables set) refuses them at sign-in and when anyone tries to set one, and `seed.js` refuses to run there.

| Who | Sign in with | Password | Tablet PIN |
|---|---|---|---|
| Owner | `owner@demo.newstead.test` | `Owner-demo-2026` | none |
| Supervisor, Richmond Hill | `super.rh@demo.newstead.test` | `Super-demo-2026` | 7391 |
| Supervisor, Markham | `super.mk@demo.newstead.test` | `Super-demo-2026` | 7392 |
| Lead educator for each room | `teacher.<loc>.<code>@demo.newstead.test`, e.g. `teacher.rh.t1@…` | `Teacher-demo-2026` | rh-t1 2580, t2 2581, t3 2582, p1 2583, p2 2584, p3 2585, k2 2586, k1 2587; mk-i1 2588, mk-t1 2589, mk-p1 2590 |
| Assistant for each room | `teacher.<loc>.<code>b@demo.newstead.test`, e.g. `teacher.rh.t1b@…` | `Teacher-demo-2026` | lead's PIN + 100 (rh-t1b 2680, …) |
| Floater (Preschool 1 and 2) | `teacher.rh.float@demo.newstead.test` | `Teacher-demo-2026` | 2468 |
| Classroom tablet, one per room | Classroom tab: `rh-toddler-1`, `rh-toddler-2`, `rh-preschool-1`, `rh-kindergarten-1`, `mk-infant-1`, … | `Tablet-demo-2026` | staff enter their own PIN |

Room codes: Richmond Hill `t1 t2 t3 p1 p2 p3 k2 k1`; Markham `i1 t1 p1`.

## What the app does

**Home page and sign-in** (`/`, also shown at `/login`)
- A welcoming home page with a hero picture, the name and a short welcome, and both centres with addresses and phone numbers:
  - Richmond Hill: 13085 Yonge St, Units 12 and 22
  - Markham: 120 South Town Centre Blvd
- It is the one place everyone signs in, with three tabs:
  - **Staff:** email and password.
  - **Classroom tablet:** a per-room login, the same idea as Lillio's classroom logins.
  - **Parents:** marked "coming soon".
- Signed-in people go straight to their panel. A new site with no owner goes to `/setup`. The old `/login.html` address forwards to `/login`.
- The pictures are slots in `public/img/` (`logo.svg`, `hero.jpg`, `gallery-1.jpg` to `gallery-3.jpg`). Each shows a built-in illustration until the owner adds a real file with that name. File names, sizes and shapes are in [`public/img/README.md`](public/img/README.md).
- Works from 390 px phones to 1440 px desktops, all served from this site (no external fonts or images).

**Colours**
- A light, friendly palette: leafy teal (`#0F766E`), sunny yellow for decoration, and soft sage-white backgrounds.
- There are no dark bars anywhere: top bars, toasts, dialogs and the PIN pad are all light.
- The colours are defined once as tokens at the top of `public/css/base.css`, and every other file uses the tokens.
- Every text colour meets WCAG AA (4.5:1) on its own background, including status pills, disabled buttons and the focus ring. This was checked with a scan of every screen.
- The older claude.ai admin site's top bar, search box, location picker and toast now use the same light style.

**Child photos** (staff only; nothing parent-facing)
- Staff can add, replace or remove a child's profile photo:
  - supervisors and the owner, for any child at their location;
  - educators and PIN-unlocked classroom tablets, for children in their own room(s) today.
- On a tablet, **Take photo** opens the camera; **Choose a picture** opens the photo library.
- The page crops the photo to a centred square and shrinks it to a 320 × 320 JPEG on a canvas before upload (usually 20–60 KB, never above 80 KB if possible). Full-size pictures never leave the device.
- The server accepts only JPEG, PNG or WebP, checked by the file's first bytes, and at most 200 KB.
- Photos are stored in their own collection, `childPhotos`. The child record only keeps `hasPhoto` and `photoRev`.
- Photos are served with a private cache keyed to the photo's revision, plus `nosniff`, and only to people who may see that child.
- Every change is in the activity log, with the person and the tablet used.
- Removing a child, or removing the demo data, removes the photos.
- Photos show on the teacher's child cards, the child's day, the admin children list, the child's profile and the attendance list. The initials show when there is no photo.

**Sign-in and roles**
- On a tablet, staff tap their name and type a 4-digit PIN before recording. Every attendance change and entry records the person who made it, plus the tablet it was made on. Lillio cannot tell which teacher made an entry, so this is an improvement. The PIN unlock ends after 10 minutes without a change, or when someone taps Lock.
- Roles:
  - Owner: everything, both locations.
  - Supervisor (`admin`): manages their own location(s).
  - Educator (`teacher`): only their assigned room(s), today only.
  - Tablet (`device`): only its room(s), today only, and writes need a PIN.
- Educators can also sign in with their own password, for example on a phone. They use it to set their own PIN.
- Every permission is checked on the server, in `lib/permissions.js` and in each handler. The UI hiding a button is never the only protection.
- Passwords are hashed with `crypto.scrypt` and a per-user salt. So are PINs.
- Sessions use signed (HMAC-SHA256), HttpOnly, SameSite=Strict cookies. Each session has a server-side record, so signing out or revoking access takes effect immediately.
- State-changing requests must pass an origin check (`lib/origin.js`) and must send JSON bodies.
- Failed sign-ins cost growing waits, counted in the database so they hold across restarts and serverless instances (`lib/login-policy.js`, `lib/rate-limit.js`):
  - The same account from the same address: 4 free failures, then a wait of 1 minute, doubling each time, up to 15 minutes.
  - The same account from any address: 10 free failures, then 10 seconds, doubling, but never more than 2 minutes. Someone hammering the owner's email therefore cannot lock the owner out; at worst they cause a short wait.
  - One address trying any accounts: 30 free failures, then 1 minute, doubling, up to an hour.
  - Wrong PINs on one tablet: 4 free, then 1 minute, doubling, up to 15 minutes. A correct PIN does not reset this count.
  - After 10 failures on a real account, the owner sees an alert on the dashboard, and it is written to the activity log.
  - On Vercel the client address comes from the `x-vercel-forwarded-for` header, which Vercel sets and clients cannot fake.
- Supervisors issue temporary passwords, which are shown once. The person must choose their own at first sign-in. No email is sent.
- Deactivating an account, resetting a password or turning off a tablet signs that person or tablet out everywhere.
- An activity log records sign-ins, failed sign-ins, account and room changes, attendance corrections, incidents, reviews and deletions.
- Two people working at once stay in step:
  - The teacher panel refreshes every 10 seconds. Admin sections refresh every 10 to 15 seconds and after every save.
  - A refresh waits while a form is open, a field has focus or the tab is hidden, so nothing being typed is lost. The screen redraws only if something changed.
  - Every change to an existing record is atomic, so two saves at the same moment cannot lose one (`change()` in `lib/records.js`). Edit forms send the record's `rev`: if someone else saved it after the form was opened, the save is refused with "Someone else changed this… after you opened it" and the screen reloads their version.
  - One-tap actions explain the clash instead, for example "already checked in".
- A staff shift still open at midnight (Toronto time) is closed at 11:59 pm and flagged. The dashboard asks a supervisor for the real time (`lib/shifts.js`).
- Every page has a strict Content-Security-Policy (`'self'` only) and no inline scripts or styles. Every value put into HTML goes through the escaping template in `public/js/shared/dom.js`.

**Teacher panel** (`/teacher`, built for a tablet)
- The room's children appear as large cards. Each card has one-tap Check in, Check out, Absent (with a reason), Undo, and Woke up.
- Group actions work on any selection: select one or several children, or "Select all here", then:
  - check in, check out, mark absent
  - meal, nap start, wake up, sleep check, diaper or toilet, note
  - from the "More entries" menu: activity, mood, supplies needed, temperature, health (staff only), medication given, incident, name-to-face check, and fluids (infant rooms only)
- A live ratio bar shows children here, staff in the room, staff needed under the room's Ontario ratio, and In ratio / Out of ratio. Staff use "Join room" and "Leave room" so they are counted.
- Filters: All, Not arrived, Here, Sleeping, Gone home, Absent.
- Tapping a child opens their day timeline. It shows allergies, medical and diet notes, authorized pickups, and every event in time order. From the timeline, staff can edit or delete entries, add a sleep check, and correct attendance (a reason is required and kept in the record).
- Supervisors can open the teacher panel from the admin panel and pick any room.

**Admin panel** (`/admin`)
- **Dashboard:** per room for any day: placed, scheduled, checked in, absent, not arrived and out. Also staff in the room against staff needed, ratio status, "over licensed capacity" flags, placeholder-room flags, and incidents to review.
- **Children:** search and filter. Add a child with a first placement. The child page has the profile (allergies, medical, diet, photo permission), room placements (place or move, end dates, schedule days) and contacts (guardian, authorized pickup and emergency flags). It also links to their daily entries.
- **Attendance:** any day. Check a child in or out for someone (with time and who dropped off or picked up), mark absent, and correct a record (the reason and the previous values are kept). Also shows staff in rooms that day and lets you clock staff out.
- **Daily entries:** filter by date range, room, child and type. Shows incidents that need review, with a Review button. Supervisors can add backdated entries and edit or delete entries.
- **Rooms:** licensed age group, how the room runs, licensed and operating capacity, ratio and maximum group (from the rules), mixed-age approval, and a placeholder flag.
- **Capacity forecast:** the ported engine. Rooms down the side, months across. Click a cell to see who is in the room and what changes that month. You can set the horizon, toddler move-up age and school-leaving age.
- **Staff and logins:** staff accounts, roles, rooms, PINs, temporary passwords, and classroom tablet logins (create, reset password, change rooms, deactivate, remove).
- **Activity log**, and **My account** (change password, set PIN, and location details, which only the owner can edit).
- The location switcher appears for the owner, or for a supervisor of both locations.

**Data model**
Collections in storage:
- `locations`, `rooms`, `children`
- `enrollments`: room placements with start date, optional end date and schedule days. A new placement automatically ends the open one the day before.
- `contacts`, `users`, `devices`
- `attendance`: one record per child per day, with check-in and check-out time, who recorded it, drop-off and pickup person, absence reason, and correction history.
- `staffShifts`: staff in rooms, for ratios.
- `entries`: one record per child; a group entry shares a `groupId`. Entries are soft-deleted and keep their edit history.
- `sessions`, `audit`, `throttle` (failed-attempt counters), `securityAlerts`, `settings` (first-run setup)

A child counts as enrolled in a room on a date only when a placement covers that date. The research found that Lillio's statuses make this ambiguous.

## API endpoints and required roles

All endpoints take and return JSON. "Any signed-in" still means the data is limited to what that person may see. Teachers and tablets get only their rooms, today only.

| Method | Path | Roles |
|---|---|---|
| POST | `/api/auth/login` | public |
| POST | `/api/auth/device-login` | public |
| POST | `/api/auth/logout` | public |
| GET | `/api/auth/me` | public (returns `signedIn: false` when signed out) |
| POST | `/api/auth/password` | owner, admin, teacher (also allowed with a temporary password) |
| PUT | `/api/auth/pin` | owner, admin, teacher |
| GET | `/api/auth/device-staff` | device |
| POST | `/api/auth/pin-unlock` | device |
| POST | `/api/auth/pin-lock` | device |
| GET | `/api/meta` | any signed-in |
| GET | `/api/locations`, `/api/locations/:id` | any signed-in |
| PATCH | `/api/locations/:id` | owner |
| GET | `/api/rooms?location=`, `/api/rooms/:id` | any signed-in |
| POST, PATCH, DELETE | `/api/rooms`, `/api/rooms/:id` | owner, admin (DELETE archives) |
| GET | `/api/rooms/:id/status` | owner, admin, teacher, device |
| GET | `/api/children?location=&room=&date=&status=`, `/api/children/:id` | any signed-in |
| POST, PATCH, DELETE | `/api/children`, `/api/children/:id` | owner, admin |
| GET | `/api/children/:id/timeline?date=` | owner, admin, teacher, device |
| GET, POST, PATCH, DELETE | `/api/enrollments`, `/api/enrollments/:id` | owner, admin |
| GET | `/api/contacts?child=` (or `?location=` for admins) | any signed-in |
| POST, PATCH, DELETE | `/api/contacts`, `/api/contacts/:id` | owner, admin |
| GET, POST | `/api/users` | owner, admin |
| PATCH | `/api/users/:id` | owner, admin |
| POST | `/api/users/:id/reset-password` | owner, admin |
| PUT, DELETE | `/api/users/:id/pin` | owner, admin |
| GET, POST | `/api/devices` | owner, admin |
| PATCH, DELETE | `/api/devices/:id` | owner, admin |
| POST | `/api/devices/:id/reset-password` | owner, admin |
| GET | `/api/attendance?location=&date=&room=` | owner, admin, teacher, device |
| POST | `/api/attendance/check-in`, `/check-out`, `/absent`, `/undo` | owner, admin, teacher, device |
| PATCH | `/api/attendance/:id` (correction; needs `reason`) | owner, admin, teacher, device |
| GET | `/api/staff-attendance?location=&date=` | owner, admin, teacher, device |
| POST | `/api/staff-attendance/clock-in`, `/clock-out` | owner, admin, teacher, device |
| GET | `/api/entries?location=&date=` or `&from=&to=`, `&room=&child=&type=&unreviewed=` | owner, admin, teacher, device |
| POST | `/api/entries` (`childIds[]`, `type`, `data`) | owner, admin, teacher, device |
| POST | `/api/entries/nap-end` | owner, admin, teacher, device |
| PATCH, DELETE | `/api/entries/:id` | owner, admin, teacher, device |
| POST | `/api/entries/:id/sleep-check` | owner, admin, teacher, device |
| POST | `/api/entries/:id/review` | owner, admin |
| PATCH | `/api/staff-attendance/:id` (fix a shift's times, clears the midnight flag; needs `reason`) | owner, admin |
| POST | `/api/setup` (first-run owner account; needs the `SETUP_TOKEN` value; only while no owner exists) | public |
| POST | `/api/setup/demo` (`action`: `load` or `remove` fake demo children and rooms) | owner |
| GET | `/api/children/:id/photo?v=` (the image; private cache when `v` is the current `photoRev`) | anyone who may read that child: owner, admin, teacher, device |
| PUT | `/api/children/:id/photo` (`data`: base64 JPEG, PNG or WebP, at most 200 KB) | owner, admin; teacher or PIN-unlocked device for a child in their room today |
| DELETE | `/api/children/:id/photo` | same as PUT |
| GET | `/api/dashboard?location=&date=` | owner, admin |
| GET | `/api/forecast?location=&horizon=&moveAge=&leaveAge=` | owner, admin |
| GET | `/api/audit?location=&limit=` | owner, admin |

Edits (PATCH) accept an optional `rev`. If the stored record has changed since then, the answer is `409` with `details.code = "stale"`.

Admins act only on their own location(s). Supervisors manage only educators. Writes from a tablet return `403` with `details.code = "pin_required"` until a staff member enters their PIN.

## Files

```
app/
  server.js              dev server: static files from public/, /api/* to api/_router.js
  seed.js                local fake demo data and demo logins (refuses to run on a hosted site)
  vercel.json            Vercel: static files from public/, /api/* rewritten to api/index.js, headers, region yul1
  package.json           no dependencies; Node 20 or later
  api/index.js           the single Vercel function; hands each request to the router
  api/_router.js         origin check, body, session -> principal, role check, JSON errors
  routes/*.js            one file per resource; each exports { routes: [{ method, path, roles, handler }] }
                         (not in api/, because Vercel would turn every file there into its own function)
  db/schema.sql          the Supabase table, version trigger, row level security, indexes
  dev/                   mock-postgrest.js (local stand-in for Supabase) and verify_sync.py (end-to-end check)
  lib/storage/           storage interface: json-file.js (local), supabase.js (hosted), index.js picks one
  lib/env.js             hosted or local, from environment variables
  lib/rate-limit.js      failed-attempt counters kept in storage
  lib/login-policy.js    growing waits after failed sign-ins, PINs and setup codes; owner alerts
  lib/shifts.js          closes staff shifts left open at midnight
  lib/demo-data.js       fake demo rooms and children (seed.js and the setup page)
  lib/sessions.js        signed cookies and server-side sessions
  lib/passwords.js       scrypt hashing, password and PIN rules, temporary passwords
  lib/permissions.js     who may do what
  lib/records.js         shared data helpers: placements on a date, child access, audit, safe user shapes
  lib/validate.js        input validation for every body and query
  lib/rules.js           Ontario rules (O. Reg. 137/15), ported from admin/js/rules.js, plus ratioStatus()
  lib/engine.js          the forecast, ported unchanged from admin/js/engine.js
  lib/forecast-input.js  stored data -> engine input
  lib/entry-types.js     daily entry types and their fields (shared with the UI via /api/meta)
  lib/locations.js       the two locations, Richmond Hill's licensed rooms, Markham placeholders
  public/                index.html (home page and sign-in), setup.html, admin.html, teacher.html, login.html (forwards to /login)
  public/css/            base.css (colour tokens and shared styles), home.css, admin.css, teacher.css, login.css (setup page)
  public/js/             login.js (home page sign-in), shared/ (incl. photo.js), admin/, teacher/
  public/img/            logo.svg and the home page picture slots; placeholders/ holds the built-in illustrations
  routes/photos.js       child profile photos
```

## Stubbed, partial or not built yet

- **Checked only against the mock database and a simulated Vercel function, not yet against a real Supabase project or a real Vercel deployment.** These still need a real run:
  - the PostgREST filters, upsert, conditional PATCH and `in.(…)` lists against real Supabase
  - the trigger and row level security in `db/schema.sql`
  - that the anon key really reads nothing
  - Vercel's `/api/*` rewrite and how it passes the original path and the request body (`api/index.js` handles both forms)
  - the `yul1` region and the response times from Vercel to Supabase
- **Serverless housekeeping:** expired sessions and old failed-attempt counters are cleared on about 1 in 20 sign-ins. There is no scheduled job.
- **Polling, not push:** screens ask the server every 10 to 15 seconds. Each open tablet makes about 5 requests every 10 seconds, which is fine for testing; live push (Supabase Realtime) could come later.
- **Markham rooms** are placeholders (Infant 1, Toddler 1, Preschool 1 with regulation maximums). Correct them from the licence under Rooms, then untick "Placeholder".
- **Not built yet:**
  - parent app and accounts
  - daily reports sent to parents (at check-out or at a set time)
  - photos and videos
  - messaging
  - billing and subsidies
  - waitlist and registration
  - menus and calendars
  - checklists
  - health screening questionnaires
  - weekly planner and developmental framework tags (activities use Ontario's four *How Does Learning Happen?* foundations for now)
  - reports and CSV export
  - a parent sign-in kiosk
  - staff certifications and schedules
  - offline mode
  - moving children between rooms or virtual areas during the day
  - scheduled future absences in bulk (supervisors can mark any single day)
- **Attendance is one check-in and one check-out per child per day.** Lillio allows several. Undo and corrections cover mistakes.
- **Ratios use the regulation's standard ratios.** Not modelled yet: reduced ratios allowed at arrival, departure and rest times, mixed-age group ratios, and a child counted while temporarily in another room.
- The forecast always applies the regulation's mixed-age allowance. It does not read each room's "mixed-age approved" flag yet.
- Teachers' one-tap check-out does not ask who picked the child up. The person can be added through "Correct attendance".
- **Entry form choices are our own.** Lillio's exact dropdown lists (health observations, mood terms, supply types, toilet options) were not visible in the research. See `docs/research/lillio-foundation.md`, "Not verified".
- **Tests:** run `tests/run.sh` (admin, app on JSON files, and app on the mock Supabase database). `tests/app/test_photos.py` and `tests/app/test_home.py` cover phase 3. `app/dev/verify_sync.py` checks the hosted mode end to end.
- **Photos on real devices:** the crop and shrink were tested in desktop Chrome. Not yet tested on an iPad or an Android tablet, including the camera button and photos taken in portrait orientation.
- **Image fallback on Vercel:** the rewrites in `vercel.json` depend on Vercel serving a real file before a rewrite. Check this on the first deployment: add `hero.jpg` and confirm it replaces the illustration.

## Decisions for the owner

1. **Database and hosting.** Real children's records must not go to any hosted service until these are chosen:
   - a database with Canadian data residency, encryption at rest, backups and access logs
   - a privacy review
   - a retention policy

   **Decided for testing:** Vercel and Supabase in Canada (Central), with fake demo data only (see Deploying). Before real records go in, a privacy review, Supabase's backup plan and a retention policy are still needed.
2. **Parent app:** accounts for guardians, what parents see (entries marked "staff only" are hidden), daily report timing, and kiosk sign-in with a code or signature.
3. **Billing:** whether to build it or keep a separate system. Lillio's SMART Billing add-on is not enabled at Newstead.
4. **Teacher logins:** whether educators should also keep personal password logins (currently optional), or use only classroom tablets plus PINs, as Lillio does.
5. **PIN policy:** 4 digits, and the 10-minute auto-lock. Also whether supervisors may unlock any tablet at their location (currently yes).
6. **Markham licence details**, including room capacities and any mixed-age approval.
7. **Importing real data from Lillio:** the Enrollment CSV covers children and placements. It needs a decision on how to treat Lillio's "Not Active" and graduated statuses (see research section A). Do this only after the database decision.

## Deploying

The hosted site is for testing with **fake demo data only**, until the privacy review in "Decisions for the owner" is done. These steps take about 20 minutes.

### 1. Create the database (Supabase)

1. At supabase.com, create a project.
   - Region: **Canada (Central)**.
   - Database password: a long random one. The app never uses it, so keep it somewhere safe.
2. Open **SQL Editor**, then **New query**. Paste all of `app/db/schema.sql` and click **Run**. It creates one table, `records`, turns on row level security with no policies, and removes access for the public `anon` and `authenticated` roles.
3. Copy two values for step 3:
   - **Project URL**, from the project's **Connect** dialog. It looks like `https://abcdefgh.supabase.co`.
   - The **secret key**, from **Settings > API Keys**. It starts with `sb_secret_`. The legacy `service_role` key, which starts with `eyJ`, also works. **Never** use the publishable or `anon` key, and never put the secret key in the browser or in git.
4. Leave **Data API** on, the default. The app reaches the database only through it, from the server.

### 2. Create the Vercel project

1. In Vercel, **Add New > Project** and import the GitHub repository.
2. Set **Root Directory** to `app`. Leave the framework preset as **Other**. There is no build or install step: `vercel.json` sets them, serves `public/`, and sends `/api/*` to `api/index.js`.
3. `vercel.json` puts the function in the **Montréal (`yul1`)** region, next to Supabase's Canada (Central) region.

### 3. Environment variables (Vercel > Project > Settings > Environment Variables)

| Variable | Value | Where it comes from |
|---|---|---|
| `SUPABASE_URL` | `https://<project>.supabase.co` | Supabase project **Connect** dialog (step 1.3) |
| `SUPABASE_SERVICE_ROLE_KEY` | the `sb_secret_…` key (or legacy `service_role` key) | Supabase **Settings > API Keys** (step 1.3). Mark it **Sensitive** |
| `SESSION_SECRET` | 64 random hex characters | Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` once. Changing it later signs everyone out |
| `SETUP_TOKEN` | a long random code (at least 16 characters) | Make one the same way. You type it once at `/setup`. Remove it afterwards if you like, which turns setup off |
| `APP_ORIGIN` | `https://<your-site>.vercel.app`, or your own domain | Your production URL, with no trailing slash. Requests that change data from any other origin are refused |
| `ALLOWED_ORIGINS` (optional) | comma-separated extra origins | Only if you also test on preview URLs or a second domain |

Do **not** set `TRUST_PROXY` on Vercel. The app reads Vercel's own client-address header. Then **Redeploy**, because variables apply to new deployments.

### 4. First-run setup

1. Open `https://<your-site>/`. A new site goes to **/setup**.
2. Enter the `SETUP_TOKEN` value, your name, email and a password (10+ characters; the README demo passwords are refused). This creates the two locations and the owner account, and signs you in. After that, `/setup` only offers demo data, and only to the owner.
3. Optional, for testing: click **Load fake demo children and rooms**. Richmond Hill gets its 8 licensed rooms and Markham placeholder rooms, plus about 150 invented children. **Remove demo children** takes them out again; rooms and staff stay.
4. In the admin panel, open **Staff and logins**:
   - Add each tester (supervisor or educator), with rooms. Each gets a temporary password, shown once, to pass on in person.
   - Set each educator's 4-digit PIN.
   - Add one **classroom login** per room tablet. Its password is shown once.
5. On each classroom tablet, open the site, choose **Classroom tablet**, and sign in with that room's login. Staff unlock it with their PIN.

### 5. Home page pictures (optional, any time)

Put the real logo and photos in `app/public/img/` with the names in `app/public/img/README.md` (`logo.svg`, `hero.jpg`, `gallery-1.jpg`, `gallery-2.jpg`, `gallery-3.jpg`), then redeploy. Until then the built-in illustrations show. Use pictures without recognisable children unless every family has agreed in writing, because the home page is public.

### Check it

- Sign in on two devices, check a child in on one, and watch it appear on the other within about 10 seconds.
- In Supabase, the anon key must read nothing:
  ```
  curl "$SUPABASE_URL/rest/v1/records?select=id&limit=1" -H "apikey: <publishable or anon key>"
  ```
  This should return `[]` or a permission error, never records.
