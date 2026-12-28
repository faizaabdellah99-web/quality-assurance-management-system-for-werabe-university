// Writes docs/DATABASE.md from the Mongoose models (no database connection needed).
import fs from 'node:fs';
import mongoose from 'mongoose';
import '../src/models.js';

const lines = ['# Database (MongoDB)', '', 'Database name: `qams`. Collections and indexes are created automatically on first run.',
  'Uploaded files are stored in GridFS. Every collection has `_id`; most also have `createdAt` and `updatedAt`.', ''];
for (const model of Object.values(mongoose.models)) {
  lines.push(`## ${model.modelName} (\`${model.collection.collectionName}\`)`, '', '| Field | Type | Rules |', '|---|---|---|');
  for (const [name, type] of Object.entries(model.schema.paths)) {
    if (['_id', '__v', 'createdAt', 'updatedAt'].includes(name)) continue;
    const o = type.options;
    const rules = [o.required && 'required', o.unique && 'unique', o.ref && `→ ${o.ref}`, type.enumValues?.length && type.enumValues.join(' / ')].filter(Boolean);
    lines.push(`| ${name} | ${type.instance} | ${rules.join(', ')} |`);
  }
  const indexes = model.schema.indexes().map(([keys, o]) => `${Object.keys(keys).join(' + ')}${o?.unique ? ' (unique)' : ''}`);
  if (indexes.length) lines.push('', `Indexes: ${indexes.join('; ')}`);
  lines.push('');
}
fs.writeFileSync(new URL('../../docs/DATABASE.md', import.meta.url), lines.join('\n'));
