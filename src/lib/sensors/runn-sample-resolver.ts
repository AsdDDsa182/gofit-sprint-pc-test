import type { RunnPartialSample } from "./runn-ble-measurements";
import type { RunnSensorDevice, RunnSensorSample } from "./types";

const STOPPED_SPEED_KPH = 0.2;
const STOP_CONFIRM_MS = 1500;
const MAX_PLAUSIBLE_DISTANCE_DELTA_METERS = 20;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function createRunnSampleResolver() {
  let speedSequence = 0;
  let distanceSequence = 0;
  let lastRscTotalDistanceMeters: number | null = null;
  let lastRscTotalDistanceTimestamp: number | null = null;
  let lastRscMovementTimestamp: number | null = null;

  return {
    reset() {
      speedSequence = 0;
      distanceSequence = 0;
      lastRscTotalDistanceMeters = null;
      lastRscTotalDistanceTimestamp = null;
      lastRscMovementTimestamp = null;
    },

    resolve(
      partial: RunnPartialSample,
      previous: RunnSensorSample | null,
      connectedDevice: RunnSensorDevice,
      timestamp: number,
    ): RunnSensorSample | null {
      const reportedSpeedMps = isFiniteNumber(partial.speedMps)
        ? Math.max(0, partial.speedMps)
        : 0;
      const reportedSpeedKph = isFiniteNumber(partial.speedKph)
        ? Math.max(0, partial.speedKph)
        : reportedSpeedMps * 3.6;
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
      let speedSource = previous?.speedSource ?? null;
      let totalDistanceMeters = previous?.totalDistanceMeters ?? null;
      let distanceSource = previous?.distanceSource ?? null;
      let distanceTimestamp = previous?.distanceTimestamp ?? null;

      const rscTotalDistance =
        partial.channel === "rsc" && isFiniteNumber(partial.totalDistanceMeters)
          ? partial.totalDistanceMeters
          : null;

      if (rscTotalDistance !== null) {
        const nextTotalDistanceMeters = Math.max(0, rscTotalDistance);
        distanceTimestamp = timestamp;
        totalDistanceMeters = nextTotalDistanceMeters;
        distanceSource = "rsc";

        if (
          lastRscTotalDistanceMeters === null ||
          lastRscTotalDistanceTimestamp === null
        ) {
          lastRscTotalDistanceMeters = nextTotalDistanceMeters;
          lastRscTotalDistanceTimestamp = timestamp;
          distanceSequence += 1;
        } else {
          const distanceDelta =
            nextTotalDistanceMeters - lastRscTotalDistanceMeters;

          lastRscTotalDistanceMeters = nextTotalDistanceMeters;
          lastRscTotalDistanceTimestamp = timestamp;

          if (
            distanceDelta > 0 &&
            distanceDelta <= MAX_PLAUSIBLE_DISTANCE_DELTA_METERS
          ) {
            lastRscMovementTimestamp = timestamp;
            distanceSequence += 1;
          } else if (
            distanceDelta < 0 ||
            distanceDelta > MAX_PLAUSIBLE_DISTANCE_DELTA_METERS
          ) {
            lastRscMovementTimestamp = null;
            distanceSequence += 1;
          }
        }
      }

      const hasFreshRscDistance =
        lastRscMovementTimestamp !== null &&
        timestamp - lastRscMovementTimestamp < STOP_CONFIRM_MS;
      const hasRscDistance = lastRscTotalDistanceMeters !== null;
      const hasStoppedReport =
        reportedSpeedKph <= STOPPED_SPEED_KPH &&
        cadence !== null &&
        cadence <= 0;

      if (
        partial.channel === "rsc" &&
        partial.speedUpdated === true &&
        reportedSpeedKph > STOPPED_SPEED_KPH
      ) {
        speedMps = reportedSpeedMps;
        speedTimestamp = timestamp;
        speedSource = "rsc";
        speedUpdated = true;
      } else if (
        partial.channel === "rsc" &&
        partial.speedUpdated === true &&
        hasStoppedReport &&
        (!hasRscDistance || !hasFreshRscDistance)
      ) {
        const wasMoving = speedMps !== 0;

        speedMps = 0;
        speedTimestamp = timestamp;
        speedSource = "rsc";
        speedUpdated = wasMoving;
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
        speedSource,
        distanceSource,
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
