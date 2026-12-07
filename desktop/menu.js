'use strict';
/** Application menu: import your own book, get the template, switch back to the demo. */
const { Menu, shell } = require('electron');

function buildMenu(actions) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Import customer book (CSV)…', accelerator: 'CmdOrCtrl+O', click: actions.importCsv },
      { label: 'Save CSV template…', click: actions.saveTemplate },
      { label: 'Use demo book', click: actions.useDemo },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit' }
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [
      { label: 'Read the guide', click: () => shell.openExternal('https://github.com/hithakishore-all/monetizeiq#readme') },
      { label: 'Report a problem', click: () => shell.openExternal('https://github.com/hithakishore-all/monetizeiq/issues') },
      { label: 'Show data folder', click: actions.showData }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu };
