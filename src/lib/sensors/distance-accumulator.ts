import type { RunnDistanceSource, RunnSensorSample } from "./types";

const STOP_SPEED_THRESHOLD_KPH = 0.2;
const MAX_SPEED_SAMPLE_GAP_MS = 1500;
const TOTAL_DISTANCE_FALLBACK_DELAY_MS = 1200;
const STICKER_INTERVAL_METERS = 0.48;
const MIN_CONFIRMED_DISTANCE_DELTA_METERS = 0.08;
const MAX_CONFIRMED_DISTANCE_DELTA_METERS = STICKER_INTERVAL_METERS * 6;
const MAX_PLAUSIBLE_SPEED_MPS = 12;

type ConfirmedDistanceSource = Exclude<RunnDistanceSource, "speed">;

function isFiniteDistance(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function readConfirmedTotalDistance(
  sample: RunnSensorSample,
  source: ConfirmedDistanceSource,
) {
  return source === "ftms"
    ? sample.ftmsTotalDistanceMeters
    : sample.rscTotalDistanceMeters;
}

function chooseConfirmedDistanceSource(
  sample: RunnSensorSample | null,
): ConfirmedDistanceSource | null {
  if (!sample) {
    return null;
  }

  if (
    sample.totalDistanceSource &&
    isFiniteDistance(readConfirmedTotalDistance(sample, sample.totalDistanceSource))
  ) {
    return sample.totalDistanceSource;
  }

  if (isFiniteDistance(sample.ftmsTotalDistanceMeters)) {
    return "ftms";
  }

  if (isFiniteDistance(sample.rscTotalDistanceMeters)) {
    return "rsc";
  }

  return null;
}

export function createDistanceAccumulator(
  initialDistance = 0,
  initialTimestamp: number | null = null,
  initialSample: RunnSensorSample | null = null,
) {
  let distance = Math.max(0, initialDistance);
  let lastSpeedSampleTimestamp = initialTimestamp;
  let confirmedDistanceSource = chooseConfirmedDistanceSource(initialSample);
  const initialTotalDistance = confirmedDistanceSource
    ? readConfirmedTotalDistance(initialSample as RunnSensorSample, confirmedDistanceSource)
    : null;
  let totalDistanceBaseline = isFiniteDistance(initialTotalDistance)
    ? initialTotalDistance - distance
    : null;
  let lastTotalDistanceTimestamp =
    isFiniteDistance(initialTotalDistance) && initialSample
      ? initialSample.timestamp
      : null;

  function resetConfirmedDistanceSource(sample: RunnSensorSample | null) {
    confirmedDistanceSource = chooseConfirmedDistanceSource(sample);
    const rawTotal = confirmedDistanceSource && sample
      ? readConfirmedTotalDistance(sample, confirmedDistanceSource)
      : null;
    totalDistanceBaseline = isFiniteDistance(rawTotal) ? rawTotal - distance : null;
    lastTotalDistanceTimestamp =
      isFiniteDistance(rawTotal) && sample ? sample.timestamp : null;
  }

  function applyConfirmedTotalDistance(sample: RunnSensorSample) {
    const source =
      confirmedDistanceSource ?? chooseConfirmedDistanceSource(sample);

    if (!source) {
      return false;
    }

    const rawTotalDistance = readConfirmedTotalDistance(sample, source);

    if (!isFiniteDistance(rawTotalDistance)) {
      return false;
    }

    if (!confirmedDistanceSource) {
      confirmedDistanceSource = source;
    }

    if (totalDistanceBaseline === null) {
      totalDistanceBaseline = rawTotalDistance - distance;
      lastTotalDistanceTimestamp = sample.timestamp;
      lastSpeedSampleTimestamp = sample.timestamp;
      return true;
    }

    const candidateDistance = Math.max(0, rawTotalDistance - totalDistanceBaseline);
    const deltaDistance = candidateDistance - distance;
    const deltaMs =
      lastTotalDistanceTimestamp === null
        ? null
        : sample.timestamp - lastTotalDistanceTimestamp;

    lastTotalDistanceTimestamp = sample.timestamp;
    lastSpeedSampleTimestamp = sample.timestamp;

    if (deltaDistance <= 0 || deltaDistance < MIN_CONFIRMED_DISTANCE_DELTA_METERS) {
      return true;
    }

    const maxPlausibleDelta =
      deltaMs === null || deltaMs <= 0
        ? MAX_CONFIRMED_DISTANCE_DELTA_METERS
        : Math.max(
            MAX_CONFIRMED_DISTANCE_DELTA_METERS,
            (deltaMs / 1000) * MAX_PLAUSIBLE_SPEED_MPS + STICKER_INTERVAL_METERS,
          );

    if (deltaDistance > maxPlausibleDelta) {
      totalDistanceBaseline = rawTotalDistance - distance;
      return true;
    }

    distance += deltaDistance;
    return true;
  }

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
      resetConfirmedDistanceSource(nextSample);
    },

    update(sample: RunnSensorSample) {
      if (applyConfirmedTotalDistance(sample)) {
        return distance;
      }

      if (!sample.speedUpdated) {
        return distance;
      }

      if (
        lastTotalDistanceTimestamp !== null &&
        sample.timestamp - lastTotalDistanceTimestamp <= TOTAL_DISTANCE_FALLBACK_DELAY_MS
      ) {
        lastSpeedSampleTimestamp = sample.timestamp;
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

      const speedMps = Math.min(
        Math.max(0, sample.speedMps),
        MAX_PLAUSIBLE_SPEED_MPS,
      );
      distance += speedMps * (deltaMs / 1000);

      return distance;
    },
  };
}
