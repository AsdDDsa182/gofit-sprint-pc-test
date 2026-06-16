import type { RunnSensorSample } from "./types";

const START_MOVING_SPEED_KPH = 1.2;
const STOP_MOVING_SPEED_KPH = 0.7;
const MAX_SAMPLE_GAP_MS = 1200;
const MAX_PLAUSIBLE_SPEED_MPS = 12;

function clampSpeedMps(speedMps: number) {
  return Math.min(Math.max(0, speedMps), MAX_PLAUSIBLE_SPEED_MPS);
}

function getEffectiveSpeedMps(sample: RunnSensorSample, wasMoving: boolean) {
  const speedKph = Math.max(0, sample.rawSpeedKph ?? sample.speedKph);

  if (speedKph >= START_MOVING_SPEED_KPH) {
    return {
      isMoving: true,
      speedMps: clampSpeedMps(sample.rawSpeedMps ?? sample.speedMps),
    };
  }

  if (speedKph <= STOP_MOVING_SPEED_KPH) {
    return {
      isMoving: false,
      speedMps: 0,
    };
  }

  return {
    isMoving: wasMoving,
    speedMps: wasMoving ? clampSpeedMps(sample.rawSpeedMps ?? sample.speedMps) : 0,
  };
}

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSpeedSequence: number | null = null;
  let lastSpeedTimestamp = initialTimestamp;
  let lastSpeedMps = 0;
  let isMoving = false;

  return {
    getDistance() {
      return distance;
    },

    reset(nextDistance = 0, nextTimestamp: number | null = null) {
      distance = Math.max(0, nextDistance);
      lastSpeedSequence = null;
      lastSpeedTimestamp = nextTimestamp;
      lastSpeedMps = 0;
      isMoving = false;
    },

    update(sample: RunnSensorSample) {
      if (
        sample.speedTimestamp === null ||
        lastSpeedSequence === sample.speedSequence
      ) {
        return distance;
      }

      const currentSpeed = getEffectiveSpeedMps(sample, isMoving);
      const currentTimestamp = sample.speedTimestamp;

      if (lastSpeedSequence === null || lastSpeedTimestamp === null) {
        lastSpeedSequence = sample.speedSequence;
        lastSpeedTimestamp = currentTimestamp;
        lastSpeedMps = currentSpeed.speedMps;
        isMoving = currentSpeed.isMoving;
        return distance;
      }

      const deltaMs = currentTimestamp - lastSpeedTimestamp;

      lastSpeedSequence = sample.speedSequence;
      lastSpeedTimestamp = currentTimestamp;
      isMoving = currentSpeed.isMoving;

      if (deltaMs <= 0 || deltaMs > MAX_SAMPLE_GAP_MS) {
        lastSpeedMps = currentSpeed.speedMps;
        return distance;
      }

      distance += ((lastSpeedMps + currentSpeed.speedMps) / 2) * (deltaMs / 1000);
      lastSpeedMps = currentSpeed.speedMps;

      return distance;
    },
  };
}
