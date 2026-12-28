# Testing and acceptance

## Automated
```bash
cd backend
npm test
TEST_MONGO_URI="mongodb://127.0.0.1:27017/qams_test" npm test   # empties that database
npm run loadtest -- http://localhost:4000                        # TC-18, against a seeded server
```
Security scan (manual): run an OWASP ZAP baseline scan against a test server, never against live data.

## User acceptance sheet
| # | Scenario | Role | Pass / Fail | Comment |
|---|---|---|---|---|
| 1 | Sign in; see own dashboard | All | | |
| 2 | Assign course and create timetable without clashes | HoD | | |
| 3 | Submit a course plan | Teacher | | |
| 4 | Return it with a comment; teacher resubmits | HoD, Teacher | | |
| 5 | Approve at all three levels | HoD, Dean, Director | | |
| 6 | Submit a progress report and print the coverage summary | Teacher, HoD | | |
| 7 | Record an observation and a finding with evidence | Committee | | |
| 8 | Validate, assign, complete, verify an action | Officer, Director, HoD | | |
| 9 | Export a report to PDF and Excel | Dean | | |
| 10 | Create a user; view audit trail; make a backup | Administrator | | |

Tester: ______________  Unit: ______________  Signature: ______________  Date: ______________

## Usability questionnaire (1 = strongly disagree, 5 = strongly agree)
1. I could find what I needed without help.
2. The forms match the university forms I know.
3. I always knew the status of my documents.
4. Error messages told me what to fix.
5. The system is faster than the paper process.
6. I would use this system.

What should be improved? ________________________________________
