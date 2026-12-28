// Deadline reminders (FREQ-26, FREQ-34) and the daily backup.
import config from './config.js';
import { getSettings } from './lib/settings.js';
import { Assignment, Term, Course } from './models.js';
import { Action, CoursePlan, ProgressReport, User, Notification } from './models.js';
import { notify } from './lib/services.js';
import { runBackup, listBackups } from './lib/backup.js';

const DAY = 864e5;
export async function sendReminders(now = new Date()) {
  const notRecently = { $or: [{ remindedAt: null }, { remindedAt: { $lt: new Date(now - DAY) } }] };
  const actions = await Action.find({ status: { $in: ['OPEN', 'IN_PROGRESS'] }, deadline: { $lt: new Date(+now + 3 * DAY) }, ...notRecently });
  for (const a of actions) {
    const overdue = a.deadline < now;
    await notify(a.assigneeId, 'deadlines', `Corrective action ${overdue ? 'is OVERDUE' : 'is due soon'}: ${a.task.slice(0, 150)}`, `/actions/${a._id}`);
    await Action.updateOne({ _id: a._id }, { remindedAt: now });
  }
  const { reviewDays, escalateDays } = await getSettings();
  // Teachers who have not submitted a course plan and whose deadline is within 3 days.
  const soon = await Term.find({ active: true, planDeadline: { $gte: now, $lt: new Date(+now + 3 * DAY) } });
  for (const term of soon) {
    for (const a of await Assignment.find({ termId: term._id })) {
      if (await CoursePlan.exists({ courseId: a.courseId, termId: term._id, latestVersion: { $gt: 0 } })) continue;
      const course = await Course.findById(a.courseId);
      const message = `Course plan for ${course.code} is due on ${term.planDeadline.toISOString().slice(0, 10)}.`;
      if (!await Notification.exists({ userId: a.teacherId, message, createdAt: { $gt: new Date(now - DAY) } })) await notify(a.teacherId, 'deadlines', message, '/documents/course-plans');
    }
  }
  for (const [path, Model] of [['course-plans', CoursePlan], ['progress-reports', ProgressReport]]) {
    const waiting = await Model.find({ status: { $in: ['UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA'] }, levelSince: { $lt: new Date(now - Math.max(reviewDays - 1, 0) * DAY) }, ...notRecently });
    for (const d of waiting) {
      const who = d.currentLevel === 'HOD' ? { role: 'HOD', departmentId: d.departmentId }
        : d.currentLevel === 'DEAN' ? { role: 'DEAN', collegeId: d.collegeId } : { role: 'QA_DIRECTORATE', qaLevel: 'DIRECTOR' };
      await notify(await User.find(who).distinct('_id'), 'deadlines', now - d.levelSince > reviewDays * DAY ? `A document has been waiting for your review for over ${reviewDays} days.` : 'A document review is due within a day.', `/documents/${path}/${d._id}`);
      // Escalation: tell the next level when a review is long overdue.
      if (escalateDays && now - d.levelSince > (reviewDays + escalateDays) * DAY) {
        const next = d.currentLevel === 'HOD' ? { role: 'DEAN', collegeId: d.collegeId } : { role: 'QA_DIRECTORATE', qaLevel: 'DIRECTOR' };
        await notify(await User.find(next).distinct('_id'), 'deadlines', `Escalation: a review at ${d.currentLevel} level is overdue.`, `/documents/${path}/${d._id}`);
      }
      await Model.updateOne({ _id: d._id }, { remindedAt: now });
    }
  }
}

export function startJobs() {
  const tick = async () => {
    try {
      await sendReminders();
      const [last] = await listBackups();
      if (config.backupKey && (!last || Date.now() - last.createdAt > DAY)) await runBackup();
    } catch (err) { console.error('job failed', err); }
  };
  tick();
  setInterval(tick, 60 * 60 * 1000).unref();
}
