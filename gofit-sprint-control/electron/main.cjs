const { app, BrowserWindow, dialog, globalShortcut, ipcMain, screen } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

let appPort = Number(process.env.GOFIT_CONTROL_PORT ?? process.env.PORT ?? 3001);
const APP_HOST = "127.0.0.1";
const START_TIMEOUT_MS = 20000;
const BLUETOOTH_SELECTION_DELAY_MS = 900;

let adminWindow = null;
let displayWindow = null;
let serverStarted = false;
const bluetoothSelections = new Map();

app.commandLine.appendSwitch("enable-experimental-web-platform-features");
app.commandLine.appendSwitch("enable-web-bluetooth");

function getBaseUrl() {
  return process.env.GOFIT_CONTROL_URL ?? `http://${APP_HOST}:${appPort}`;
}

function writeLog(message) {
  try {
    const stamp = new Date().toISOString();
    const logPath = path.join(app.getPath("userData"), "desktop.log");
    fs.appendFileSync(logPath, `[${stamp}] ${message}\n`, "utf8");
  } catch {
    // Logging is best-effort only.
  }
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once("error", () => {
      resolve(false);
    });

    server.once("listening", () => {
      server.close(() => resolve(true));
    });

    server.listen(port, APP_HOST);
  });
}

async function findAvailablePort(preferredPort) {
  for (let port = preferredPort; port < preferredPort + 20; port += 1) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }

  throw new Error(`사용 가능한 로컬 포트를 찾을 수 없습니다. 시작 포트: ${preferredPort}`);
}

function waitForServer() {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(`${getBaseUrl()}/admin`, (response) => {
        response.resume();
        resolve();
      });

      request.on("error", (error) => {
        if (Date.now() - startedAt > START_TIMEOUT_MS) {
          reject(error);
          return;
        }

        setTimeout(check, 300);
      });

      request.setTimeout(1200, () => {
        request.destroy();
      });
    };

    check();
  });
}

async function startBundledServer() {
  if (process.env.GOFIT_CONTROL_URL || serverStarted) {
    return;
  }

  const serverRoot = app.isPackaged
    ? path.join(process.resourcesPath, "app-server")
    : path.join(__dirname, "..", ".next", "standalone");
  const serverEntry = path.join(serverRoot, "server.js");

  if (!fs.existsSync(serverEntry)) {
    throw new Error(
      `Built server was not found: ${serverEntry}. Run npm run build before launching the desktop app.`,
    );
  }

  appPort = await findAvailablePort(appPort);
  writeLog(`Starting bundled server on ${getBaseUrl()} from ${serverRoot}`);
  process.env.PORT = String(appPort);
  process.env.HOSTNAME = APP_HOST;
  process.chdir(serverRoot);
  require(serverEntry);
  serverStarted = true;
  await waitForServer();
  writeLog(`Bundled server ready on ${getBaseUrl()}`);
}

function getPreloadPath() {
  return path.join(__dirname, "preload.cjs");
}

function isRunnDevice(device) {
  return /runn/i.test(device.deviceName ?? "");
}

function mergeBluetoothDevices(previousDevices, nextDevices) {
  const devicesById = new Map();

  [...previousDevices, ...nextDevices].forEach((device) => {
    devicesById.set(device.deviceId, device);
  });

  return Array.from(devicesById.values());
}

function createBluetoothLabel(device, index) {
  const name = device.deviceName?.trim() || `러닝 센서 ${index + 1}`;
  return `${name} (${device.deviceId})`;
}

