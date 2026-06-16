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
const MOCK_FIRST_SAMPLE_DELAY_MS = 650;
const MOCK_SAMPLE_INTERVAL_MS = 100;

function toMetersPerSecond(speedKph: number) {
  return speedKph / 3.6;
}

function createMockSample(startedAt: number, machineId: number): RunnSensorSample {
  const timestamp = performance.now();
  const elapsedSeconds = Math.max(0, (timestamp - startedAt) / 1000);
  const baseSpeedKph = 26 + machineId * 0.8;
  const wave = Math.sin(elapsedSeconds * 1.8 + machineId) * 2.1;
  const surge = Math.cos(elapsedSeconds * 0.7) * 1.2;
  const speedKph = Math.max(5, baseSpeedKph + wave + surge);

  return {
    speedKph,
    speedMps: toMetersPerSecond(speedKph),
    inclineGrade: -0.7,
    cadence: Math.round(158 + Math.sin(elapsedSeconds * 1.15) * 8),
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
  let connectTimer: number | null = null;
  let sampleTimer: number | null = null;
  let sampleInterval: number | null = null;
  const listeners = new Set<RunnSensorListener>();

  function emit(
    status: RunnSensorStatus,
    sample = snapshot.sample,
    errorMessage: string | null = null,
  ) {
    const isConnected =
      status === "connected" || status === "receiving" || status === "ready";

    snapshot = {
      status,
      sample,
      discoveredDevices:
        status === "idle" ? [] : [MOCK_RUNN_DEVICE],
      connectedDevice: isConnected ? MOCK_RUNN_DEVICE : null,
      errorMessage,
    };

    listeners.forEach((listener) => listener(snapshot));
  }

  function clearTimers() {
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
    async connect() {
      if (
        snapshot.status === "connecting" ||
        snapshot.status === "connected" ||
        snapshot.status === "receiving" ||
        snapshot.status === "ready"
      ) {
        return;
      }

      clearTimers();
      emit("scanning", null);

      connectTimer = window.setTimeout(() => {
        const startedAt = performance.now();

        emit("connected", null);

        sampleTimer = window.setTimeout(() => {
          const sample = createMockSample(startedAt, machineId);
          emit("receiving", sample);

          sampleInterval = window.setInterval(() => {
            emit("receiving", createMockSample(startedAt, machineId));
          }, MOCK_SAMPLE_INTERVAL_MS);
        }, MOCK_FIRST_SAMPLE_DELAY_MS);
      }, MOCK_CONNECT_DELAY_MS);
    },

    disconnect() {
      clearTimers();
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
