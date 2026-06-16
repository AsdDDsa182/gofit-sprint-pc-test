import { BleClient, ScanMode } from "@capacitor-community/bluetooth-le";
import type { BleDevice, ScanResult } from "@capacitor-community/bluetooth-le";
import type {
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

type RunnPartialSample = {
  speedKph?: number;
  speedMps?: number;
  inclineGrade?: number | null;
  cadence?: number | null;
};

function toRunnDevice(device: BleDevice, rssi: number | null = null): RunnSensorDevice {
  return {
    deviceId: device.deviceId,
    name: device.name ?? null,
    rssi,
  };
}

function isLikelyRunnDevice(result: ScanResult) {
  const name = result.device.name ?? result.localName ?? "";
  const advertisedServices = result.uuids ?? result.device.uuids ?? [];

  return (
    name.toLowerCase().includes("runn") ||
    advertisedServices.some((uuid) =>
      [FTMS_SERVICE, RSC_SERVICE].includes(uuid.toLowerCase()),
    )
  );
}

function readUint24(view: DataView, offset: number) {
  return (
    view.getUint8(offset) |
    (view.getUint8(offset + 1) << 8) |
    (view.getUint8(offset + 2) << 16)
  );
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

    const speedKph = value.getUint16(offset, true) * 0.01;
    partial.speedKph = speedKph;
    partial.speedMps = speedKph / 3.6;
    offset += 2;
  }

  if (flags & (1 << 1)) {
    offset += 2;
  }

  if (flags & (1 << 2)) {
    offset += 3;
  }

  if (flags & (1 << 3)) {
    if (value.byteLength < offset + 4) {
      return partial;
    }

    partial.inclineGrade = value.getInt16(offset, true) * 0.1;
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

  if (flags & 0x1) {
    offset += 2;
  }

  if (flags & 0x2 && value.byteLength >= offset + 4) {
    readUint24(value, offset);
  }

  return {
    speedMps,
    speedKph: speedMps * 3.6,
    cadence,
  };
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

  function rememberDevice(result: ScanResult) {
    const nextDevice = toRunnDevice(result.device, result.rssi ?? null);
    const devices = [
      nextDevice,
      ...snapshot.discoveredDevices.filter(
        (device) => device.deviceId !== nextDevice.deviceId,
      ),
    ].slice(0, 8);

    emit(snapshot.status, snapshot.sample, null, snapshot.connectedDevice, devices);
  }

  function emitSample(
    partial: RunnPartialSample | null,
    connectedDevice: RunnSensorDevice,
  ) {
    if (!partial) {
      return;
    }

    const previous = snapshot.sample;
    const speedMps = partial.speedMps ?? previous?.speedMps;
    const speedKph = partial.speedKph ?? previous?.speedKph;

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
      inclineGrade:
        partial.inclineGrade !== undefined
          ? partial.inclineGrade
          : previous?.inclineGrade ?? null,
      cadence:
        partial.cadence !== undefined ? partial.cadence : previous?.cadence ?? null,
      timestamp: performance.now(),
      deviceId: connectedDevice.deviceId,
    };

    emit("receiving", sample, null, connectedDevice);
  }

  async function findRunnDevice() {
    const requestId = ++scanRequestId;

    return new Promise<RunnSensorDevice>((resolve, reject) => {
      let timeoutId: number | null = null;
      let isSettled = false;

      const finish = (device: RunnSensorDevice | null, error: Error | null) => {
        if (isSettled || requestId !== scanRequestId) {
          return;
        }

        isSettled = true;

        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
        }

        void BleClient.stopLEScan().catch(() => undefined);

        if (device) {
          resolve(device);
          return;
        }

        reject(error ?? new Error("RUNN 센서를 찾지 못했습니다."));
      };

      timeoutId = window.setTimeout(() => {
        finish(null, new Error("RUNN 센서 스캔 시간이 초과되었습니다."));
      }, RUNN_SCAN_TIMEOUT_MS);

      void BleClient.requestLEScan(
        {
          allowDuplicates: false,
          optionalServices: [FTMS_SERVICE, RSC_SERVICE],
          scanMode: ScanMode.SCAN_MODE_LOW_LATENCY,
        },
        (result) => {
          rememberDevice(result);

          if (isLikelyRunnDevice(result)) {
            finish(toRunnDevice(result.device, result.rssi ?? null), null);
          }
        },
      ).catch((error) => {
        finish(null, error instanceof Error ? error : new Error(String(error)));
      });
    });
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
      throw new Error("RUNN 측정 특성을 구독하지 못했습니다.");
    }
  }

  return {
    async connect() {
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
        emit("scanning", null);
        await BleClient.initialize({ androidNeverForLocation: true });

        if (!(await BleClient.isEnabled())) {
          await BleClient.requestEnable();
        }

        const device = await findRunnDevice();
        activeDeviceId = device.deviceId;
        emit("connecting", null, null, device);

        await BleClient.connect(
          device.deviceId,
          () => {
            activeDeviceId = null;
            hasFtmsNotifications = false;
            hasRscNotifications = false;
            emit("idle", null, "RUNN 센서 연결이 해제되었습니다.", null);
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
        emit("idle", null);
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
      emit("idle", null);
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
