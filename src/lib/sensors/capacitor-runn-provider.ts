import { BleClient, ScanMode } from "@capacitor-community/bluetooth-le";
import type { BleDevice, ScanResult } from "@capacitor-community/bluetooth-le";
import type {
  RunnSensorConnectOptions,
  RunnSensorDevice,
  RunnSensorListener,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
  RunnSensorStatus,
} from "./types";
import {
  FTMS_SERVICE,
  FTMS_TREADMILL_DATA,
  RSC_MEASUREMENT,
  RSC_SERVICE,
  RUNN_SCAN_TIMEOUT_MS,
  normalizeUuid,
  parseFtmsTreadmillData,
  parseRscMeasurement,
} from "./runn-ble-measurements";
import type { RunnPartialSample } from "./runn-ble-measurements";

const RSC_SPEED_PRIORITY_WINDOW_MS = 2500;

type ScanResultSummary = {
  devices: RunnSensorDevice[];
  targetDevice: RunnSensorDevice | null;
  cancelled: boolean;
};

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
  let cancelActiveScan: (() => void) | null = null;
  let hasFtmsNotifications = false;
  let hasRscNotifications = false;
  let lastRscSpeedTimestamp: number | null = null;
  let speedSequence = 0;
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

  async function scanForRunnDevices(
    target: RunnSensorConnectOptions | undefined,
    stopOnTarget: boolean,
  ): Promise<ScanResultSummary> {
    const requestId = ++scanRequestId;

    return new Promise<ScanResultSummary>((resolve, reject) => {
      let timeoutId: number | null = null;
      let isSettled = false;
      let targetDevice: RunnSensorDevice | null = null;

      const finish = (error: Error | null = null, cancelled = false) => {
        if (isSettled || requestId !== scanRequestId) {
          return;
        }

        isSettled = true;
        cancelActiveScan = null;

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
          cancelled,
        });
      };

      cancelActiveScan = () => finish(null, true);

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
      throw new Error("선택한 러닝 센서를 찾을 수 없습니다.");
    }

    throw new Error("러닝 센서를 찾을 수 없습니다.");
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
      throw new Error("러닝 센서 측정값을 구독할 수 없습니다.");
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
        const scanResult = await scanForRunnDevices(undefined, false);

        if (!scanResult.cancelled) {
          emit("idle", snapshot.sample, null, null, snapshot.discoveredDevices);
        }
      } catch (error) {
        emitError(error);
      }
    },

    async connect(options) {
      if (snapshot.status === "scanning") {
        cancelActiveScan?.();
      } else if (
        snapshot.status === "connecting" ||
        snapshot.status === "connected" ||
        snapshot.status === "receiving" ||
        snapshot.status === "ready"
      ) {
        return;
      }

      try {
        emit("connecting", snapshot.sample, null, null, snapshot.discoveredDevices);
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
            lastRscSpeedTimestamp = null;
            emit("idle", null, "러닝 센서 연결이 해제되었습니다.", null);
          },
          { timeout: 12000 },
        );

        emit("connected", null, null, device);
        await subscribeToMeasurements(device);
      } catch (error) {
        activeDeviceId = null;
        hasFtmsNotifications = false;
        hasRscNotifications = false;
        lastRscSpeedTimestamp = null;
        emitError(error);
      }
    },

    disconnect() {
      cancelActiveScan?.();

      if (!activeDeviceId) {
        emit("idle", null, null, null, snapshot.discoveredDevices);
        return;
      }

      const deviceId = activeDeviceId;
      activeDeviceId = null;
      lastRscSpeedTimestamp = null;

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
