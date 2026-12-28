# QAMS – Quality Assurance Management System (Werabe University)

MERN implementation of Chapters 1–5: six roles, course plan and progress report approval
(HoD → Dean → QA Directorate), versions, scheduling with conflict detection, observations,
findings, corrective actions, reports (PDF/Excel), notifications, hash-linked audit trail,
delegation, templates, archiving and encrypted backups.

## University forms
Course plans and progress reports use the Werabe University forms (`frontend/src/forms.jsx`).
Open a document and use **Print / PDF**; HoD, Dean and QA Directorate also get a department
**Coverage summary sheet**. Signature lines stay blank for wet signatures (BR-04).

If you seeded a database with an earlier copy of this project, start with an empty database
and run `npm run seed` again.

## Folders
| Folder | What it is |
|---|---|
| `backend/` | API server (Node.js, Express). Starts at `src/index.js`; database models in `src/models.js`; API routes in `src/routes/` |
| `frontend/` | Web pages (React) |
| `docs/` | User manual, database design, requirements, testing |
| `deploy/` | Files for a real server |

## Quick start (frontend, backend and database)
Pick one:

- **Docker** (includes the database): install Docker Desktop, then `docker compose up --build`.
- **Windows:** install Node.js 20+ and MongoDB Community Server, then double-click `start.bat`.
- **Linux / macOS:** with Node.js and MongoDB running, `./start.sh`.

Then open http://localhost:4000 and sign in with a demo account below. These quick starts create demo accounts, so use them on your own computer only.
The database design is in `docs/DATABASE.md`.

## Run it for development

Needed: Node.js 20 or newer, and MongoDB (MongoDB Community Server installed locally, or a
free MongoDB Atlas cluster).

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env   then edit the values
npm run seed              # demo accounts and data (only on an empty database)
npm start                 # http://localhost:4000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev               # open http://localhost:5173
```

Production: run `npm run build` in `frontend`, then start the server; it serves the built UI.
Put it behind Nginx with HTTPS, set `NODE_ENV=production` and a strong `JWT_SECRET`.

## Demo accounts (password `Qams@2026`)

| E-mail | Role |
|---|---|
| admin@wru.edu.et | System Administrator |
| teacher@wru.edu.et | Teacher |
| hod@wru.edu.et | Head of Department |
| dean@wru.edu.et | College Dean |
| committee@wru.edu.et | College QA Committee |
| director@wru.edu.et | QA Directorate – Director |
| officer@wru.edu.et | QA Directorate – Officer |

Do not run the seed on a real deployment.

## Demo path
1. teacher: Course plans → New → fill in → Submit.
2. hod → dean → director: open it from the dashboard or list and Approve (or Return).
3. committee: Audit findings → Record. officer: Validate. director: Assign action to the HoD.
4. hod: Corrective actions → add note → Submit. officer: Verify and close.
5. director: Reports → PDF / Excel; Audit trail → Check integrity.

## Real deployment
Do not seed. Create the first administrator, then add everything else in the app:
```bash
ADMIN_EMAIL=you@wru.edu.et ADMIN_NAME="Your Name" ADMIN_PASSWORD='Temp#2026x' npm run create-admin
```
`deploy/` has an Nginx (HTTPS) config, a systemd service and MongoDB users that cannot change the audit log.

Settings in `backend/.env` (see `.env.example`): `FILE_KEY` encrypts uploaded files (losing it means losing them),
`CLAMAV_HOST` turns on malware scanning, `SMTP_URL` turns on e-mail and password reset, `BACKUP_KEY` turns on daily backups.

## Documents
- `docs/USER_MANUAL.md`
- `docs/REQUIREMENTS.md` (FREQ, BR and TC traceability, and differences from Chapters 1–5)
- `docs/TESTING.md` (tests, acceptance sheet, usability questionnaire)

## Tests
```bash
cd backend
npm test                                                   # rules and security, no database
TEST_MONGO_URI="mongodb://127.0.0.1:27017/qams_test" npm test   # TC-01..TC-17 (empties that database)
```
In Windows PowerShell: `$env:TEST_MONGO_URI="mongodb://127.0.0.1:27017/qams_test"; npm test`

## Status
Verified: unit tests for business rules and security functions pass, the client builds, and the main screens were
checked with sample data. **Not yet verified:** anything that needs a running MongoDB, including the end-to-end
tests, and the load test.

## Choices to confirm with your advisor
- Final approval and action assignment need the Director permission level; officers validate and verify.
- One course plan per course and term (as in Section 4.3.2).
- A rejected document stays on record and the teacher starts a new one.
- BR-04 (validity of electronic approval) and BR-08 to BR-16 still need university confirmation.
