# Smart Civic Issue Reporting & Resolution System

> **v2 — Redesigned UI/UX.** This version replaces the plain-form frontend
> with a full design system ("Civic Signal" — see `css/style.css` for
> the token comments): deep teal + traffic-signal status colors, monospace
> ticket IDs, a sidebar admin/officer shell, drag-and-drop photo upload, and
> an animated hero. **Backend API contracts are unchanged** from v1, so if
> you already set up the database for v1, you can reuse it as-is.

A citizen complaint portal with AI photo classification, duplicate detection,
predictive hotspot mapping, automatic officer assignment, a digital-twin
status timeline, and before/after resolution verification.

The citizen flow also includes AMC-style acknowledgement tracking, ward/landmark
details, source-channel capture, GPS coordinates, re-open reason capture, and
post-resolution feedback. The official AMC reference portal is linked from the
report page. Existing databases should run `database/amc_features_migration.sql`
once before using the new AMC fields.

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript (vanilla)
- **Backend:** PHP
- **Database:** MySQL
- **AI microservice:** Python (Flask)
- **Map:** Leaflet.js + OpenStreetMap
- **Charts:** Chart.js

## Folder Structure
```
project/
├── database/
│   └── schema.sql          <- import this into MySQL first
├── php/
│   ├── config.php          <- DB connection settings (EDIT THIS)
│   ├── api/                <- all backend endpoints
│   └── includes/           <- shared helper functions
├── index.html              <- web root (put this folder in htdocs)
│   ├── index.html           (login/register)
│   ├── report.html          (citizen: submit complaint)
│   ├── my_complaints.html   (citizen: view timeline)
│   ├── admin_dashboard.html
│   ├── css/style.css
│   ├── js/
│   └── uploads/             (photo storage - auto-created)
└── ml_service/
    ├── app.py               <- Flask AI microservice
    └── requirements.txt
```

## Setup Instructions

### Step 1 — Install prerequisites
- **XAMPP** (or WAMP/MAMP) → gives you PHP + MySQL + Apache
  Download: https://www.apachefriends.org/
- **Python 3.9+** → for the AI microservice
  Download: https://www.python.org/downloads/

