'use strict';
/**
 * Tests for what the desktop app adds: importing your own book from CSV, and decisions that
 * survive a restart. Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { start } = require('../src/index');
const { importBookCsv, parseCsv, templateCsv, BookImportError } = require('../src/book-import');

const base = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'snapshot.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'miq-'));

test('parseCsv handles quotes, commas and newlines inside quotes', () => {
  const rows = parseCsv('a,b\n"x, y","say ""hi""\nthere"\n');
  assert.deepEqual(rows, [['a', 'b'], ['x, y', 'say "hi"\nthere']]);
});

test('the template imports cleanly', () => {
  const { snapshot, warnings } = importBookCsv(templateCsv(), base, { today: '2026-12-07', label: 'Template' });
  assert.equal(snapshot.accounts.length, 2);
  assert.equal(snapshot.events.length, 0);
  assert.equal(snapshot.dataset.kind, 'imported');
  assert.equal(snapshot.config.demo_today, '2026-12-07');
  assert.ok(snapshot.owners.some(o => o.id === 'owner@yourco.com'), 'unknown owners are added');
  assert.ok(warnings.some(w => /audit trail is not imported/.test(w)), 'says outcome events are not imported');
});

test('bad rows are all reported with row numbers', () => {
  const csv = 'id,category_id,name,seats,tasks_per_month,success_rate,usage_as_of,owner_id\n' +
    'a,nope,A,10,100,0.5,2026-11-01,o\n' +
    'a,support,,0,-1,1.5,2030-01-01,\n';
  assert.throws(() => importBookCsv(csv, base, { today: '2026-12-07' }), err => {
    assert.ok(err instanceof BookImportError);
    const t = err.problems.join(' | ');
    for (const s of ['Row 2: category_id "nope"', 'Row 3: id "a" is used twice', 'Row 3: name is empty', 'Row 3: seats', 'Row 3: tasks_per_month', 'Row 3: success_rate', 'in the future', 'Row 3: owner_id is empty']) {
      assert.ok(t.includes(s), `expected "${s}" in: ${t}`);
    }
    return true;
  });
});

test('missing columns are named', () => {
  assert.throws(() => importBookCsv('id,name\nx,y\n', base), /Missing column\(s\): category_id/);
});

test('an imported book runs through the real server, and decisions persist across restarts', async () => {
  const { snapshot } = importBookCsv(templateCsv(), base, { today: '2026-12-07', label: 'My book' });
  const book = path.join(tmp, 'book.json');
  const saved = path.join(tmp, 'decisions.json');
  fs.writeFileSync(book, JSON.stringify(snapshot));
  const opts = { mode: 'offline', port: 0, host: '127.0.0.1', noSlack: true, quiet: true, fixture: book, persistPath: saved };

  let h = await start(opts);
  const health = await (await fetch(h.url + '/api/health')).json();
  assert.equal(health.dataset.kind, 'imported');
  assert.equal(health.dataset.label, 'My book');
  const accounts = await (await fetch(h.url + '/api/accounts')).json();
  assert.equal(accounts.length, 2);
  const bookRes = await (await fetch(h.url + '/api/book/support')).json();
  assert.equal(bookRes.accounts, 1);
  const r = await fetch(h.url + '/api/decisions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId: 'acme-001', model: 'credit', approverId: 'owner@yourco.com' }) });
  const body = await r.json();
  assert.ok([200, 201, 409, 422].includes(r.status), `unexpected status ${r.status}: ${JSON.stringify(body)}`);
  const before = await (await fetch(h.url + '/api/audit')).json();
  await h.close();
  assert.ok(fs.existsSync(saved), 'decisions file written');

  h = await start(opts);
  const after = await (await fetch(h.url + '/api/audit')).json();
  assert.equal(after.length, before.length, 'audit log survived the restart');
  await h.close();
});
