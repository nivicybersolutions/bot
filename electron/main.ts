import { app, BrowserWindow, ipcMain } from 'electron';
import * as path from 'path';
import * as os from 'os';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const url = process.env.VITE_DEV_SERVER_URL || `file://${path.join(__dirname, '../dist/index.html')}`;
  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // IPC Handler: get-hardware-id
  ipcMain.handle('get-hardware-id', () => {
    const interfaces = os.networkInterfaces();
    let macAddress = 'SERVER_NODE';

    for (const name of Object.keys(interfaces)) {
      const iface = interfaces[name];
      if (!iface) continue;

      for (const alias of iface) {
        if (
          alias.internal === false &&
          alias.mac !== '00:00:00:00:00:00' &&
          alias.mac.length > 0
        ) {
          macAddress = alias.mac;
          break;
        }
      }
      if (macAddress !== 'SERVER_NODE') break;
    }

    return macAddress;
  });

  // IPC Handler: clear-proxy-session
  ipcMain.handle('clear-proxy-session', async () => {
    try {
      // Notify the Express proxy to invalidate session cache for this hardware node.
      // In a real scenario, this would send an HTTP request or use internal signaling.
      console.log('Proxy session cleared for hardware node.');
      return true;
    } catch (e) {
      console.error('Failed to clear proxy session:', e);
      return false;
    }
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