### Step 2 — Set up the database
1. Start XAMPP, launch **Apache** and **MySQL**
2. Open **phpMyAdmin** (usually http://localhost/phpmyadmin)
3. Click **Import**, choose `database/schema.sql`, click Go
   - This creates the `civic_crs` database with all tables and sample data (wards, categories, an admin, 2 officers)

### Step 3 — Deploy the PHP + frontend code
1. Copy the entire `project` folder into your XAMPP web root:
   - Windows: `C:\xampp\htdocs\civic-crs\`
   - Mac: `/Applications/XAMPP/htdocs/civic-crs/`
2. Open `php/config.php` and confirm the DB settings match your MySQL setup
   (defaults `root` / no password work for a fresh XAMPP install — no changes needed usually)
3. Visit **http://localhost/smart-civic-final/** in your browser
   - You should see the login page

### Step 4 — Run the Python AI microservice
Open a terminal in the `ml_service/` folder:
```bash
cd ml_service
pip install -r requirements.txt
python app.py
```
You should see `Running on http://0.0.0.0:5000`. **Leave this terminal running** —
the PHP backend calls this service every time a complaint is submitted or resolved.

> If `pip` isn't found, try `pip3`. If `python` isn't found, try `python3`.

### Step 5 — Log in and test
Sample accounts are seeded in `schema.sql`, but their password hashes are
placeholders. **Register a new citizen account** from the login page (this works
immediately). For officer/admin accounts, either:
- Manually update a user's `role` to `officer`/`admin` in phpMyAdmin after registering, OR
- Generate a real password hash by running this PHP snippet once and pasting
  the result into the `users` table:
  ```php
  <?php echo password_hash('yourpassword', PASSWORD_DEFAULT); ?>
  ```

### Typical test flow
1. Register/login as a **citizen** → go to Report Issue → upload a photo, pick
   a ward → submit. Watch the AI auto-suggest a category.
2. Log in as **officer** (ward matching the complaint's ward) → see it in
   Assigned Complaints → Mark In Progress → upload an "after" photo → Mark Resolved.
   Watch the similarity score returned by the AI verification service.
3. Log back in as the citizen → My Complaints → expand the timeline → confirm
   or dispute the resolution.
4. Log in as **admin** → see the ward map, hotspots, officer workload chart,
   and ward accountability table.

## Notes for your report / viva

- **Officer role has been restored** (was previously disabled — `login.php`
  only allowed citizen login, and the officer dashboard didn't exist).
  Officers are now managed the same way admins are: an **admin creates
  officer accounts** from the admin dashboard (Officer Accounts section),
  assigning each officer to a ward. Officers then sign in at
  `officer_login.html` (separate from the citizen login) and manage their
  assigned complaints at `officer_dashboard.html` — including uploading
  the resolution photo that triggers Module 7's AI verification.
- **Notifications (Module 9) are now wired in**, not just a dormant helper:
  an officer gets emailed when a complaint is auto-assigned to them, and
  the citizen gets emailed when their complaint is marked Resolved. Both
  fall back to writing into `notifications_log.txt` if PHPMailer isn't
  installed via Composer yet (see `composer.json` at the project root).
- **Module 2 (AI Classification)** currently uses a simple color/brightness
  heuristic as a placeholder so the whole pipeline runs without downloading
  large pretrained model weights. Before your final demo, consider training
  a real lightweight model — see the comment block at the top of `ml_service/app.py`
  for exact steps (Teachable Machine is the fastest no-code option).
- **Module 7 (Before/After Verification)** is served by `POST /verify` in
  `ml_service/verify.py` (registered by both `app.py` and `app_zero_shot.py`).
  It combines SSIM with a 256-bit perceptual hash to catch an officer re-using
  the original photo, a screenshot or a re-compressed copy as the "after" photo
  (score >= 0.90 or byte-identical => ticket is Flagged). It cannot prove a
  repair happened — it is a tripwire for "nothing changed". Tune
  `NEAR_DUPLICATE_THRESHOLD` in `verify.py`.
- **Duplicate detection** and **predictive hotspots** use plain SQL
  (ward + category matching, and `GROUP BY` aggregation) — no GPS/PostGIS needed,
  as per your team's decision to drop live GPS.
- **Notifications** fall back to writing to `notifications_log.txt` if you
  haven't set up PHPMailer via Composer — good enough to demonstrate the logic
  without needing real SMTP credentials during development.

## Common issues
| Problem | Fix |
|---|---|
| "Database connection failed" | Check XAMPP MySQL is running, check `config.php` credentials |
| AI classification fails / "Could not classify image" | Make sure `python app.py` is running on port 5000 |
| Photo doesn't display | Check `uploads/complaints/` and `uploads/resolutions/` folders exist and are writable |
| 401 errors on every page | You're not logged in — session may have expired, log in again |
| CORS/fetch errors | Make sure you're accessing via `http://localhost/smart-civic-final/...` and not opening HTML files directly (file://) |

## Upgrading to this version

Existing databases: run `database/enhancements_migration.sql` once (safe to re-run).
Fresh installs get everything from `schema.sql`.

| Feature | Where | Notes |
|---|---|---|
| Cross-citizen duplicate merge | `php/api/submit_complaint.php` | Same ward + category + still open, **and** within 150 m (GPS) or same landmark text. Adds a `complaint_co_reporters` row and bumps `priority_count`. Co-reporters see the ticket in My Complaints with the reporter's details hidden. |
| SLA escalation | `php/includes/sla_escalation.php` | Level 1 at SLA breach (flag + notify), level 2 at 150% of SLA (auto-reassign; same ward, then same zone). Runs lazily (admin stats / officer dashboard, throttled to 5 min) and via `php/cron/run_sla_escalation.php` for Task Scheduler / cron. |
| Officer reassignment | `php/api/reassign_complaint.php` | Assigned officer only; reason required; ward colleagues only. |
| Forgot password | `forgot_password.html`, `reset_password.html`, `php/api/forgot_password.php`, `reset_password.php` | Citizen accounts only. 30-minute single-use token (hashed in DB), 3 requests/hour. Without PHPMailer the link lands in `notifications_log.txt`. Set `APP_BASE_URL` in `php/config.php` for anything beyond a local demo. |

Windows Task Scheduler command for the sweep (every 15 minutes):
`C:\xampp\php\php.exe "C:\xampp\htdocs\Civic connect\php\cron\run_sla_escalation.php"`
