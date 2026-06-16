import type { RunnSensorSample } from "./types";

const STOPPED_SPEED_KPH = 0.2;
const MAX_SAMPLE_GAP_MS = 1000;
const MAX_PLAUSIBLE_SPEED_MPS = 12;

function clampSpeedMps(speedMps: number) {
  return Math.min(Math.max(0, speedMps), MAX_PLAUSIBLE_SPEED_MPS);
}

function getEffectiveSpeedMps(sample: RunnSensorSample) {
  const speedKph = Math.max(0, sample.rawSpeedKph ?? sample.speedKph);

  if (speedKph <= STOPPED_SPEED_KPH) {
    return 0;
  }

  return clampSpeedMps(sample.rawSpeedMps ?? sample.speedMps);
}

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSpeedSequence: number | null = null;
  let lastSpeedTimestamp = initialTimestamp;

  return {
    getDistance() {
      return distance;
    },

    reset(nextDistance = 0, nextTimestamp: number | null = null) {
      distance = Math.max(0, nextDistance);
      lastSpeedSequence = null;
      lastSpeedTimestamp = nextTimestamp;
    },

    update(sample: RunnSensorSample) {
      if (
        sample.speedTimestamp === null ||
        lastSpeedSequence === sample.speedSequence
      ) {
        return distance;
      }

      const currentSpeedMps = getEffectiveSpeedMps(sample);
      const currentTimestamp = sample.speedTimestamp;

      if (lastSpeedTimestamp === null) {
        lastSpeedSequence = sample.speedSequence;
        lastSpeedTimestamp = currentTimestamp;
        return distance;
      }

      lastSpeedSequence = sample.speedSequence;

      const deltaMs = currentTimestamp - lastSpeedTimestamp;

      if (deltaMs <= 0) {
        return distance;
      }

      lastSpeedTimestamp = currentTimestamp;

      if (deltaMs > MAX_SAMPLE_GAP_MS) {
        return distance;
      }

      distance += currentSpeedMps * (deltaMs / 1000);

      return distance;
    },
  };
}
