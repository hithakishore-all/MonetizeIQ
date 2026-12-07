'use strict';
/** Checks the copied server in desktop/server starts offline without Slack or Postgres files. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

test('bundled server starts offline and serves the console', async () => {
  const { start } = require(path.join(__dirname, '..', 'server', 'src', 'index.js'));
  const h = await start({ mode: 'offline', host: '127.0.0.1', port: 0, noSlack: true, quiet: true });
  const html = await (await fetch(h.url + '/')).text();
  assert.match(html, /MonetizeIQ/);
  const health = await (await fetch(h.url + '/api/health')).json();
  assert.equal(health.dataset.kind, 'demo');
  await h.close();
});
