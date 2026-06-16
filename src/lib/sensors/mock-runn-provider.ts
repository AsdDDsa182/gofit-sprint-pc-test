import type {
  RunnSensorDevice,
  RunnSensorListener,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
  RunnSensorStatus,
} from "./types";

const MOCK_RUNN_DEVICE_ID = "MOCK-RUNN";
const MOCK_RUNN_DEVICE: RunnSensorDevice = {
  deviceId: MOCK_RUNN_DEVICE_ID,
  name: "MOCK RUNN",
  rssi: -57,
};
const MOCK_CONNECT_DELAY_MS = 450;
const MOCK_SCAN_DELAY_MS = 500;
const MOCK_FIRST_SAMPLE_DELAY_MS = 650;
const MOCK_SAMPLE_INTERVAL_MS = 100;

function toMetersPerSecond(speedKph: number) {
  return speedKph / 3.6;
}

function createMockSample(
  startedAt: number,
  machineId: number,
): RunnSensorSample {
  const timestamp = performance.now();
  const elapsedSeconds = Math.max(0, (timestamp - startedAt) / 1000);
  const baseSpeedKph = 26 + machineId * 0.8;
  const wave = Math.sin(elapsedSeconds * 1.8 + machineId) * 2.1;
  const surge = Math.cos(elapsedSeconds * 0.7) * 1.2;
  const speedKph = Math.max(5, baseSpeedKph + wave + surge);
  const speedMps = toMetersPerSecond(speedKph);
  const totalDistanceMeters =
    Math.floor((toMetersPerSecond(baseSpeedKph) * elapsedSeconds) / 0.48) *
    0.48;

  return {
    speedKph,
    speedMps,
    rawSpeedKph: speedKph,
    rawSpeedMps: speedMps,
    inclineGrade: -0.7,
    cadence: Math.round(158 + Math.sin(elapsedSeconds * 1.15) * 8),
    totalDistanceMeters,
    ftmsTotalDistanceMeters: totalDistanceMeters,
    rscTotalDistanceMeters: null,
    totalDistanceSource: "ftms",
    speedUpdated: true,
    totalDistanceUpdated: true,
    timestamp,
    deviceId: MOCK_RUNN_DEVICE_ID,
  };
}

export function createMockRunnSensorProvider(
  machineId = 1,
): RunnSensorProvider {
  let snapshot: RunnSensorSnapshot = {
    status: "idle",
    sample: null,
    discoveredDevices: [],
    connectedDevice: null,
    errorMessage: null,
  };
  let scanTimer: number | null = null;
  let connectTimer: number | null = null;
  let sampleTimer: number | null = null;
  let sampleInterval: number | null = null;
  const listeners = new Set<RunnSensorListener>();

  function emit(
    status: RunnSensorStatus,
    sample = snapshot.sample,
    errorMessage: string | null = null,
    discoveredDevices = snapshot.discoveredDevices,
  ) {
    const isConnected =
      status === "connected" || status === "receiving" || status === "ready";

    snapshot = {
      status,
      sample,
      discoveredDevices,
      connectedDevice: isConnected ? MOCK_RUNN_DEVICE : null,
      errorMessage,
    };

    listeners.forEach((listener) => listener(snapshot));
  }

  function clearTimers() {
    if (scanTimer !== null) {
      window.clearTimeout(scanTimer);
      scanTimer = null;
    }

    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
    }

    if (sampleTimer !== null) {
      window.clearTimeout(sampleTimer);
      sampleTimer = null;
    }

    if (sampleInterval !== null) {
      window.clearInterval(sampleInterval);
      sampleInterval = null;
    }
  }

  return {
    async scan() {
      if (snapshot.status === "scanning") {
        return;
      }

      clearTimers();
      emit("scanning", null, null, []);

      await new Promise<void>((resolve) => {
        scanTimer = window.setTimeout(() => {
          emit("idle", null, null, [MOCK_RUNN_DEVICE]);
          resolve();
        }, MOCK_SCAN_DELAY_MS);
      });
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

      if (
        options?.deviceId &&
        options.deviceId !== MOCK_RUNN_DEVICE_ID &&
        options.deviceName !== MOCK_RUNN_DEVICE.name
      ) {
        emit("error", null, "Selected RUNN sensor was not found.", [
          MOCK_RUNN_DEVICE,
        ]);
        return;
      }

      clearTimers();
      emit("scanning", null, null, [MOCK_RUNN_DEVICE]);

      connectTimer = window.setTimeout(() => {
        const startedAt = performance.now();

        emit("connected", null, null, [MOCK_RUNN_DEVICE]);

        sampleTimer = window.setTimeout(() => {
          const sample = createMockSample(startedAt, machineId);
          emit("receiving", sample, null, [MOCK_RUNN_DEVICE]);

          sampleInterval = window.setInterval(() => {
            emit("receiving", createMockSample(startedAt, machineId), null, [
              MOCK_RUNN_DEVICE,
            ]);
          }, MOCK_SAMPLE_INTERVAL_MS);
        }, MOCK_FIRST_SAMPLE_DELAY_MS);
      }, MOCK_CONNECT_DELAY_MS);
    },

    disconnect() {
      clearTimers();
      emit("idle", null, null, snapshot.discoveredDevices);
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
