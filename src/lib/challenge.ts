export type ChallengeType = "distance" | "time";

export type GameStage =
  | "setup"
  | "ready"
  | "countdown"
  | "go"
  | "running"
  | "finish"
  | "result";

export type SessionStatus = "ready" | "running" | "finished" | "abandoned";

export type MachineSession = {
  machineId: number;
  participant: string;
  challengeType: ChallengeType;
  targetTime: number | null;
  targetDistance: number | null;
  distance: number;
  elapsedTime: number;
  status: SessionStatus;
};

export type ChallengeRecord = {
  machineId: number;
  participant: string;
  distance: number;
  elapsedTime: number;
  challengeType: ChallengeType;
  targetTime: number | null;
  targetDistance: number | null;
  createdAt: string;
};

export type RankedChallengeRecord = ChallengeRecord & {
  rank: number;
};

export type ChallengeConfig =
  | {
      challengeType: "time";
      targetTime: number;
      targetDistance: null;
    }
  | {
      challengeType: "distance";
      targetTime: null;
      targetDistance: number;
    };

export const MACHINE_ID = 1;

export const TIME_OPTIONS = [10, 30, 42, 60] as const;
export const DISTANCE_OPTIONS = [100, 200, 300, 500, 1000] as const;

export function createInitialSession(
  participant: string,
  config: ChallengeConfig,
): MachineSession {
  return {
    machineId: MACHINE_ID,
    participant,
    challengeType: config.challengeType,
    targetTime: config.targetTime,
    targetDistance: config.targetDistance,
    distance: 0,
    elapsedTime: 0,
    status: "ready",
  };
}

export function createChallengeRecord(
  session: MachineSession,
  createdAt = new Date().toISOString(),
): ChallengeRecord {
  return {
    machineId: session.machineId,
    participant: session.participant,
    distance: session.distance,
    elapsedTime: session.elapsedTime,
    challengeType: session.challengeType,
    targetTime: session.targetTime,
    targetDistance: session.targetDistance,
    createdAt,
  };
}

export function createMockDistanceSource(seed = 1) {
  let distance = 0;

  return {
    read(deltaSeconds: number, elapsedSeconds: number) {
      const baseMetersPerSecond = 9 + seed;
      const wave = Math.sin(elapsedSeconds * 1.8 + seed) * 0.9;
      const surge = Math.cos(elapsedSeconds * 0.7) * 0.45;
      const metersPerSecond = Math.max(5, baseMetersPerSecond + wave + surge);

      distance += metersPerSecond * deltaSeconds;

      return distance;
    },
  };
}

export function formatMeters(value: number) {
  return `${Math.max(0, Math.floor(value))}m`;
}

export function formatSeconds(value: number, digits: 0 | 1 | 2 = 1) {
  return `${Math.max(0, value).toFixed(digits)}\ucd08`;
}

export function normalizeChallengeRecord(
  value: unknown,
): ChallengeRecord | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Partial<ChallengeRecord>;

  if (
    typeof record.machineId !== "number" ||
    typeof record.participant !== "string" ||
    typeof record.distance !== "number" ||
    typeof record.elapsedTime !== "number" ||
    typeof record.createdAt !== "string" ||
    (record.challengeType !== "time" && record.challengeType !== "distance")
  ) {
    return null;
  }

  return {
    machineId: record.machineId,
    participant: record.participant,
    distance: record.distance,
    elapsedTime: record.elapsedTime,
    challengeType: record.challengeType,
    targetTime:
      typeof record.targetTime === "number" ? record.targetTime : null,
    targetDistance:
      typeof record.targetDistance === "number" ? record.targetDistance : null,
    createdAt: record.createdAt,
  };
}

export function matchesChallengeRecord(
  record: ChallengeRecord,
  challenge: Pick<
    ChallengeRecord,
    "challengeType" | "targetTime" | "targetDistance"
  >,
) {
  return (
    record.challengeType === challenge.challengeType &&
    record.targetTime === challenge.targetTime &&
    record.targetDistance === challenge.targetDistance
  );
}

export function rankChallengeRecords(
  records: ChallengeRecord[],
  challenge: Pick<
    ChallengeRecord,
    "challengeType" | "targetTime" | "targetDistance"
  >,
): RankedChallengeRecord[] {
  return [...records]
    .filter((record) => matchesChallengeRecord(record, challenge))
    .sort((first, second) => {
      if (challenge.challengeType === "distance") {
        const elapsedTimeGap = first.elapsedTime - second.elapsedTime;

        if (elapsedTimeGap !== 0) {
          return elapsedTimeGap;
        }

        const distanceGap = second.distance - first.distance;

        if (distanceGap !== 0) {
          return distanceGap;
        }
      } else {
        const distanceGap = second.distance - first.distance;

        if (distanceGap !== 0) {
          return distanceGap;
        }

        const elapsedTimeGap = first.elapsedTime - second.elapsedTime;

        if (elapsedTimeGap !== 0) {
          return elapsedTimeGap;
        }
      }

      return Date.parse(first.createdAt) - Date.parse(second.createdAt);
    })
    .map((record, index) => ({
      ...record,
      rank: index + 1,
    }));
}
