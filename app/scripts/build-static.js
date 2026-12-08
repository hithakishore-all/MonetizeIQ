'use strict';
/**
 * Builds the static, in-browser version of the web console (no server): the real console, the same
 * engine, static-api.js answering the API routes, and data.json from the offline snapshot.
 *   npm run build:static                  -> app/dist-static/
 *   npm run build:static -- --out=DIR --inject=FILE   (FILE is HTML inserted before <main>, e.g. a video section)
 */
const fs = require('fs');
const path = require('path');
const { createOfflineStore } = require('../src/stores/offline');

const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
const out = path.resolve(arg('out') || path.join(__dirname, '..', 'dist-static'));
const inject = arg('inject');
const pub = path.join(__dirname, '..', 'public');

(async () => {
  const store = createOfflineStore();
  const accounts = await store.accounts();
  const events = {};
  for (const a of accounts) events[a.id] = await store.events(a.id);
  const data = { demoToday: (await store.config()).demoToday, catalog: await store.catalog(), owners: await store.owners(), accounts, events };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(data));
  for (const f of ['engine.js', 'static-api.js']) fs.copyFileSync(path.join(pub, f), path.join(out, f));
  let html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  html = html.replace('<script src="engine.js"></script>', '<script>window.MIQ_STATIC=true;</script>\n<script src="engine.js"></script>');
  if (inject) html = html.replace('\n<main>', '\n' + fs.readFileSync(path.resolve(inject), 'utf8') + '\n<main>');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  console.log(`[build:static] ${out}: index.html, engine.js, static-api.js, data.json (${(fs.statSync(path.join(out, 'data.json')).size / 1e6).toFixed(1)} MB)`);
})();
