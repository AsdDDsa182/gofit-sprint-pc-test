import { BleClient, ScanMode } from "@capacitor-community/bluetooth-le";
import type { BleDevice, ScanResult } from "@capacitor-community/bluetooth-le";
import type {
  RunnDistanceSource,
  RunnSensorConnectOptions,
  RunnSensorDevice,
  RunnSensorListener,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
  RunnSensorStatus,
} from "./types";

const FTMS_SERVICE = "00001826-0000-1000-8000-00805f9b34fb";
const FTMS_TREADMILL_DATA = "00002acd-0000-1000-8000-00805f9b34fb";
const RSC_SERVICE = "00001814-0000-1000-8000-00805f9b34fb";
const RSC_MEASUREMENT = "00002a53-0000-1000-8000-00805f9b34fb";
const RUNN_SCAN_TIMEOUT_MS = 10000;
const STOP_SPEED_THRESHOLD_KPH = 0.2;

type RunnPartialSample = {
  speedKph?: number;
  speedMps?: number;
  rawSpeedKph?: number;
  rawSpeedMps?: number;
  inclineGrade?: number | null;
  cadence?: number | null;
  totalDistanceMeters?: number | null;
  ftmsTotalDistanceMeters?: number | null;
  rscTotalDistanceMeters?: number | null;
  totalDistanceSource?: Exclude<RunnDistanceSource, "speed"> | null;
  speedUpdated?: boolean;
  totalDistanceUpdated?: boolean;
};

type ScanResultSummary = {
  devices: RunnSensorDevice[];
  targetDevice: RunnSensorDevice | null;
};

function normalizeUuid(uuid: string) {
  return uuid.toLowerCase();
}

function normalizeDeviceName(name: string | null | undefined) {
  return (name ?? "").trim();
}

function toRunnDevice(
  device: BleDevice,
  rssi: number | null = null,
  fallbackName: string | null = null,
): RunnSensorDevice {
  return {
    deviceId: device.deviceId,
    name: normalizeDeviceName(device.name) || fallbackName,
    rssi,
  };
}

