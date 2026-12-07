'use strict';
/**
 * Copies the MonetizeIQ server (../app) into ./server so the desktop app ships the exact same
 * engine, API and web console as the repo. Re-run after changing anything in app/ (npm start
 * and npm run dist do it for you). Slack and Postgres are left out: the desktop app is offline only.
 */
const fs = require('fs');
const path = require('path');

const from = path.join(__dirname, '..', '..', 'app');
const to = path.join(__dirname, '..', 'server');
fs.rmSync(to, { recursive: true, force: true });
for (const item of ['src', 'public', 'fixtures', 'package.json']) {
  fs.cpSync(path.join(from, item), path.join(to, item), { recursive: true });
}
// The desktop app never loads these; dropping them keeps the download small.
fs.rmSync(path.join(to, 'src', 'slack.js'));
fs.rmSync(path.join(to, 'src', 'stores', 'postgres.js'));
console.log('[sync] copied app/ into desktop/server');
