import {
  FTMS_SERVICE,
  FTMS_TREADMILL_DATA,
  RSC_MEASUREMENT,
  RSC_SERVICE,
  parseFtmsTreadmillData,
  parseRscMeasurement,
} from "./runn-ble-measurements";
import type { RunnPartialSample } from "./runn-ble-measurements";
import type {
  RunnSensorConnectOptions,
  RunnSensorDevice,
  RunnSensorListener,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
  RunnSensorStatus,
} from "./types";

const RSC_SPEED_PRIORITY_WINDOW_MS = 2500;

type WebBluetoothCharacteristic = {
  value?: DataView;
  addEventListener: (
    type: "characteristicvaluechanged",
    listener: (event: Event) => void,
  ) => void;
  removeEventListener: (
    type: "characteristicvaluechanged",
    listener: (event: Event) => void,
  ) => void;
  startNotifications: () => Promise<WebBluetoothCharacteristic>;
  stopNotifications: () => Promise<WebBluetoothCharacteristic>;
};

type WebBluetoothService = {
  getCharacteristic: (uuid: string) => Promise<WebBluetoothCharacteristic>;
};

type WebBluetoothServer = {
  connected: boolean;
  connect: () => Promise<WebBluetoothServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<WebBluetoothService>;
};

type WebBluetoothDevice = {
  id: string;
  name?: string;
  gatt?: WebBluetoothServer;
  addEventListener: (
    type: "gattserverdisconnected",
    listener: () => void,
  ) => void;
};

type WebBluetoothApi = {
  getDevices?: () => Promise<WebBluetoothDevice[]>;
  requestDevice: (options: {
    filters?: Array<{ namePrefix?: string; services?: string[] }>;
    optionalServices?: string[];
  }) => Promise<WebBluetoothDevice>;
};

type WebBluetoothNavigator = Navigator & {
  bluetooth?: WebBluetoothApi;
};

type ActiveNotification = {
  characteristic: WebBluetoothCharacteristic;
  listener: (event: Event) => void;
};

function getBluetoothApi() {
  const bluetooth = (navigator as WebBluetoothNavigator).bluetooth;

  if (!bluetooth) {
    throw new Error("이 브라우저는 러닝 센서 블루투스 연결을 지원하지 않습니다.");
  }

  return bluetooth;
}

function normalizeDeviceName(name: string | null | undefined) {
  return (name ?? "").trim();
}

function toRunnDevice(device: WebBluetoothDevice): RunnSensorDevice {
  return {
    deviceId: device.id,
    name: normalizeDeviceName(device.name) || null,
    rssi: null,
  };
}

function matchesTargetDevice(
  device: RunnSensorDevice,
  target: RunnSensorConnectOptions | undefined,
) {
  if (!target?.deviceId && !target?.deviceName) {
    return true;
  }

  const targetName = normalizeDeviceName(target.deviceName);
  const deviceName = normalizeDeviceName(device.name);

  return (
    (!!target.deviceId && device.deviceId === target.deviceId) ||
    (!!targetName && deviceName === targetName)
  );
}

function readCharacteristicValue(event: Event) {
  const target = event.target as WebBluetoothCharacteristic | null;
  return target?.value ?? null;
}