function isLikelyRunnDevice(result: ScanResult) {
  const name = normalizeDeviceName(result.device.name || result.localName);
  const advertisedServices = result.uuids ?? result.device.uuids ?? [];

  return (
    name.toLowerCase().includes("runn") ||
    advertisedServices.some((uuid) =>
      [FTMS_SERVICE, RSC_SERVICE].includes(normalizeUuid(uuid)),
    )
  );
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

function readUint24(view: DataView, offset: number) {
  return (
    view.getUint8(offset) |
    (view.getUint8(offset + 1) << 8) |
    (view.getUint8(offset + 2) << 16)
  );
}

function applySpeedDeadband(speedKph: number) {
  const rawSpeedKph = Math.max(0, speedKph);
  const speedKphForDistance =
    rawSpeedKph < STOP_SPEED_THRESHOLD_KPH ? 0 : rawSpeedKph;

  return {
    speedKph: speedKphForDistance,
    speedMps: speedKphForDistance / 3.6,
    rawSpeedKph,
    rawSpeedMps: rawSpeedKph / 3.6,
  };
}

function parseFtmsTreadmillData(value: DataView): RunnPartialSample | null {
  if (value.byteLength < 2) {
    return null;
  }

  const flags = value.getUint16(0, true);
  let offset = 2;
  const partial: RunnPartialSample = {};

  if ((flags & 0x1) === 0) {
    if (value.byteLength < offset + 2) {
      return null;
    }

    Object.assign(
      partial,
      applySpeedDeadband(value.getUint16(offset, true) * 0.01),
    );
    partial.speedUpdated = true;
    offset += 2;
  }

  if (flags & (1 << 1)) {
    offset += 2;
  }

  if (flags & (1 << 2)) {
    if (value.byteLength >= offset + 3) {
      partial.ftmsTotalDistanceMeters = readUint24(value, offset);
      partial.totalDistanceMeters = partial.ftmsTotalDistanceMeters;
      partial.totalDistanceSource = "ftms";
      partial.totalDistanceUpdated = true;
    }
    offset += 3;
  }

  if (flags & (1 << 3)) {
    if (value.byteLength >= offset + 4) {
      partial.inclineGrade = value.getInt16(offset, true) * 0.1;
    }
    offset += 4;
  }

  if (flags & (1 << 4)) {
    offset += 4;
  }

  if (flags & (1 << 5)) {
    offset += 1;
  }

  if (flags & (1 << 6)) {
    offset += 1;
  }

  if (flags & (1 << 7)) {
    offset += 5;
  }

  if (flags & (1 << 8)) {
    offset += 1;
  }

  if (flags & (1 << 9)) {
    offset += 1;
  }

  if (flags & (1 << 10)) {
    offset += 2;
  }

  if (flags & (1 << 11)) {
    offset += 2;
  }

  if (flags & (1 << 12)) {
    offset += 4;
  }

  return partial;
}

function parseRscMeasurement(value: DataView): RunnPartialSample | null {
  if (value.byteLength < 4) {
    return null;
  }

  const flags = value.getUint8(0);
  let offset = 1;
  const speedMps = value.getUint16(offset, true) / 256;
  offset += 2;
  const cadence = value.getUint8(offset);
  offset += 1;
  const partial: RunnPartialSample = {
    ...applySpeedDeadband(speedMps * 3.6),
    cadence,
    speedUpdated: true,
  };

  if (flags & 0x1) {
    offset += 2;
  }

  if (flags & 0x2) {
    if (value.byteLength >= offset + 4) {
      partial.rscTotalDistanceMeters = value.getUint32(offset, true) * 0.1;
      partial.totalDistanceMeters = partial.rscTotalDistanceMeters;
      partial.totalDistanceSource = "rsc";
      partial.totalDistanceUpdated = true;
    }
  }

  return partial;
}

export function createCapacitorRunnSensorProvider(): RunnSensorProvider {
  let snapshot: RunnSensorSnapshot = {
    status: "idle",
    sample: null,
    discoveredDevices: [],
    connectedDevice: null,
    errorMessage: null,
  };
  let activeDeviceId: string | null = null;
  let scanRequestId = 0;
  let hasFtmsNotifications = false;
  let hasRscNotifications = false;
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

  async function prepareBluetooth() {
    await BleClient.initialize({ androidNeverForLocation: true });

    if (!(await BleClient.isEnabled())) {
      await BleClient.requestEnable();
    }
  }

  function rememberDevice(result: ScanResult) {
    const nextDevice = toRunnDevice(
      result.device,
      result.rssi ?? null,
      result.localName ?? null,
    );
    const devices = [
      nextDevice,
      ...snapshot.discoveredDevices.filter(
        (device) => device.deviceId !== nextDevice.deviceId,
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
    const speedUpdated = partial.speedUpdated === true;
    const totalDistanceUpdated = partial.totalDistanceUpdated === true;
    const speedKph = speedUpdated
      ? partial.speedKph
      : previous?.speedKph ?? 0;
    const speedMps = speedUpdated
      ? partial.speedMps
      : previous?.speedMps ?? 0;
    const totalDistanceSource = totalDistanceUpdated
      ? partial.totalDistanceSource ?? null
      : previous?.totalDistanceSource ?? null;
    const ftmsTotalDistanceMeters =
      partial.ftmsTotalDistanceMeters !== undefined
        ? partial.ftmsTotalDistanceMeters
        : previous?.ftmsTotalDistanceMeters ?? null;
    const rscTotalDistanceMeters =
      partial.rscTotalDistanceMeters !== undefined
        ? partial.rscTotalDistanceMeters
        : previous?.rscTotalDistanceMeters ?? null;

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
      totalDistanceMeters: totalDistanceUpdated
        ? partial.totalDistanceMeters ?? null
        : previous?.totalDistanceMeters ?? null,
      ftmsTotalDistanceMeters,
      rscTotalDistanceMeters,
      totalDistanceSource,
      speedUpdated,
      totalDistanceUpdated,
      timestamp: performance.now(),
      deviceId: connectedDevice.deviceId,
    };

    emit("receiving", sample, null, connectedDevice);
  }

  async function scanForRunnDevices(
    target: RunnSensorConnectOptions | undefined,
    stopOnTarget: boolean,
  ): Promise<ScanResultSummary> {
    const requestId = ++scanRequestId;

    return new Promise<ScanResultSummary>((resolve, reject) => {
      let timeoutId: number | null = null;
      let isSettled = false;
      let targetDevice: RunnSensorDevice | null = null;

      const finish = (error: Error | null = null) => {
        if (isSettled || requestId !== scanRequestId) {
          return;
        }

        isSettled = true;

        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
        }

        void BleClient.stopLEScan().catch(() => undefined);

        if (error) {
          reject(error);
          return;
        }

        resolve({
          devices: snapshot.discoveredDevices,
          targetDevice,
        });
      };

      timeoutId = window.setTimeout(() => {
        finish();
      }, RUNN_SCAN_TIMEOUT_MS);

      void BleClient.requestLEScan(
        {
          allowDuplicates: false,
          optionalServices: [FTMS_SERVICE, RSC_SERVICE],
          scanMode: ScanMode.SCAN_MODE_LOW_LATENCY,
        },
        (result) => {
          if (!isLikelyRunnDevice(result)) {
            return;
          }

          const device = rememberDevice(result);

          if (matchesTargetDevice(device, target)) {
            targetDevice = device;

            if (stopOnTarget) {
              finish();
            }
          }
        },
      ).catch((error) => {
        finish(error instanceof Error ? error : new Error(String(error)));
      });
    });
  }

  async function findRunnDevice(options?: RunnSensorConnectOptions) {
    const existingDevice = snapshot.discoveredDevices.find((device) =>
      matchesTargetDevice(device, options),
    );

    if (existingDevice && (options?.deviceId || options?.deviceName)) {
      return existingDevice;
    }

    const { targetDevice } = await scanForRunnDevices(options, true);

    if (targetDevice) {
      return targetDevice;
    }

    if (options?.deviceId || options?.deviceName) {
      throw new Error("Selected RUNN sensor was not found.");
    }

    throw new Error("RUNN sensor was not found.");
  }

  async function subscribeToMeasurements(device: RunnSensorDevice) {
    let notificationCount = 0;

    try {
      await BleClient.startNotifications(
        device.deviceId,
        FTMS_SERVICE,
        FTMS_TREADMILL_DATA,
        (value) => emitSample(parseFtmsTreadmillData(value), device),
      );
      hasFtmsNotifications = true;
      notificationCount += 1;
    } catch {
      hasFtmsNotifications = false;
    }

    try {
      await BleClient.startNotifications(
        device.deviceId,
        RSC_SERVICE,
        RSC_MEASUREMENT,
        (value) => emitSample(parseRscMeasurement(value), device),
      );
      hasRscNotifications = true;
      notificationCount += 1;
    } catch {
      hasRscNotifications = false;
    }

    if (notificationCount === 0) {
      throw new Error("RUNN measurement characteristics could not be subscribed.");
    }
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
        await prepareBluetooth();
        await scanForRunnDevices(undefined, false);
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
        emit("scanning", snapshot.sample, null, null, []);
        await prepareBluetooth();

        const device = await findRunnDevice(options);
        activeDeviceId = device.deviceId;
        emit("connecting", null, null, device);

        await BleClient.connect(
          device.deviceId,
          () => {
            activeDeviceId = null;
            hasFtmsNotifications = false;
            hasRscNotifications = false;
            emit("idle", null, "RUNN sensor was disconnected.", null);
          },
          { timeout: 12000 },
        );

        emit("connected", null, null, device);
        await subscribeToMeasurements(device);
      } catch (error) {
        activeDeviceId = null;
        hasFtmsNotifications = false;
        hasRscNotifications = false;
        emitError(error);
      }
    },

    disconnect() {
      scanRequestId += 1;
      void BleClient.stopLEScan().catch(() => undefined);

      if (!activeDeviceId) {
        emit("idle", null, null, null, snapshot.discoveredDevices);
        return;
      }

      const deviceId = activeDeviceId;
      activeDeviceId = null;

      if (hasFtmsNotifications) {
        void BleClient.stopNotifications(
          deviceId,
          FTMS_SERVICE,
          FTMS_TREADMILL_DATA,
        ).catch(() => undefined);
      }

      if (hasRscNotifications) {
        void BleClient.stopNotifications(
          deviceId,
          RSC_SERVICE,
          RSC_MEASUREMENT,
        ).catch(() => undefined);
      }

      hasFtmsNotifications = false;
      hasRscNotifications = false;
      void BleClient.disconnect(deviceId).catch(() => undefined);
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
