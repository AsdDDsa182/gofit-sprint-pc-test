import type { RunnPartialSample } from "./runn-ble-measurements";
import type { RunnSensorDevice, RunnSensorSample } from "./types";

const STOPPED_SPEED_KPH = 0.2;
const MAX_PLAUSIBLE_DISTANCE_DELTA_METERS = 20;
const SENSOR_MARKER_SPACING_METERS = 0.5;
const STOP_MARKER_GRACE_MULTIPLIER = 1.5;
const MIN_STOP_CONFIRM_MS = 350;
const MAX_STOP_CONFIRM_MS = 1800;
const STOP_EVIDENCE_CONFIRM_MS = 300;
const STOP_EVIDENCE_CONFIRM_SAMPLES = 2;
const STOP_EVIDENCE_RESET_GAP_MS = 1200;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getAdaptiveStopConfirmMs(speedMps: number) {
  if (!isFiniteNumber(speedMps) || speedMps <= 0) {
    return MIN_STOP_CONFIRM_MS;
  }

  return clamp(
    (SENSOR_MARKER_SPACING_METERS / speedMps) *
      1000 *
      STOP_MARKER_GRACE_MULTIPLIER,
    MIN_STOP_CONFIRM_MS,
    MAX_STOP_CONFIRM_MS,
  );
}

export function createRunnSampleResolver() {
  let speedSequence = 0;
  let distanceSequence = 0;
  let lastRscTotalDistanceMeters: number | null = null;
  let lastRscTotalDistanceTimestamp: number | null = null;
  let lastRscMovementTimestamp: number | null = null;
  let lastAcceptedSpeedMps = 0;
  let stopEvidenceTimestamp: number | null = null;
  let stopEvidenceSamples = 0;

  function clearStopEvidence() {
    stopEvidenceTimestamp = null;
    stopEvidenceSamples = 0;
  }

  function addStopEvidence(timestamp: number) {
    if (
      stopEvidenceTimestamp === null ||
      timestamp - stopEvidenceTimestamp > STOP_EVIDENCE_RESET_GAP_MS
    ) {
      stopEvidenceTimestamp = timestamp;
      stopEvidenceSamples = 1;
      return false;
    }

    stopEvidenceSamples += 1;

    return (
      stopEvidenceSamples >= STOP_EVIDENCE_CONFIRM_SAMPLES &&
      timestamp - stopEvidenceTimestamp >= STOP_EVIDENCE_CONFIRM_MS
    );
  }

  return {
    reset() {
      speedSequence = 0;
      distanceSequence = 0;
      lastRscTotalDistanceMeters = null;
      lastRscTotalDistanceTimestamp = null;
      lastRscMovementTimestamp = null;
      lastAcceptedSpeedMps = 0;
      clearStopEvidence();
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
            clearStopEvidence();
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

      const stopReferenceSpeedMps = Math.max(
        reportedSpeedMps,
        previous?.speedMps ?? 0,
        lastAcceptedSpeedMps,
      );
      const stopConfirmMs = getAdaptiveStopConfirmMs(stopReferenceSpeedMps);
      const hasFreshRscDistance =
        lastRscMovementTimestamp !== null &&
        timestamp - lastRscMovementTimestamp < stopConfirmMs;
      const hasRscDistance = lastRscTotalDistanceMeters !== null;
      const hasMissingExpectedDistance =
        hasRscDistance &&
        lastRscMovementTimestamp !== null &&
        !hasFreshRscDistance;
      const hasStoppedReport =
        reportedSpeedKph <= STOPPED_SPEED_KPH &&
        cadence !== null &&
        cadence <= 0;

      if (
        partial.channel === "rsc" &&
        partial.speedUpdated === true &&
        reportedSpeedKph > STOPPED_SPEED_KPH
      ) {
        if (hasMissingExpectedDistance) {
          const isConfirmedStop = addStopEvidence(timestamp);

          if (isConfirmedStop) {
            speedMps = 0;
            speedUpdated = previous?.speedMps !== 0;
            lastAcceptedSpeedMps = 0;
          }
        } else {
          clearStopEvidence();
          speedMps = reportedSpeedMps;
          speedUpdated = true;
          lastAcceptedSpeedMps = reportedSpeedMps;
        }
        speedTimestamp = timestamp;
        speedSource = "rsc";
      } else if (
        partial.channel === "rsc" &&
        partial.speedUpdated === true &&
        hasStoppedReport
      ) {
        const isConfirmedStop = addStopEvidence(timestamp);

        if (isConfirmedStop) {
          const wasMoving = speedMps !== 0;

          speedMps = 0;
          speedTimestamp = timestamp;
          speedSource = "rsc";
          speedUpdated = wasMoving;
          lastAcceptedSpeedMps = 0;
        }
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
