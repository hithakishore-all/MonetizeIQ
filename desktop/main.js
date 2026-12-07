'use strict';
/**
 * MonetizeIQ desktop app. Starts the same server as `npm run offline` inside the app, on a random
 * local port bound to 127.0.0.1, and shows the web console in a window. Nothing leaves the computer.
 *
 * Your data lives in the app's data folder (Help → Show data folder):
 *   book.json       your imported book (absent = the bundled demo book)
 *   decisions.json  approvals and the audit log, kept across restarts
 */
const { app, BrowserWindow, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { buildMenu } = require('./menu');

const SERVER = path.join(__dirname, 'server');
const { start } = require(path.join(SERVER, 'src', 'index.js'));
const { importBookCsv, templateCsv } = require(path.join(SERVER, 'src', 'book-import.js'));

let win = null;
let handle = null;
const dataDir = () => app.getPath('userData');
const bookPath = () => path.join(dataDir(), 'book.json');
const decisionsPath = () => path.join(dataDir(), 'decisions.json');

async function startServer() {
  if (handle) { await handle.close(); handle = null; }
  const imported = fs.existsSync(bookPath());
  handle = await start({
    mode: 'offline', host: '127.0.0.1', port: 0, noSlack: true, quiet: true,
    fixture: imported ? bookPath() : undefined,
    persistPath: imported ? decisionsPath() : path.join(dataDir(), 'demo-decisions.json')
  });
  return imported;
}

async function load() {
  const imported = await startServer();
  let label = 'Demo book (fictional)';
  if (imported) { try { label = JSON.parse(fs.readFileSync(bookPath(), 'utf8')).dataset.label; } catch (_) { /* keep default */ } }
  win.setTitle(`MonetizeIQ · ${label}`);
  await win.loadURL(handle.url + '/#map');
}

async function importCsv() {
  const r = await dialog.showOpenDialog(win, { title: 'Import your customer book', properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePaths[0]) return;
  const file = r.filePaths[0];
  const base = JSON.parse(fs.readFileSync(path.join(SERVER, 'fixtures', 'snapshot.json'), 'utf8'));
  try {
    const { snapshot, warnings } = importBookCsv(fs.readFileSync(file, 'utf8'), base, { label: path.basename(file, path.extname(file)) });
    if (fs.existsSync(bookPath())) {
      const ok = await dialog.showMessageBox(win, { type: 'question', buttons: ['Replace', 'Cancel'], defaultId: 1, cancelId: 1,
        message: 'Replace your current imported book?', detail: 'Approvals recorded against the current book are kept in decisions.json.' });
      if (ok.response !== 0) return;
    }
    fs.writeFileSync(bookPath(), JSON.stringify(snapshot));
    await load();
    dialog.showMessageBox(win, { type: 'info', message: 'Book imported', detail: warnings.join('\n') });
  } catch (e) {
    dialog.showMessageBox(win, { type: 'error', message: 'That file could not be imported', detail: (e.problems || [e.message]).join('\n') });
  }
}

async function saveTemplate() {
  const r = await dialog.showSaveDialog(win, { title: 'Save CSV template', defaultPath: 'monetizeiq-book-template.csv' });
  if (!r.canceled && r.filePath) fs.writeFileSync(r.filePath, templateCsv());
}

async function useDemo() {
  if (!fs.existsSync(bookPath())) return;
  const ok = await dialog.showMessageBox(win, { type: 'question', buttons: ['Switch to demo', 'Cancel'], defaultId: 1, cancelId: 1,
    message: 'Switch back to the demo book?', detail: 'Your imported book is removed from MonetizeIQ (your CSV file is not touched).' });
  if (ok.response !== 0) return;
  fs.rmSync(bookPath());
  await load();
}

app.whenReady().then(async () => {
  win = new BrowserWindow({ width: 1440, height: 920, minWidth: 1000, minHeight: 680, title: 'MonetizeIQ', show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  // Links to benchmarks and docs open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (handle && !url.startsWith(handle.url)) { e.preventDefault(); shell.openExternal(url); } });
  win.once('ready-to-show', () => win.show());
  buildMenu({ importCsv, saveTemplate, useDemo, showData: () => shell.openPath(dataDir()) });
  try { await load(); }
  catch (e) { dialog.showErrorBox('MonetizeIQ could not start', e.message); app.quit(); return; }
  // Smoke test hook (used by CI and scripts/smoke.sh): save a screenshot of the first screen, then quit.
  if (process.env.MONETIZEIQ_SCREENSHOT) {
    setTimeout(async () => {
      fs.writeFileSync(process.env.MONETIZEIQ_SCREENSHOT, (await win.webContents.capturePage()).toPNG());
      app.quit();
    }, 2500);
  }
});

app.on('window-all-closed', async () => { if (handle) await handle.close(); app.quit(); });