function setupBluetoothSelection(window) {
  window.webContents.on("select-bluetooth-device", (event, devices, callback) => {
    event.preventDefault();

    const webContentsId = window.webContents.id;
    const existing = bluetoothSelections.get(webContentsId);
    const nextDevices = mergeBluetoothDevices(existing?.devices ?? [], devices);

    if (existing?.timer) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(async () => {
      const selection = bluetoothSelections.get(webContentsId);

      if (!selection) {
        return;
      }

      bluetoothSelections.delete(webContentsId);

      const candidates = selection.devices.filter(isRunnDevice);
      const choices = (candidates.length > 0 ? candidates : selection.devices)
        .filter((device) => device.deviceId)
        .slice(0, 10);

      if (choices.length === 0) {
        selection.callback("");
        return;
      }

      if (choices.length === 1) {
        selection.callback(choices[0].deviceId);
        return;
      }

      const cancelId = choices.length;
      const result = await dialog.showMessageBox(window, {
        type: "question",
        title: "러닝 센서 선택",
        message: "이 머신에 고정할 러닝 센서를 선택하세요.",
        detail: "등록 후에는 저장된 센서 권한으로 재연결을 시도합니다.",
        buttons: [...choices.map(createBluetoothLabel), "취소"],
        cancelId,
        defaultId: 0,
        noLink: true,
      });

      selection.callback(
        result.response >= 0 && result.response < choices.length
          ? choices[result.response].deviceId
          : "",
      );
    }, BLUETOOTH_SELECTION_DELAY_MS);

    bluetoothSelections.set(webContentsId, {
      devices: nextDevices,
      callback,
      timer,
    });
  });
}

function createAdminWindow() {
  if (adminWindow && !adminWindow.isDestroyed()) {
    return adminWindow;
  }

  adminWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    title: "GOFIT SPRINT Control",
    backgroundColor: "#050505",
    webPreferences: {
      contextIsolation: true,
      experimentalFeatures: true,
      nodeIntegration: false,
      preload: getPreloadPath(),
    },
  });

  setupBluetoothSelection(adminWindow);
  adminWindow.loadURL(`${getBaseUrl()}/admin`);
  adminWindow.on("closed", () => {
    adminWindow = null;
  });

  return adminWindow;
}

function getDisplayTarget() {
  const displays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();
  return displays.find((display) => display.id !== primaryDisplay.id) ?? primaryDisplay;
}

function openDisplayWindow() {
  const targetDisplay = getDisplayTarget();
  const bounds = targetDisplay.bounds;

  if (displayWindow && !displayWindow.isDestroyed()) {
    displayWindow.setBounds(bounds);
    displayWindow.setFullScreen(true);
    displayWindow.show();
    displayWindow.focus();
    return;
  }

  displayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    fullscreen: true,
    autoHideMenuBar: true,
    title: "GOFIT SPRINT Display",
    backgroundColor: "#000000",
    webPreferences: {
      contextIsolation: true,
      experimentalFeatures: true,
      nodeIntegration: false,
      preload: getPreloadPath(),
    },
  });

  setupBluetoothSelection(displayWindow);
  displayWindow.loadURL(`${getBaseUrl()}/display`);
  displayWindow.on("closed", () => {
    displayWindow = null;
  });
}

function focusAdminWindow() {
  const displays = screen.getAllDisplays();

  if (displayWindow && !displayWindow.isDestroyed() && displays.length <= 1) {
    displayWindow.hide();
  }

  const window = createAdminWindow();
  window.show();

  if (window.isMinimized()) {
    window.restore();
  }

  window.focus();
}

function registerShortcuts() {
  globalShortcut.register("Control+Alt+A", () => {
    focusAdminWindow();
  });

  globalShortcut.register("Control+Alt+D", () => {
    openDisplayWindow();
  });
}

const singleInstanceLock = app.requestSingleInstanceLock();

if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    focusAdminWindow();
  });

  app.whenReady().then(async () => {
    ipcMain.handle("gofit:open-display", () => {
      openDisplayWindow();
    });
    ipcMain.handle("gofit:show-admin", () => {
      focusAdminWindow();
    });

    try {
      await startBundledServer();
      createAdminWindow();
      registerShortcuts();
    } catch (error) {
      writeLog(`Startup failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
      dialog.showErrorBox(
        "GOFIT SPRINT Control 실행 실패",
        error instanceof Error ? error.message : String(error),
      );
      app.quit();
    }
  });

  app.on("activate", () => {
    focusAdminWindow();
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});
