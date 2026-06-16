import type { RunnSensorSample } from "./types";

const STOPPED_SPEED_KPH = 0.2;
const MAX_SAMPLE_GAP_MS = 1000;
const MAX_PLAUSIBLE_SPEED_MPS = 12;
const STOP_CONFIRM_MS = 800;
const MAX_DISTANCE_CHUNK_METERS = 8;

function clampSpeedMps(speedMps: number) {
  return Math.min(Math.max(0, speedMps), MAX_PLAUSIBLE_SPEED_MPS);
}

function getEffectiveSpeedMps(sample: RunnSensorSample) {
  const speedKph = Math.max(0, sample.speedKph);

  if (speedKph <= STOPPED_SPEED_KPH) {
    return 0;
  }

  return clampSpeedMps(sample.speedMps);
}

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSpeedSequence: number | null = null;
  let lastSpeedTimestamp = initialTimestamp;
  let lastDistanceSequence: number | null = null;
  let lastSensorDistanceMeters: number | null = null;
  let lastMotionTimestamp: number | null = null;
  let needsMovementBaseline = false;

  return {
    getDistance() {
      return distance;
    },

    reset(nextDistance = 0, nextTimestamp: number | null = null) {
      distance = Math.max(0, nextDistance);
      lastSpeedSequence = null;
      lastSpeedTimestamp = nextTimestamp;
      lastDistanceSequence = null;
      lastSensorDistanceMeters = null;
      lastMotionTimestamp = null;
      needsMovementBaseline = false;
    },

    update(sample: RunnSensorSample) {
      if (
        sample.distanceSource === "rsc" &&
        sample.totalDistanceMeters !== null &&
        Number.isFinite(sample.totalDistanceMeters)
      ) {
        const currentSensorDistance = Math.max(0, sample.totalDistanceMeters);
        const currentTimestamp = sample.distanceTimestamp ?? sample.timestamp;
        const currentSpeedMps = getEffectiveSpeedMps(sample);
        const hasMotionSignal =
          currentSpeedMps > 0 || (sample.cadence !== null && sample.cadence > 0);

        if (lastSensorDistanceMeters === null) {
          lastSensorDistanceMeters = currentSensorDistance;
          if (hasMotionSignal) {
            lastMotionTimestamp = currentTimestamp;
          }
          return distance;
        }

        const distanceDelta = currentSensorDistance - lastSensorDistanceMeters;
        const hasDistanceIncrease = distanceDelta > 0;
        const isConfirmedStop =
          !hasMotionSignal &&
          !hasDistanceIncrease &&
          lastMotionTimestamp !== null &&
          currentTimestamp - lastMotionTimestamp >= STOP_CONFIRM_MS;

        if (hasMotionSignal || hasDistanceIncrease) {
          lastMotionTimestamp = currentTimestamp;
        }

        if (isConfirmedStop) {
          lastDistanceSequence = sample.distanceSequence;
          lastSensorDistanceMeters = currentSensorDistance;
          needsMovementBaseline = true;
          return distance;
        }

        if (lastDistanceSequence === sample.distanceSequence) {
          return distance;
        }

        lastDistanceSequence = sample.distanceSequence;

        lastSensorDistanceMeters = currentSensorDistance;

        if (distanceDelta <= 0) {
          return distance;
        }

        if (needsMovementBaseline) {
          needsMovementBaseline = false;
          return distance;
        }

        if (distanceDelta > MAX_DISTANCE_CHUNK_METERS) {
          return distance;
        }

        distance += distanceDelta;
        return distance;
      }

      if (
        sample.speedTimestamp === null ||
        lastSpeedSequence === sample.speedSequence ||
        sample.speedSource !== "rsc" ||
        (sample.cadence !== null && sample.cadence <= 0)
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
