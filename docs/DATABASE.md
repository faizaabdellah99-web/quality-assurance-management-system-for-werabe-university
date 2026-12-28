# Database (MongoDB)

Database name: `qams`. Collections and indexes are created automatically on first run.
Uploaded files are stored in GridFS. Every collection has `_id`; most also have `createdAt` and `updatedAt`.

## User (`users`)

| Field | Type | Rules |
|---|---|---|
| name | String | required |
| email | String | required, unique |
| passwordHash | String | required |
| role | String | required, TEACHER / HOD / DEAN / QA_COMMITTEE / QA_DIRECTORATE / SYSTEM_ADMIN |
| qaLevel | String | DIRECTOR / OFFICER |
| departmentId | ObjectId | → Department |
| collegeId | ObjectId | → College |
| status | String | ACTIVE / LOCKED / DEACTIVATED |
| failedAttempts | Number |  |
| lockedUntil | Date |  |
| tokenVersion | Number |  |
| mustChangePassword | Boolean |  |
| preferences.submissions.inApp | Boolean |  |
| preferences.submissions.email | Boolean |  |
| preferences.decisions.inApp | Boolean |  |
| preferences.decisions.email | Boolean |  |
| preferences.deadlines.inApp | Boolean |  |
| preferences.deadlines.email | Boolean |  |
| preferences.actions.inApp | Boolean |  |
| preferences.actions.email | Boolean |  |
| preferences.assignments.inApp | Boolean |  |
| preferences.assignments.email | Boolean |  |
| phone | String |  |
| mfaEnabled | Boolean |  |
| mfaSecret | String |  |
| resetHash | String |  |
| resetExpires | Date |  |

Indexes: email (unique)

## College (`colleges`)

| Field | Type | Rules |
|---|---|---|
| name | String | required |
| code | String | required, unique |
| active | Boolean |  |

Indexes: code (unique)

## Department (`departments`)

| Field | Type | Rules |
|---|---|---|
| name | String | required |
| code | String | required, unique |
| collegeId | ObjectId | required, → College |
| active | Boolean |  |

Indexes: code (unique)

## Course (`courses`)

| Field | Type | Rules |
|---|---|---|
| title | String | required |
| code | String | required, unique |
| creditHours | Number | required |
| departmentId | ObjectId | required, → Department |
| active | Boolean |  |

Indexes: code (unique)

## AcademicTerm (`academicterms`)

| Field | Type | Rules |
|---|---|---|
| year | String | required |
| semester | Number | required |
| start | Date | required |
| end | Date | required |
| planDeadline | Date |  |
| reportDeadline | Date |  |
| midDeadline | Date |  |
| active | Boolean |  |

Indexes: year + semester (unique)

## Assignment (`assignments`)

| Field | Type | Rules |
|---|---|---|
| courseId | ObjectId | required, → Course |
| teacherId | ObjectId | required, → User |
| termId | ObjectId | required, → AcademicTerm |

Indexes: courseId + teacherId + termId (unique)

## ScheduleSlot (`scheduleslots`)

| Field | Type | Rules |
|---|---|---|
| assignmentId | ObjectId | required, → Assignment |
| teacherId | ObjectId | required, → User |
| termId | ObjectId | required, → AcademicTerm |
| day | String | required, MON / TUE / WED / THU / FRI / SAT |
| startTime | Number | required |
| endTime | Number | required |
| room | String | required |

Indexes: termId + day

## CoursePlan (`courseplans`)

| Field | Type | Rules |
|---|---|---|
| courseId | ObjectId | required, → Course |
| teacherId | ObjectId | required, → User |
| termId | ObjectId | required, → AcademicTerm |
| departmentId | ObjectId | required, → Department |
| collegeId | ObjectId | required, → College |
| status | String | DRAFT / UNDER_HOD / UNDER_DEAN / UNDER_QA / APPROVED / RETURNED / REJECTED |
| currentLevel | String | HOD / DEAN / QA /  |
| returnedByLevel | String | HOD / DEAN / QA /  |
| latestVersion | Number |  |
| draft.content | Mixed |  |
| draft.fileIds | Array |  |
| draft.revisionReason | String |  |
| isLate | Boolean |  |
| current | Boolean |  |
| archived | Boolean |  |
| submittedAt | Date |  |
| levelSince | Date |  |
| remindedAt | Date |  |

Indexes: courseId + termId (unique); status

## ProgressReport (`progressreports`)

