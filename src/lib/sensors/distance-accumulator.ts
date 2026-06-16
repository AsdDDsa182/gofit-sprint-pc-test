import type { RunnSensorSample } from "./types";

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSampleTimestamp = initialTimestamp;

  return {
    getDistance() {
      return distance;
    },

    reset(nextDistance = 0, nextTimestamp: number | null = null) {
      distance = Math.max(0, nextDistance);
      lastSampleTimestamp = nextTimestamp;
    },

    update(sample: RunnSensorSample) {
      if (lastSampleTimestamp === null) {
        lastSampleTimestamp = sample.timestamp;
        return distance;
      }

      const deltaSeconds = Math.max(
        0,
        (sample.timestamp - lastSampleTimestamp) / 1000,
      );
      lastSampleTimestamp = sample.timestamp;
      distance += Math.max(0, sample.speedMps) * deltaSeconds;

      return distance;
    },
  };
}
