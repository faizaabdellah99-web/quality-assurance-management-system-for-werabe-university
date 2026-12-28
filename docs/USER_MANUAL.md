# QAMS user manual

## Everyone
- **Sign in** with your university e-mail. A new or reset account must choose a new password first (8+ characters, upper case, lower case, number).
- **Forgot password:** type your e-mail, press *Forgot your password?* and open the link within 30 minutes. This needs e-mail to be configured; otherwise ask the Administrator.
- **Profile** (your name, bottom left): details, password, notification choices (in app / e-mail) and two-step verification.
- **Notifications:** the bell at the top.
- You are signed out after 30 minutes without activity. Five wrong passwords lock the account for 15 minutes (both can differ if the Administrator changed the settings).

## Teacher
1. *Course plans* → *New* → choose your course → fill in the university form → **Save** → **Submit**. Assessment weights must total 100%.
2. *Progress reports* → *New* (mid or end of semester) → fill in coverage → **Submit**.
3. A **Returned** document shows the reviewer's comment. Edit it and submit again; this creates a new version.
4. A **Rejected** document stays on record; start a new one.
5. *Corrective actions*: open yours, add a note or evidence file, then **Submit** for verification.
6. **Print / PDF** prints the university form.

## Head of Department
- *Courses & schedule*: assign teachers to courses and add class times. Teacher and room clashes are refused.
- Open a document waiting for you → **Approve**, **Return** or **Reject** (the last two need a comment).
- *Coverage summary*, *Reports*, *Delegation* (hand your review authority to someone for a period).

## College Dean
Reviews documents after the HoD. Uses *Reports* for the college and may delegate.

## College QA Committee
- *Observations*: record a classroom observation.
- *Audit findings* → *Record*: unit, description, severity, date and evidence.
- Reports on findings, actions and observations.

## QA Directorate
- **Officer:** validates findings, verifies submitted corrective actions.
- **Director:** final document approval, assigns corrective actions, manages *Templates & archive* (extra template fields and archived records), may delegate.
- Both: reports (PDF / Excel), audit trail with **Check integrity**, edit a finding before it is validated.

## System Administrator
1. *Academic setup*: colleges, departments, courses, academic years and semesters with deadlines.
2. *User management*: add, edit, deactivate, reset password, reset two-step verification.
3. *Security & settings*: failed sign-ins, lockouts, denied access; review days, escalation, lock rules, delegation, required two-step verification.
4. *Backups*: create backups. Restoring is done on the server (`npm run restore`).

The Administrator cannot open course plans, reports or findings.
