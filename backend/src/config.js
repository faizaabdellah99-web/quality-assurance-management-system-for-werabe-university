import 'dotenv/config';
const env = process.env;
if (env.NODE_ENV === 'production' && (!env.JWT_SECRET || env.JWT_SECRET.startsWith('change-'))) {
  throw new Error('Set a strong JWT_SECRET before running in production');
}
export default {
  port: Number(env.PORT || 4000),
  mongoUri: env.MONGO_URI || 'mongodb://127.0.0.1:27017/qams',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret',
  jwtExpires: env.JWT_EXPIRES || '2h',
  clientOrigin: env.CLIENT_ORIGIN || 'http://localhost:5173',
  allowDelegation: env.ALLOW_DELEGATION !== 'false',
  reviewDays: Number(env.REVIEW_DAYS || 5),
  backupDir: env.BACKUP_DIR || './backups',
  backupKey: env.BACKUP_KEY || '',
  retentionDays: Number(env.BACKUP_RETENTION_DAYS || 30),
  smtpUrl: env.SMTP_URL || '',
  fileKey: env.FILE_KEY || '',
  clamHost: env.CLAMAV_HOST || '',
  clamPort: Number(env.CLAMAV_PORT || 3310),
  mailFrom: env.MAIL_FROM || 'qams@wru.edu.et',
};
