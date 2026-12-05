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
    backgroundColor: '#060b1c',
    title: 'Ember',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Scripted screenshots keep drawing even when the window is behind others.
      backgroundThrottling: !process.env.EMBER_SNAPSHOT,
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

// ------------------------------------------------------------------ detail elevation tiles
// When the globe is zoomed in, the page asks for ember://app/tiles/<level>/<ty>/<tx>.bin. Each tile is
// 480 x 480 heights (Int16, metres, north row first) from ETOPO 2022, fetched once from NOAA's ERDDAP
// server and kept on disk, so an area only downloads the first time it is viewed.
const TILE = 480;
const STRIDES = [4, 2, 1]; // in 15" source cells: 1', 30", 15"
const ERDDAP = 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.dods';
const pendingTiles = new Map();

async function loadTile(level, ty, tx) {
  const fs = require('node:fs/promises');
  const dir = path.join(app.getPath('userData'), 'tiles');
  const file = path.join(dir, `${level}-${ty}-${tx}.bin`);
  try { return await fs.readFile(file); } catch {}
  const s = STRIDES[level], span = TILE * s; // tile size in source cells
  const i0 = 43200 - (ty + 1) * span, j0 = tx * span; // source rows run south -> north, columns from 180°W
  const url = `${ERDDAP}?z%5B${i0}:${s}:${i0 + (TILE - 1) * s}%5D%5B${j0}:${s}:${j0 + (TILE - 1) * s}%5D`;
  const res = await net.fetch(url);
  if (!res.ok) throw new Error(`ERDDAP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const d = buf.indexOf('Data:\n') + 6;
  if (d < 6 || buf.readUInt32BE(d) !== TILE * TILE) throw new Error('unexpected tile format');
  const out = Buffer.alloc(TILE * TILE * 2);
  for (let r = 0; r < TILE; r++) {
    const src = d + 8 + (TILE - 1 - r) * TILE * 4; // flip to north row first
    for (let c = 0; c < TILE; c++) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(buf.readFloatBE(src + c * 4)))), (r * TILE + c) * 2);
  }
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, out);
  return out;
}

function serveTile(pathname) {
  const m = /^\/tiles\/([0-2])\/(\d+)\/(\d+)\.bin$/.exec(pathname);
  if (!m) return new Response('Not found', { status: 404 });
  const [level, ty, tx] = m.slice(1).map(Number);
  const deg = (TILE * STRIDES[level]) / 240;
  if (ty >= 180 / deg || tx >= 360 / deg) return new Response('Not found', { status: 404 });
  const key = `${level}-${ty}-${tx}`;
  if (!pendingTiles.has(key)) pendingTiles.set(key, loadTile(level, ty, tx).finally(() => pendingTiles.delete(key)));
  return pendingTiles.get(key)
    .then((data) => new Response(data, { headers: { 'content-type': 'application/octet-stream' } }))
    .catch(() => new Response('Unavailable', { status: 503 }));
}

app.whenReady().then(() => {
  protocol.handle('ember', (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/tiles/')) return serveTile(pathname);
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
