import type { RunnPartialSample } from "./runn-ble-measurements";
import type { RunnSensorDevice, RunnSensorSample } from "./types";

const STOPPED_SPEED_KPH = 0.2;
const MOVEMENT_STALE_MS = 900;
const MAX_PLAUSIBLE_SPEED_MPS = 12;
const MAX_PLAUSIBLE_DISTANCE_DELTA_METERS = 20;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clampSpeedMps(speedMps: number) {
  return Math.min(Math.max(0, speedMps), MAX_PLAUSIBLE_SPEED_MPS);
}

export function createRunnSampleResolver() {
  let speedSequence = 0;
  let distanceSequence = 0;
  let lastTotalDistanceMeters: number | null = null;
  let lastTotalDistanceTimestamp: number | null = null;
  let lastMovementTimestamp: number | null = null;

  return {
    reset() {
      speedSequence = 0;
      distanceSequence = 0;
      lastTotalDistanceMeters = null;
      lastTotalDistanceTimestamp = null;
      lastMovementTimestamp = null;
    },

    resolve(
      partial: RunnPartialSample,
      previous: RunnSensorSample | null,
      connectedDevice: RunnSensorDevice,
      timestamp: number,
    ): RunnSensorSample | null {
      const partialTotalDistance = partial.totalDistanceMeters;
      const hasTotalDistance = isFiniteNumber(partialTotalDistance);
      const nextTotalDistanceMeters = hasTotalDistance
        ? Math.max(0, partialTotalDistance)
        : null;
      const totalDistanceMeters =
        nextTotalDistanceMeters ?? previous?.totalDistanceMeters ?? null;
      const cadence =
        partial.cadence !== undefined ? partial.cadence : previous?.cadence ?? null;
      const inclineGrade =
        partial.inclineGrade !== undefined
          ? partial.inclineGrade
          : previous?.inclineGrade ?? null;
      const rawSpeedKph = isFiniteNumber(partial.rawSpeedKph)
        ? partial.rawSpeedKph
        : isFiniteNumber(partial.speedKph)
          ? partial.speedKph
          : previous?.rawSpeedKph ?? null;
      const rawSpeedMps = isFiniteNumber(partial.rawSpeedMps)
        ? partial.rawSpeedMps
        : isFiniteNumber(partial.speedMps)
          ? partial.speedMps
          : previous?.rawSpeedMps ?? null;

      let speedMps = previous?.speedMps ?? 0;
      let speedTimestamp = previous?.speedTimestamp ?? null;
      let speedUpdated = false;
      let distanceTimestamp = previous?.distanceTimestamp ?? null;

      if (nextTotalDistanceMeters !== null) {
        distanceTimestamp = timestamp;

        if (
          lastTotalDistanceMeters === null ||
          lastTotalDistanceTimestamp === null
        ) {
          lastTotalDistanceMeters = nextTotalDistanceMeters;
          lastTotalDistanceTimestamp = timestamp;
          distanceSequence += 1;
          speedMps = 0;
          speedTimestamp = timestamp;
          speedUpdated = true;
        } else {
          const distanceDelta = nextTotalDistanceMeters - lastTotalDistanceMeters;
          const elapsedMs = timestamp - lastTotalDistanceTimestamp;

          lastTotalDistanceMeters = nextTotalDistanceMeters;
          lastTotalDistanceTimestamp = timestamp;

          if (
            distanceDelta > 0 &&
            elapsedMs > 0 &&
            distanceDelta <= MAX_PLAUSIBLE_DISTANCE_DELTA_METERS
          ) {
            speedMps = clampSpeedMps(distanceDelta / (elapsedMs / 1000));
            if (speedMps * 3.6 <= STOPPED_SPEED_KPH) {
              speedMps = 0;
            }
            speedTimestamp = timestamp;
            lastMovementTimestamp = timestamp;
            distanceSequence += 1;
            speedUpdated = true;
          } else if (
            distanceDelta < 0 ||
            distanceDelta > MAX_PLAUSIBLE_DISTANCE_DELTA_METERS
          ) {
            speedMps = 0;
            speedTimestamp = timestamp;
            lastMovementTimestamp = null;
            distanceSequence += 1;
            speedUpdated = true;
          } else if (
            lastMovementTimestamp === null ||
            timestamp - lastMovementTimestamp >= MOVEMENT_STALE_MS
          ) {
            speedMps = 0;
            speedTimestamp = timestamp;
            speedUpdated = previous?.speedMps !== 0;
          }
        }
      } else if (partial.speedUpdated === true) {
        const reportedSpeedMps = isFiniteNumber(partial.speedMps)
          ? partial.speedMps
          : 0;
        const reportedSpeedKph = isFiniteNumber(partial.speedKph)
          ? partial.speedKph
          : reportedSpeedMps * 3.6;
        const hasMovingCadence = cadence === null || cadence > 0;

        speedMps =
          partial.channel === "rsc" &&
          hasMovingCadence &&
          reportedSpeedKph > STOPPED_SPEED_KPH
            ? clampSpeedMps(reportedSpeedMps)
            : 0;
        speedTimestamp = timestamp;
        speedUpdated = true;
      }

      if (!isFiniteNumber(speedMps)) {
        return null;
      }

      if (speedUpdated) {
        speedSequence += 1;
      }

      return {
        speedKph: speedMps * 3.6,
        speedMps,
        rawSpeedKph: rawSpeedKph !== null ? Math.max(0, rawSpeedKph) : null,
        rawSpeedMps: rawSpeedMps !== null ? Math.max(0, rawSpeedMps) : null,
        speedSource: speedUpdated ? partial.channel : previous?.speedSource ?? null,
        totalDistanceMeters,
        distanceSequence,
        distanceTimestamp,
        inclineGrade,
        cadence,
        speedUpdated,
        speedSequence: speedUpdated
          ? speedSequence
          : previous?.speedSequence ?? speedSequence,
        speedTimestamp,
        timestamp,
        deviceId: connectedDevice.deviceId,
      };
    },
  };
}
