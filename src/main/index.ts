// ============================================================================
// Archilore — Electron 主进程入口
// ============================================================================

import { app, BrowserWindow, shell } from 'electron';
import { join } from 'path';
import { existsSync } from 'fs';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import { registerIpcHandlers } from './ipc/index.js';

function getPreloadPath(): string {
  const candidates = [
    join(__dirname, '../preload/index.mjs'),
    join(__dirname, '../preload/index.js'),
    join(__dirname, '../preload/index.cjs'),
  ];
  return candidates.find((p) => existsSync(p)) || join(__dirname, '../preload/index.mjs');
}

function getAppIconPath(): string | undefined {
  const candidates = [
    join(__dirname, '../../resources/icon.png'),
    join(__dirname, '../resources/icon.png'),
    join(process.cwd(), 'resources/icon.png'),
  ];
  return candidates.find((p) => existsSync(p));
}

function createWindow(): BrowserWindow {
  const iconPath = getAppIconPath();
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Archilore — 筑界',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: getPreloadPath(),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.on('preload-error', (event, preloadPath, error) => {
    console.error(`[Preload Error] Failed to load ${preloadPath}:`, error);
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // Dev: load from vite dev server; Prod: load built HTML
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  return mainWindow;
}

// ---- App Lifecycle ----

app.whenReady().then(() => {
  // Set app user model id for Windows
  electronApp.setAppUserModelId('com.archilore.app');

  // Register IPC channels
  registerIpcHandlers();

  // Dev: open DevTools with F12, ignore Cmd+R in production
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  createWindow();

  app.on('activate', () => {
    // macOS: re-create window when dock icon clicked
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
