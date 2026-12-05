// Ember — Electron main process.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_DIR = path.join(__dirname, 'app');

// Serve the app from ember://app/ so the page can fetch its data files like a normal website.
protocol.registerSchemesAsPrivileged([
  { scheme: 'ember', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0d0b0a',
    title: 'Ember',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL('ember://app/index.html');

  // Development aid: EMBER_SNAPSHOT=out.png renders, saves a screenshot and quits.
  // EMBER_SNAPSHOT_JS can hold script to run in the page first (e.g. to switch modes).
  if (process.env.EMBER_SNAPSHOT) {
    win.webContents.on('console-message', (e) => console.log(`[page ${e.level}] ${e.message}`));
    win.webContents.once('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 3500));
      if (process.env.EMBER_SNAPSHOT_JS) {
        await win.webContents.executeJavaScript(process.env.EMBER_SNAPSHOT_JS).catch((err) => console.log('snapshot js error', err));
        await new Promise((r) => setTimeout(r, 2500));
      }
      const img = await win.webContents.capturePage();
      require('node:fs').writeFileSync(process.env.EMBER_SNAPSHOT, img.toPNG());
      app.quit();
    });
  }

  // Links to sources open in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('ember://')) {
      e.preventDefault();
      if (url.startsWith('https://')) shell.openExternal(url);
    }
  });
}

app.whenReady().then(() => {
  protocol.handle('ember', (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(APP_DIR, decodeURIComponent(pathname)));
    if (!file.startsWith(APP_DIR)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
