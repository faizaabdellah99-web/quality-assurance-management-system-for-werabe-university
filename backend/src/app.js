import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import config from './config.js';
import auth from './routes/auth.js';
import admin from './routes/admin.js';
import schedule from './routes/schedule.js';
import documents from './routes/documents.js';
import quality from './routes/quality.js';
import reports from './routes/reports.js';
import { authenticate } from './lib/http.js';
import { AppError } from './lib/rules.js';

const app = express();
app.set('trust proxy', 'loopback');
app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } } }));
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get('/api/v1/health', (req, res) => {
  const db = mongoose.connection.readyState === 1;
  res.status(db ? 200 : 503).json({ status: db ? 'ok' : 'down', database: db, uptime: Math.round(process.uptime()) });
});
app.use('/api/v1/auth', auth);
const api = express.Router();
api.use(authenticate, admin, schedule, documents, quality, reports);
app.use('/api/v1', api);
app.use('/api', (req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Unknown API path' }));

// In production the built React app is served by the same server.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
}

app.use((err, req, res, _next) => {
  if (err instanceof AppError) return res.status(err.status).json({ code: err.code, message: err.message, details: err.details });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ code: 'FILE_SIZE', message: 'File is larger than 20 MB' });
  if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ code: 'INVALID', message: 'Please check the values you entered', details: err.message });
  if (err.code === 11000) return res.status(409).json({ code: 'DUPLICATE', message: 'This record already exists' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ code: 'INVALID', message: 'Malformed request' });
  console.error(err);
  return res.status(500).json({ code: 'SERVER_ERROR', message: 'Something went wrong' });
});
export default app;
