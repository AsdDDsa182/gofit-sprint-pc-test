import type { RunnSensorSample } from "./types";

const STOP_SPEED_THRESHOLD_KPH = 0.2;
const MAX_SPEED_SAMPLE_GAP_MS = 1500;

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
  initialSample: RunnSensorSample | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSpeedSampleTimestamp = initialTimestamp;
  let totalDistanceBaseline =
    typeof initialSample?.totalDistanceMeters === "number" &&
    Number.isFinite(initialSample.totalDistanceMeters)
      ? initialSample.totalDistanceMeters - distance
      : null;

  return {
    getDistance() {
      return distance;
    },

    reset(
      nextDistance = 0,
      nextTimestamp: number | null = null,
      nextSample: RunnSensorSample | null = null,
    ) {
      distance = Math.max(0, nextDistance);
      lastSpeedSampleTimestamp = nextTimestamp;
      totalDistanceBaseline =
        typeof nextSample?.totalDistanceMeters === "number" &&
        Number.isFinite(nextSample.totalDistanceMeters)
          ? nextSample.totalDistanceMeters - distance
          : null;
    },

    update(sample: RunnSensorSample) {
      if (
        sample.totalDistanceUpdated &&
        typeof sample.totalDistanceMeters === "number" &&
        Number.isFinite(sample.totalDistanceMeters)
      ) {
        if (totalDistanceBaseline === null) {
          totalDistanceBaseline = sample.totalDistanceMeters - distance;
        }

        distance = Math.max(0, sample.totalDistanceMeters - totalDistanceBaseline);
        lastSpeedSampleTimestamp = sample.timestamp;
        return distance;
      }

      if (!sample.speedUpdated) {
        return distance;
      }

      if (lastSpeedSampleTimestamp === null) {
        lastSpeedSampleTimestamp = sample.timestamp;
        return distance;
      }

      const deltaMs = sample.timestamp - lastSpeedSampleTimestamp;
      lastSpeedSampleTimestamp = sample.timestamp;

      if (deltaMs <= 0 || deltaMs > MAX_SPEED_SAMPLE_GAP_MS) {
        return distance;
      }

      const speedKph = Math.max(0, sample.speedKph);

      if (speedKph < STOP_SPEED_THRESHOLD_KPH) {
        return distance;
      }

      distance += Math.max(0, sample.speedMps) * (deltaMs / 1000);

      return distance;
    },
  };
}
