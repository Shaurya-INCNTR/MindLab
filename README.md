# MindLab

MindLab is the management application for **South Jersey Innovation Center (SJIC)**, a learning
center in Cherry Hill, NJ that offers chess, math, robotics, coding (Scratch/Python/AI), and other
enrichment programs for kids. The app handles:

- **Private Lessons** — 1-on-1 instructor-student bookings with tiered instructors
  (Bronze/Silver/Gold), flexible packages (5/10/20 lessons), scheduling, rescheduling, refunds,
  and payment processing
- **Group Lessons** — multi-student classes organized by season/subject/level
- **Tournaments & Camps** — tournament registration and summer camp enrollment/payment flows
- **Admin Dashboard** — web-based management for instructors, students, enrollment, payments,
  and scheduling
- **Parent/Student App** — a React Native (Expo) mobile app for browsing, enrolling in, and
  managing lessons

> **Note on this repository:** hardcoded server IPs, database credentials, and PayPal API keys
> that existed in the original codebase have been removed and replaced with environment-variable
> lookups (see [Configuration](#configuration) below). A production database dump and Firebase
> config files that were previously present have been excluded entirely, as they contained real
> user data / credentials.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python / Flask (`application.py` — single-file monolith) |
| Database | MySQL |
| Mobile frontend | React Native (Expo), React Navigation |
| Admin frontend | HTML/CSS/JS served by Flask (`admin_dashboard.html/css/js`) |
| Email | Amazon SES (`email_service.py`) |
| Payments | PayPal REST API (OAuth2 client-credentials flow) + manual/cash recording |

## AWS Services Used

- **EC2** — hosts the Flask backend (`application.py`) and the standalone admin server
  (`admin_server*.py`); the built web client is also served from EC2 in this setup.
- **RDS (MySQL)** — the application's relational database (`sjincdb` schema in the original
  deployment). Connected to via `mysql-connector-python`.
- **SES (Simple Email Service)** — transactional email notifications (lesson bookings,
  reschedules, payment receipts, account emails) via `email_service.py` and `boto3`.

No AWS credentials are hardcoded anywhere in this repo — `boto3`/SES relies on the standard AWS
credential chain (environment variables, `~/.aws/credentials`, or an EC2 instance IAM role).

## Project Structure

```
MindLab/
├── config/             # API config (apiConfig.js / apiConfig.web.js)
├── data/                # Static data files (DB dump excluded — see .gitignore)
├── functions/           # Shared utility functions
├── hooks/                # React hooks
├── screens/              # React Native screens (one file per screen)
├── services/             # API service modules
├── utils/                # Utility helpers
├── web/                  # Web-specific assets
├── application.py        # Main Flask backend (all routes)
├── admin_server*.py       # Standalone admin server variants (dev / port80 / prod)
├── admin_dashboard.*      # Admin web UI (HTML/CSS/JS)
├── email_service.py       # AWS SES email notifications
├── App.js                 # React Navigation route definitions
├── app.json                # Expo config
└── *.sql                    # Schema creation and migration files
```

## Getting the Software / Running Locally

### Prerequisites

- Node.js (LTS) + npm
- Python 3.10+
- A MySQL-compatible database (local MySQL, or an AWS RDS instance)
- Expo CLI (installed automatically via `npx expo`)
- (Optional) AWS account with SES access, for email notifications
- (Optional) PayPal Developer account, for payment processing

### 1. Clone the repo

```bash
git clone https://github.com/Shaurya-INCNTR/MindLab.git
cd MindLab
```

### 2. Backend setup (Flask)

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
```

Create the database schema by running the `.sql` files in this repo against your MySQL instance
(start with `create_*_schema.sql` files, then `add_*` / `alter_*` migration files in
chronological order — check file timestamps or a schema-tracking table if one exists).

Set the required environment variables (see [Configuration](#configuration) below), then run:

```bash
python application.py
```

### 3. Mobile / web frontend setup (Expo)

```bash
npm install
```

Edit `config/apiConfig.js` and `config/apiConfig.web.js` and replace `YOUR_DEV_SERVER_IP` /
`YOUR_PROD_SERVER_IP` with the address of your running backend.

```bash
npm start          # Expo dev server (scan QR with Expo Go)
npm run web         # Run in a browser
npm run android      # Run on Android
npm run ios           # Run on iOS
```

### 4. Admin dashboard

The admin dashboard is served by `admin_server.py` (dev) or `admin_server_prod.py` (production),
independently of the main Expo app:

```bash
pip install -r admin_requirements.txt
python admin_server.py
```

## Configuration

None of the credentials below are included in this repo — set them as environment variables
before starting the backend.

| Variable | Purpose |
|---|---|
| `RDS_HOST` | MySQL/RDS hostname |
| `RDS_PORT` | MySQL/RDS port (default `3306`) |
| `RDS_USER` | MySQL/RDS username |
| `RDS_PASSWORD` | MySQL/RDS password |
| `RDS_DB_NAME` | Database/schema name |
| `PAYPAL_CLIENT_ID` | PayPal REST API client ID |
| `PAYPAL_CLIENT_SECRET` | PayPal REST API client secret |
| `PAYPAL_BASE_URL` | `https://api-m.sandbox.paypal.com` (sandbox) or `https://api-m.paypal.com` (live) |

AWS SES credentials are **not** set via environment variables in this codebase — `boto3` picks
them up from the standard AWS credential chain (an IAM role on the EC2 instance, or your local
`~/.aws/credentials` / `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` for local development).

## Architecture Notes

- Private Lessons and Group Lessons are intentionally isolated code paths — Group Lesson code
  never writes to private-lesson tables, and vice versa.
- New Flask routes are grouped under `/group-lessons/...` and `/admin/group-lessons/...`,
  separated from `/private-lessons/...` routes with comment delimiters in `application.py`.
- SQL migrations use `CREATE TABLE IF NOT EXISTS` and are additive/idempotent — never edit a
  shipped schema file in place; add a new migration file instead.