| Field | Type | Rules |
|---|---|---|
| courseId | ObjectId | required, → Course |
| teacherId | ObjectId | required, → User |
| termId | ObjectId | required, → AcademicTerm |
| departmentId | ObjectId | required, → Department |
| collegeId | ObjectId | required, → College |
| status | String | DRAFT / UNDER_HOD / UNDER_DEAN / UNDER_QA / APPROVED / RETURNED / REJECTED |
| currentLevel | String | HOD / DEAN / QA /  |
| returnedByLevel | String | HOD / DEAN / QA /  |
| latestVersion | Number |  |
| draft.content | Mixed |  |
| draft.fileIds | Array |  |
| draft.revisionReason | String |  |
| isLate | Boolean |  |
| current | Boolean |  |
| archived | Boolean |  |
| submittedAt | Date |  |
| levelSince | Date |  |
| remindedAt | Date |  |
| type | String | required, MID / END |

Indexes: courseId + termId + type (unique); status

## DocumentVersion (`documentversions`)

| Field | Type | Rules |
|---|---|---|
| documentId | ObjectId | required |
| documentType | String | required, COURSE_PLAN / PROGRESS_REPORT |
| versionNo | Number | required |
| content | Mixed |  |
| templateFields | Array |  |
| fileIds | Array |  |
| revisionReason | String |  |
| authorId | ObjectId | → User |
| locked | Boolean |  |

Indexes: documentId + versionNo (unique)

## Approval (`approvals`)

| Field | Type | Rules |
|---|---|---|
| versionId | ObjectId | required, → DocumentVersion |
| documentId | ObjectId | required |
| versionNo | Number |  |
| reviewerId | ObjectId | required, → User |
| onBehalfOf | ObjectId | → User |
| level | String | required, HOD / DEAN / QA |
| decision | String | required, APPROVE / RETURN / REJECT |
| comment | String |  |

Indexes: versionId + level (unique); documentId

## Template (`templates`)

| Field | Type | Rules |
|---|---|---|
| docType | String | required, COURSE_PLAN / PROGRESS_REPORT |
| version | Number | required |
| active | Boolean |  |
| fields | Array |  |

Indexes: docType + version (unique)

## Delegation (`delegations`)

| Field | Type | Rules |
|---|---|---|
| fromUserId | ObjectId | required, → User |
| toUserId | ObjectId | required, → User |
| start | Date | required |
| end | Date | required |
| reason | String |  |
| revoked | Boolean |  |

## Observation (`observations`)

| Field | Type | Rules |
|---|---|---|
| courseId | ObjectId | required, → Course |
| observerId | ObjectId | required, → User |
| teacherId | ObjectId | → User |
| departmentId | ObjectId | → Department |
| collegeId | ObjectId | → College |
| date | Date | required |
| checklist | Array |  |
| notes | String |  |

## Finding (`findings`)

| Field | Type | Rules |
|---|---|---|
| title | String | required |
| description | String | required |
| severity | String | required, MINOR / MAJOR / CRITICAL |
| date | Date | required |
| departmentId | ObjectId | required, → Department |
| collegeId | ObjectId | required, → College |
| observationId | ObjectId | → Observation |
| recordedBy | ObjectId | → User |
| status | String | RECORDED / VALIDATED / ASSIGNED / CLOSED / DISMISSED |
| statusReason | String |  |
| validatedBy | ObjectId | → User |
| archived | Boolean |  |

## CorrectiveAction (`correctiveactions`)

| Field | Type | Rules |
|---|---|---|
| findingId | ObjectId | required, → Finding |
| assigneeId | ObjectId | required, → User |
| task | String | required |
| deadline | Date | required |
| status | String | OPEN / IN_PROGRESS / SUBMITTED / VERIFIED |
| progressNotes | Array |  |
| verifiedBy | ObjectId | → User |
| verificationResult | String |  |
| remindedAt | Date |  |

Indexes: status + assigneeId + deadline

## EvidenceFile (`evidencefiles`)

| Field | Type | Rules |
|---|---|---|
| fileId | ObjectId | required |
| name | String |  |
| mimeType | String |  |
| size | Number |  |
| checksum | String |  |
| ownerType | String | required, COURSE_PLAN / PROGRESS_REPORT / FINDING / ACTION |
| ownerId | ObjectId | required |
| uploadedBy | ObjectId | → User |

Indexes: ownerType + ownerId

## Notification (`notifications`)

| Field | Type | Rules |
|---|---|---|
| userId | ObjectId | required, → User |
| category | String |  |
| message | String |  |
| link | String |  |
| read | Boolean |  |

Indexes: userId + read

## Setting (`settings`)

| Field | Type | Rules |
|---|---|---|
| key | String | required, unique |
| values | Mixed |  |

Indexes: key (unique)

## AuditLog (`auditlogs`)

| Field | Type | Rules |
|---|---|---|
| seq | Number | required, unique |
| userId | ObjectId | → User |
| actor | String |  |
| action | String |  |
| targetType | String |  |
| targetId | String |  |
| details | String |  |
| time | Date |  |
| previousHash | String |  |
| hash | String |  |

Indexes: seq (unique); time + userId
