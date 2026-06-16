import type { RunnSensorSample } from "./types";

const STOP_SPEED_THRESHOLD_KPH = 0.2;
const MAX_INTEGRATION_GAP_MS = 500;
const SENSOR_STALE_TIMEOUT_MS = 1500;
const MAX_PLAUSIBLE_SPEED_MPS = 12;

function readUsableSpeedMps(sample: RunnSensorSample, now: number) {
  if (
    sample.speedTimestamp === null ||
    now - sample.speedTimestamp > SENSOR_STALE_TIMEOUT_MS
  ) {
    return 0;
  }

  const speedKph = Math.max(0, sample.speedKph);

  if (speedKph < STOP_SPEED_THRESHOLD_KPH) {
    return 0;
  }

  return Math.min(Math.max(0, sample.speedMps), MAX_PLAUSIBLE_SPEED_MPS);
}

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastIntegratedTimestamp = initialTimestamp;

  return {
    getDistance() {
      return distance;
    },

    reset(nextDistance = 0, nextTimestamp: number | null = null) {
      distance = Math.max(0, nextDistance);
      lastIntegratedTimestamp = nextTimestamp;
    },

    update(sample: RunnSensorSample, now = performance.now()) {
      if (lastIntegratedTimestamp === null) {
        lastIntegratedTimestamp = now;
        return distance;
      }

      const deltaMs = now - lastIntegratedTimestamp;
      lastIntegratedTimestamp = now;

      if (deltaMs <= 0) {
        return distance;
      }

      const speedMps = readUsableSpeedMps(sample, now);
      const integrationMs = Math.min(deltaMs, MAX_INTEGRATION_GAP_MS);

      distance += speedMps * (integrationMs / 1000);

      return distance;
    },
  };
}
