// Security and workflow settings the administrator can change (stored in the database).
import config from '../config.js';
import { Setting } from '../models.js';

export const defaults = () => ({ allowDelegation: config.allowDelegation, reviewDays: config.reviewDays, escalateDays: 0, lockAttempts: 5, lockMinutes: 15, requireMfa: false, retentionYears: 5 });
export const LIMITS = { reviewDays: [1, 60], escalateDays: [0, 90], lockAttempts: [3, 10], lockMinutes: [1, 1440], retentionYears: [1, 50] };

export async function getSettings() {
  const saved = await Setting.findOne({ key: 'system' }).lean();
  return { ...defaults(), ...saved?.values };
}
