/**
 * FlipDesk Desktop (Electron Main Process for Windows / macOS / Linux)
 * Packages the FlipDesk 2D animation studio into a native Windows desktop application.
 */
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const isDev = process.env.ELECTRON_DEV === 'true';
let mainWindow = null;

// Single-instance lock so double-clicking .flipdesk.json files on Windows focuses the running studio
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getPendingProjectFileFromArgs(argv) {
  const match = argv.find(
    (arg) => typeof arg === 'string' && arg.toLowerCase().endsWith('.flipdesk.json') && fs.existsSync(arg)
  );
  return match || null;
}

function sendProjectFileToWindow(win, filePath) {
  if (!win || !filePath) return;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    win.webContents.send('flipdesk:open-project-file', {
      filePath,
      contents: raw,
    });
  } catch (err) {
    console.error('Failed to read FlipDesk project file:', err);
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 720,
    minHeight: 520,
    resizable: true,
    title: 'FlipDesk — Desktop 2D Animation Studio',
    backgroundColor: '#141518',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    const pendingFile = getPendingProjectFileFromArgs(process.argv);
    if (pendingFile) {
      sendProjectFileToWindow(mainWindow, pendingFile);
    }
  });

  // Open external links in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // Minimal native application menu (Alt reveals menu bar on Windows)
  const template = [
    {
      label: 'File',
      submenu: [{ role: 'quit', label: 'Exit FlipDesk' }],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'togglefullscreen' },
        ...(isDev ? [{ role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('second-instance', (_event, commandLine) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    const pendingFile = getPendingProjectFileFromArgs(commandLine);
    if (pendingFile) {
      sendProjectFileToWindow(mainWindow, pendingFile);
    }
  }
});

app.whenReady().then(() => {
  app.setAppUserModelId('app.flipdesk.studio');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('flipdesk:get-desktop-info', () => ({
  isElectron: true,
  platform: process.platform,
  version: app.getVersion(),
}));
