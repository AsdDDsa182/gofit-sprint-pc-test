export const FTMS_SERVICE = "00001826-0000-1000-8000-00805f9b34fb";
export const FTMS_TREADMILL_DATA = "00002acd-0000-1000-8000-00805f9b34fb";
export const RSC_SERVICE = "00001814-0000-1000-8000-00805f9b34fb";
export const RSC_MEASUREMENT = "00002a53-0000-1000-8000-00805f9b34fb";
export const RUNN_SCAN_TIMEOUT_MS = 10000;

const SPEED_DEADBAND_KPH = 0.2;

export type RunnMeasurementChannel = "ftms" | "rsc";

export type RunnPartialSample = {
  channel: RunnMeasurementChannel;
  speedKph?: number;
  speedMps?: number;
  rawSpeedKph?: number;
  rawSpeedMps?: number;
  totalDistanceMeters?: number | null;
  inclineGrade?: number | null;
  cadence?: number | null;
  speedUpdated?: boolean;
};

function applySpeedDeadband(speedKph: number) {
  const rawSpeedKph = Math.max(0, speedKph);
  const speedKphForDistance =
    rawSpeedKph <= SPEED_DEADBAND_KPH ? 0 : rawSpeedKph;

  return {
    speedKph: speedKphForDistance,
    speedMps: speedKphForDistance / 3.6,
    rawSpeedKph,
    rawSpeedMps: rawSpeedKph / 3.6,
  };
}

export function normalizeUuid(uuid: string) {
  return uuid.toLowerCase();
}

function getUint24(value: DataView, byteOffset: number) {
  return (
    value.getUint8(byteOffset) |
    (value.getUint8(byteOffset + 1) << 8) |
    (value.getUint8(byteOffset + 2) << 16)
  );
}

export function parseFtmsTreadmillData(value: DataView): RunnPartialSample | null {
  if (value.byteLength < 2) {
    return null;
  }

  const flags = value.getUint16(0, true);
  let offset = 2;
  const partial: RunnPartialSample = { channel: "ftms" };

  if ((flags & 0x1) === 0) {
    if (value.byteLength < offset + 2) {
      return null;
    }

    Object.assign(
      partial,
      applySpeedDeadband(value.getUint16(offset, true) * 0.01),
    );
    partial.speedUpdated = true;
    offset += 2;
  }

  if (flags & (1 << 1)) {
    offset += 2;
  }

  if (flags & (1 << 2)) {
    if (value.byteLength >= offset + 3) {
      partial.totalDistanceMeters = getUint24(value, offset);
    }
    offset += 3;
  }

  if (flags & (1 << 3)) {
    if (value.byteLength >= offset + 4) {
      partial.inclineGrade = value.getInt16(offset, true) * 0.1;
    }
    offset += 4;
  }

  if (flags & (1 << 4)) {
    offset += 4;
  }

  if (flags & (1 << 5)) {
    offset += 1;
  }

  if (flags & (1 << 6)) {
    offset += 1;
  }

  if (flags & (1 << 7)) {
    offset += 5;
  }

  if (flags & (1 << 8)) {
    offset += 1;
  }

  if (flags & (1 << 9)) {
    offset += 1;
  }

  if (flags & (1 << 10)) {
    offset += 2;
  }

  if (flags & (1 << 11)) {
    offset += 2;
  }

  if (flags & (1 << 12)) {
    offset += 4;
  }

  return partial;
}

export function parseRscMeasurement(value: DataView): RunnPartialSample | null {
  if (value.byteLength < 4) {
    return null;
  }

  const flags = value.getUint8(0);
  let offset = 1;
  const speedMps = value.getUint16(offset, true) / 256;
  offset += 2;
  const cadence = value.getUint8(offset);
  offset += 1;
  const partial: RunnPartialSample = {
    channel: "rsc",
    ...applySpeedDeadband(speedMps * 3.6),
    cadence,
    speedUpdated: true,
  };

  if (flags & 0x1) {
    offset += 2;
  }

  if (flags & 0x2) {
    if (value.byteLength >= offset + 4) {
      partial.totalDistanceMeters = value.getUint32(offset, true) / 10;
    }
    offset += 4;
  }

  return partial;
}
