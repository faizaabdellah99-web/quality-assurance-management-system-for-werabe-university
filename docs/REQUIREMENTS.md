# Requirements traceability (Chapters 1–5)

**How to read "Check".** *Unit* = automated test that has passed. *DB* = covered by `backend/test/api.test.js`, which needs MongoDB and **has not been run yet**. *Manual* = implemented, to be checked by hand. No requirement that needs a database has been run end to end.

## Functional requirements
| ID | Where | Check |
|---|---|---|
| FREQ-01 Login, bcrypt | routes/auth.js | DB |
| FREQ-02 Six roles | lib/rules.js, models.js | DB |
| FREQ-03 Role-based access | lib/http.js | DB |
| FREQ-04 User management | routes/admin.js, User management | Manual |
| FREQ-05 Login/logout audit | routes/auth.js | Manual |
| FREQ-06 Colleges, departments, courses, terms | routes/admin.js, Academic setup | Manual |
| FREQ-07 Teacher assignment | routes/schedule.js | Manual |
| FREQ-08 Schedule conflicts | routes/schedule.js | Unit |
| FREQ-09 Course plan online | routes/documents.js, forms.jsx | Unit (form rules), DB |
| FREQ-10 Progress report online | routes/documents.js, forms.jsx | Unit (form rules) |
| FREQ-11 Versions | routes/documents.js | DB |
| FREQ-12 Search | Documents page | Manual |
| FREQ-13 Return and resubmit | routes/documents.js | Unit, DB |
| FREQ-14 Templates | Templates & archive (extra fields on the university form) | Manual |
| FREQ-15 HoD → Dean → QA | lib/rules.js | Unit, DB |
| FREQ-16 Decision record | models.js (Approval) | DB |
| FREQ-17 Notify reviewer/teacher | lib/services.js | Manual |
| FREQ-18 Delegation | Delegation page, settings | Manual |
| FREQ-19 Status display | document list and page | Manual |
| FREQ-20 Findings with severity | routes/quality.js | DB |
| FREQ-21 Evidence files, type/size | lib/services.js | Unit (type check) |
| FREQ-22 Validation | routes/quality.js | DB |
| FREQ-23 Assign actions | routes/quality.js | DB |
| FREQ-24 Update and submit | routes/quality.js | DB |
| FREQ-25 Verify and close | routes/quality.js | DB |
| FREQ-26 Deadline alerts | jobs.js | Manual |
| FREQ-27 Classroom observation | routes/quality.js | Manual |
| FREQ-28 Reports | routes/reports.js (7 reports) | Manual |
| FREQ-29 PDF / Excel | routes/reports.js | DB |
| FREQ-30 Dashboards | routes/reports.js, Dashboard | Manual |
| FREQ-31 Archive and retention | Templates & archive. Records are never deleted automatically; the retention years value is recorded only | Manual |
| FREQ-32 Submission/decision notices | lib/services.js | Manual |
| FREQ-33 Notification preferences | Profile | Manual |
| FREQ-34 Deadline notices | jobs.js | Manual |
| FREQ-35 Immutable audit trail | models.js, deploy/mongo-users.js | DB |

## Business rules
| Rule | Implementation |
|---|---|
| BR-01 Approved templates | University forms |
| BR-02 Submission time | Term deadlines; late submissions are marked |
| BR-03 Approval order | Enforced |
| BR-04 Validity of approval | Electronic decision recorded; printed form keeps wet-signature lines. **University must decide** |
| BR-05 Finding follow-up | Action needs a responsible person and deadline |
| BR-06 Verified closure | Enforced |
| BR-07 Report basis | Reports show each status and count verified actions separately |
| BR-08 Account lock | 5 attempts by default (configurable) |
| BR-09 Administrator limits | Enforced |
| BR-10 Timetable conflict | Enforced |
| BR-11 Version preservation | Enforced |
| BR-12 File restriction | PDF, Word, Excel, JPEG, PNG up to 20 MB |
| BR-13 Mandatory comment | Enforced |
| BR-14 Data scope | Enforced |
| BR-15 Evidence for verification | Enforced |
| BR-16 Append-only log | Enforced |

BR-08 to BR-16 are proposed rules in Chapter 4 and still need university confirmation.

## Test cases
| TC | Status |
|---|---|
| TC-08, TC-09, TC-10 | Rule-level unit tests pass; full API test not run |
| TC-01 to TC-07, TC-11 to TC-17 | Written in api.test.js, **not run** |
| TC-18 (50 users, 95% under 3 s) | `npm run loadtest` script provided, **not run** |

## Differences from the documents
- **Code structure:** Chapter 5 shows separate routes, controllers, services and models with named service classes. This code uses `routes/` plus `lib/`. Update the class/package diagrams or say so in the report.
- **Tools:** Jest and Supertest are used. There is no JMeter plan; a Node load script replaces it.
- **Printed forms:** the university form has HoD and Dean signature lines only; QA Directorate approval is recorded in the system.
- **Sample forms:** the sample course plan and progress report list different assessment breakdowns. Ask which is official.
- **Out of scope (Section 1.7.1):** attendance, grades and similar are not built.

## Work people must do
OWASP ZAP security scan, pilot with real users, training, UAT sign-off, HTTPS certificate and server setup.