export function createWebBluetoothRunnSensorProvider(): RunnSensorProvider {
  let snapshot: RunnSensorSnapshot = {
    status: "idle",
    sample: null,
    discoveredDevices: [],
    connectedDevice: null,
    errorMessage: null,
  };
  let activeDevice: WebBluetoothDevice | null = null;
  let activeServer: WebBluetoothServer | null = null;
  let activeNotifications: ActiveNotification[] = [];
  let lastRscSpeedTimestamp: number | null = null;
  let speedSequence = 0;
  const deviceCache = new Map<string, WebBluetoothDevice>();
  const listeners = new Set<RunnSensorListener>();

  function emit(
    status: RunnSensorStatus,
    sample = snapshot.sample,
    errorMessage: string | null = null,
    connectedDevice = snapshot.connectedDevice,
    discoveredDevices = snapshot.discoveredDevices,
  ) {
    snapshot = {
      status,
      sample,
      discoveredDevices,
      connectedDevice,
      errorMessage,
    };

    listeners.forEach((listener) => listener(snapshot));
  }

  function emitError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    emit("error", snapshot.sample, message);
  }

  function rememberDevice(device: WebBluetoothDevice) {
    deviceCache.set(device.id, device);
    const nextDevice = toRunnDevice(device);
    const devices = [
      nextDevice,
      ...snapshot.discoveredDevices.filter(
        (knownDevice) => knownDevice.deviceId !== nextDevice.deviceId,
      ),
    ].slice(0, 12);

    emit(snapshot.status, snapshot.sample, null, snapshot.connectedDevice, devices);
    return nextDevice;
  }

  function emitSample(
    partial: RunnPartialSample | null,
    connectedDevice: RunnSensorDevice,
  ) {
    if (!partial) {
      return;
    }

    const previous = snapshot.sample;
    const timestamp = performance.now();
    const isRscSpeed = partial.channel === "rsc" && partial.speedUpdated === true;
    const isFtmsSpeed = partial.channel === "ftms" && partial.speedUpdated === true;
    const speedUpdated =
      isRscSpeed ||
      (isFtmsSpeed &&
        (lastRscSpeedTimestamp === null ||
          timestamp - lastRscSpeedTimestamp > RSC_SPEED_PRIORITY_WINDOW_MS));

    if (isRscSpeed) {
      lastRscSpeedTimestamp = timestamp;
    }

    if (speedUpdated) {
      speedSequence += 1;
    }

    const speedKph = speedUpdated
      ? partial.speedKph
      : previous?.speedKph ?? 0;
    const speedMps = speedUpdated
      ? partial.speedMps
      : previous?.speedMps ?? 0;

    if (
      typeof speedMps !== "number" ||
      typeof speedKph !== "number" ||
      !Number.isFinite(speedMps) ||
      !Number.isFinite(speedKph)
    ) {
      return;
    }

    const sample: RunnSensorSample = {
      speedKph,
      speedMps,
      rawSpeedKph: speedUpdated
        ? partial.rawSpeedKph ?? speedKph
        : previous?.rawSpeedKph ?? null,
      rawSpeedMps: speedUpdated
        ? partial.rawSpeedMps ?? speedMps
        : previous?.rawSpeedMps ?? null,
      inclineGrade:
        partial.inclineGrade !== undefined
          ? partial.inclineGrade
          : previous?.inclineGrade ?? null,
      cadence:
        partial.cadence !== undefined ? partial.cadence : previous?.cadence ?? null,
      speedUpdated,
      speedSequence: speedUpdated
        ? speedSequence
        : previous?.speedSequence ?? speedSequence,
      speedTimestamp: speedUpdated
        ? timestamp
        : previous?.speedTimestamp ?? null,
      timestamp,
      deviceId: connectedDevice.deviceId,
    };

    emit("receiving", sample, null, connectedDevice);
  }

  async function requestRunnDevice() {
    return getBluetoothApi().requestDevice({
      filters: [
        { namePrefix: "RUNN" },
        { namePrefix: "Runn" },
        { namePrefix: "runn" },
        { services: [FTMS_SERVICE] },
        { services: [RSC_SERVICE] },
      ],
      optionalServices: [FTMS_SERVICE, RSC_SERVICE],
    });
  }

  async function findCachedDevice(options?: RunnSensorConnectOptions) {
    if (!options?.deviceId && !options?.deviceName) {
      return null;
    }

    const cachedDevice = [...deviceCache.values()].find((device) =>
      matchesTargetDevice(toRunnDevice(device), options),
    );

    if (cachedDevice) {
      return cachedDevice;
    }

    const getDevices = getBluetoothApi().getDevices;

    if (!getDevices) {
      return null;
    }

    const devices = await getDevices();
    const targetDevice = devices.find((device) =>
      matchesTargetDevice(toRunnDevice(device), options),
    );

    if (targetDevice) {
      deviceCache.set(targetDevice.id, targetDevice);
    }

    return targetDevice ?? null;
  }

  async function findRunnDevice(options?: RunnSensorConnectOptions) {
    return (await findCachedDevice(options)) ?? requestRunnDevice();
  }

  async function subscribeToCharacteristic(
    server: WebBluetoothServer,
    serviceUuid: string,
    characteristicUuid: string,
    listener: (event: Event) => void,
  ) {
    const service = await server.getPrimaryService(serviceUuid);
    const characteristic = await service.getCharacteristic(characteristicUuid);
    await characteristic.startNotifications();
    characteristic.addEventListener("characteristicvaluechanged", listener);
    activeNotifications.push({ characteristic, listener });
  }

  async function subscribeToMeasurements(
    server: WebBluetoothServer,
    device: RunnSensorDevice,
  ) {
    let notificationCount = 0;

    try {
      await subscribeToCharacteristic(
        server,
        FTMS_SERVICE,
        FTMS_TREADMILL_DATA,
        (event) => {
          const value = readCharacteristicValue(event);
          emitSample(value ? parseFtmsTreadmillData(value) : null, device);
        },
      );
      notificationCount += 1;
    } catch {
      // Some RUNN devices may expose only one measurement service.
    }

    try {
      await subscribeToCharacteristic(
        server,
        RSC_SERVICE,
        RSC_MEASUREMENT,
        (event) => {
          const value = readCharacteristicValue(event);
          emitSample(value ? parseRscMeasurement(value) : null, device);
        },
      );
      notificationCount += 1;
    } catch {
      // Some RUNN devices may expose only one measurement service.
    }

    if (notificationCount === 0) {
      throw new Error("러닝 센서 측정값을 구독할 수 없습니다.");
    }
  }

  async function stopNotifications() {
    const notifications = activeNotifications;
    activeNotifications = [];

    await Promise.allSettled(
      notifications.map(async ({ characteristic, listener }) => {
        characteristic.removeEventListener("characteristicvaluechanged", listener);
        await characteristic.stopNotifications();
      }),
    );
  }

  return {
    async scan() {
      if (
        snapshot.status === "scanning" ||
        snapshot.status === "connecting" ||
        snapshot.status === "connected" ||
        snapshot.status === "receiving" ||
        snapshot.status === "ready"
      ) {
        return;
      }

      try {
        emit("scanning", snapshot.sample, null, null, []);
        const device = await requestRunnDevice();
        rememberDevice(device);
        emit("idle", snapshot.sample, null, null, snapshot.discoveredDevices);
      } catch (error) {
        emitError(error);
      }
    },

    async connect(options) {
      if (
        snapshot.status === "scanning" ||
        snapshot.status === "connecting" ||
        snapshot.status === "connected" ||
        snapshot.status === "receiving" ||
        snapshot.status === "ready"
      ) {
        return;
      }

      try {
        emit("connecting", null);
        const browserDevice = await findRunnDevice(options);
        const device = rememberDevice(browserDevice);
        activeDevice = browserDevice;
        activeDevice.addEventListener("gattserverdisconnected", () => {
          activeDevice = null;
          activeServer = null;
          lastRscSpeedTimestamp = null;
          activeNotifications = [];
          emit("idle", null, "러닝 센서 연결이 해제되었습니다.", null);
        });

        if (!activeDevice.gatt) {
          throw new Error("러닝 센서 블루투스 서비스를 사용할 수 없습니다.");
        }

        activeServer = await activeDevice.gatt.connect();
        emit("connected", null, null, device);
        await subscribeToMeasurements(activeServer, device);
      } catch (error) {
        activeDevice = null;
        activeServer = null;
        lastRscSpeedTimestamp = null;
        await stopNotifications();
        emitError(error);
      }
    },

    disconnect() {
      void stopNotifications();
      const server = activeServer;
      activeDevice = null;
      activeServer = null;
      lastRscSpeedTimestamp = null;

      if (server?.connected) {
        server.disconnect();
      }

      emit("idle", null, null, null, snapshot.discoveredDevices);
    },

    getSnapshot() {
      return snapshot;
    },

    subscribe(listener: RunnSensorListener) {
      listeners.add(listener);
      listener(snapshot);

      return () => {
        listeners.delete(listener);
      };
    },
  };
}
