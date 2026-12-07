'use strict';
/**
 * Turn a customer CSV into an offline snapshot, so anyone can run MonetizeIQ on their own book
 * without a database. The pricing catalog (categories, benchmarks, outcome playbooks) comes from
 * the bundled snapshot; only the accounts are replaced.
 *
 *   const { snapshot, warnings } = importBookCsv(csvText, baseSnapshot, { today: '2026-12-07', label: 'My book' })
 *
 * Outcome revenue is modeled from each account's tasks_per_month and success_rate. Outcome events
 * (the per-record audit trail behind billed outcomes) are not imported. Mark an account
 * data_flag=missing when you have no outcome signal for it: it then shows as unknown and is left out
 * of totals (MonetizeIQ never treats a missing signal as zero). Throws BookImportError listing every
 * problem with its row number when the file can't be used.
 */

const REQUIRED = ['id', 'category_id', 'name', 'seats', 'tasks_per_month', 'success_rate', 'usage_as_of', 'owner_id'];
const OPTIONAL = ['segment', 'renews', 'data_flag'];
const SEGMENTS = ['Enterprise', 'Mid-market', 'SMB'];
const MAX_ROWS = 20000;

class BookImportError extends Error {
  constructor(problems) {
    super('The CSV could not be imported:\n- ' + problems.join('\n- '));
    this.problems = problems;
  }
}

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', i = 0, q = false;
  text = String(text).replace(/^﻿/, '');
  while (i < text.length) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (ch === '"') { q = false; i++; continue; }
      field += ch; i++; continue;
    }
    if (ch === '"') { q = true; i++; continue; }
    if (ch === ',') { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += ch; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

function importBookCsv(text, base, opts) {
  opts = opts || {};
  const today = opts.today || new Date().toISOString().slice(0, 10);
  const rows = parseCsv(text);
  const problems = [], warnings = [];
  if (rows.length < 2) throw new BookImportError(['The file has no data rows. Start from the template (File → Save CSV template).']);
  const header = rows[0].map(h => h.trim().toLowerCase());
  const missingCols = REQUIRED.filter(c => !header.includes(c));
  if (missingCols.length) throw new BookImportError([`Missing column(s): ${missingCols.join(', ')}. Required: ${REQUIRED.join(', ')}.`]);
  const extra = header.filter(h => h && !REQUIRED.includes(h) && !OPTIONAL.includes(h) && h !== 'scenario');
  if (extra.length) warnings.push(`Ignored column(s): ${extra.join(', ')}.`);
  if (rows.length - 1 > MAX_ROWS) throw new BookImportError([`The file has ${rows.length - 1} rows; the limit is ${MAX_ROWS}.`]);

  const categories = new Set(base.catalog.categories.map(c => c.id));
  const owners = base.owners.map(o => Object.assign({}, o));
  const ownerIds = new Set(owners.map(o => o.id));
  const ids = new Set();
  const accounts = [];

  rows.slice(1).forEach((r, k) => {
    const n = k + 2; // spreadsheet row number
    const v = Object.fromEntries(header.map((h, j) => [h, (r[j] || '').trim()]));
    const bad = msg => problems.push(`Row ${n}: ${msg}`);
    if (!v.id) return bad('id is empty.');
    if (ids.has(v.id)) bad(`id "${v.id}" is used twice.`);
    ids.add(v.id);
    if (!categories.has(v.category_id)) bad(`category_id "${v.category_id}" is not one of: ${[...categories].join(', ')}.`);
    if (!v.name) bad('name is empty.');
    const seats = Number(v.seats), tasks = Number(v.tasks_per_month), s = Number(v.success_rate);
    if (!Number.isInteger(seats) || seats < 1) bad(`seats "${v.seats}" must be a whole number of at least 1.`);
    if (!Number.isFinite(tasks) || tasks < 0) bad(`tasks_per_month "${v.tasks_per_month}" must be a number of 0 or more.`);
    if (!Number.isFinite(s) || s < 0 || s > 1) bad(`success_rate "${v.success_rate}" must be between 0 and 1 (e.g. 0.72).`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.usage_as_of) || Number.isNaN(Date.parse(v.usage_as_of))) bad(`usage_as_of "${v.usage_as_of}" must be a date like 2026-11-30.`);
    else if (v.usage_as_of > today) bad(`usage_as_of ${v.usage_as_of} is in the future.`);
    if (!v.owner_id) bad('owner_id is empty.');
    let segment = v.segment || 'Mid-market';
    if (!SEGMENTS.includes(segment)) { bad(`segment "${v.segment}" must be one of: ${SEGMENTS.join(', ')} (or leave it empty).`); segment = 'Mid-market'; }
    const flag = (v.data_flag || '').toLowerCase();
    if (flag && !['stale', 'missing'].includes(flag)) bad(`data_flag "${v.data_flag}" must be stale, missing or empty.`);
    if (v.owner_id && !ownerIds.has(v.owner_id)) {
      ownerIds.add(v.owner_id);
      owners.push({ id: v.owner_id, name: v.owner_id, email: '', role: 'Account owner' });
    }
    accounts.push({
      id: v.id, category_id: v.category_id, name: v.name, segment, seats, tasks_per_month: tasks, success_rate: s,
      renews: v.renews || '', usage_as_of: v.usage_as_of, owner_id: v.owner_id, data_flag: flag, scenario: ''
    });
  });
  if (problems.length) throw new BookImportError(problems.slice(0, 25).concat(problems.length > 25 ? [`…and ${problems.length - 25} more.`] : []));

  const used = new Set(accounts.map(a => a.category_id));
  warnings.push(`Imported ${accounts.length} account(s) across ${used.size} categor${used.size === 1 ? 'y' : 'ies'}. Outcome revenue is modeled from each account's success_rate; the per-record outcome audit trail is not imported.`);
  const catalog = Object.assign({}, base.catalog, { demoToday: today, scenarios: [] });
  return {
    snapshot: {
      generatedFrom: 'csv import',
      dataset: { kind: 'imported', label: opts.label || 'Imported book', importedAt: today, accounts: accounts.length },
      config: { demo_today: today },
      catalog, owners, accounts, events: []
    },
    warnings
  };
}

/** A CSV template: the header plus two example rows. */
function templateCsv() {
  return ['id,category_id,name,segment,seats,tasks_per_month,success_rate,renews,usage_as_of,owner_id,data_flag',
    'acme-001,support,Acme Corp,Enterprise,450,120000,0.72,Jun 2027,2026-11-30,owner@yourco.com,',
    'globex-002,sdr,Globex,Mid-market,60,8000,0.41,Feb 2027,2026-11-28,owner@yourco.com,'].join('\n') + '\n';
}

module.exports = { importBookCsv, parseCsv, templateCsv, BookImportError, REQUIRED, OPTIONAL };
