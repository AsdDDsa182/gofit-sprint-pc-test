import {
  ChallengeConfig,
  ChallengeRecord,
  ControlState,
  DisplayLayout,
  DisplayResolution,
  MachineState,
  RankedRecord,
  SensorSample,
} from "./types";

export const DEFAULT_CHALLENGE_CONFIG: ChallengeConfig = {
  challengeType: "time",
  targetTime: 42,
  targetDistance: 300,
};
export const DEFAULT_PARTICIPANT_ASSIGNMENT_MODE = "manual" as const;

export const DEFAULT_MACHINE_COUNT = 4;
export const MAX_MACHINE_COUNT = 40;
export const RANKING_LIMIT = 200;
export const DEFAULT_DISPLAY_RESOLUTION: DisplayResolution = {
  width: 1920,
  height: 1080,
  label: "1920 x 1080",
};
export const DISPLAY_RESOLUTION_PRESETS: DisplayResolution[] = [
  DEFAULT_DISPLAY_RESOLUTION,
  { width: 2560, height: 1440, label: "2560 x 1440" },
  { width: 3840, height: 2160, label: "3840 x 2160" },
  { width: 1280, height: 720, label: "1280 x 720" },
];
export const DISPLAY_LAYOUT_LIMITS = {
  machineSlotWidth: { min: 420, max: 2400 },
  rankingPanelWidth: { min: 420, max: 1800 },
} as const;

function clampDisplayLayoutValue(
  value: unknown,
  limits: { min: number; max: number },
  fallback: number,
) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(limits.min, Math.min(limits.max, Math.round(value)))
    : fallback;
}

export function getDefaultDisplayLayout(
  resolution: DisplayResolution = DEFAULT_DISPLAY_RESOLUTION,
): DisplayLayout {
  const height = normalizeDisplayResolution(resolution).height;

  return {
    machineSlotWidth: Math.max(
      DISPLAY_LAYOUT_LIMITS.machineSlotWidth.min,
      Math.round(height * 0.58),
    ),
    rankingPanelWidth: Math.max(
      DISPLAY_LAYOUT_LIMITS.rankingPanelWidth.min,
      Math.round(height * 0.34),
    ),
  };
}

export function normalizeDisplayLayout(
  layout?: Partial<DisplayLayout> | null,
  resolution: DisplayResolution = DEFAULT_DISPLAY_RESOLUTION,
): DisplayLayout {
  const fallback = getDefaultDisplayLayout(resolution);

  return {
    machineSlotWidth: clampDisplayLayoutValue(
      layout?.machineSlotWidth,
      DISPLAY_LAYOUT_LIMITS.machineSlotWidth,
      fallback.machineSlotWidth,
    ),
    rankingPanelWidth: clampDisplayLayoutValue(
      layout?.rankingPanelWidth,
      DISPLAY_LAYOUT_LIMITS.rankingPanelWidth,
      fallback.rankingPanelWidth,
    ),
  };
}

export function normalizeChallengeConfig(
  config?: Partial<ChallengeConfig> | null,
  fallback: ChallengeConfig = DEFAULT_CHALLENGE_CONFIG,
): ChallengeConfig {
  const challengeType =
    config?.challengeType === "distance" ? "distance" : fallback.challengeType;

  return {
    challengeType,
    targetTime:
      typeof config?.targetTime === "number" && Number.isFinite(config.targetTime)
        ? Math.max(1, Math.round(config.targetTime))
        : fallback.targetTime,
    targetDistance:
      typeof config?.targetDistance === "number" &&
      Number.isFinite(config.targetDistance)
        ? Math.max(1, Math.round(config.targetDistance))
        : fallback.targetDistance,
  };
}

export function clampMachineCount(value: number) {
  if (!Number.isFinite(value)) {
    return DEFAULT_MACHINE_COUNT;
  }

  return Math.max(0, Math.min(MAX_MACHINE_COUNT, Math.round(value)));
}

export function normalizeDisplayResolution(
  resolution?: Partial<DisplayResolution> | null,
): DisplayResolution {
  const width =
    typeof resolution?.width === "number" && Number.isFinite(resolution.width)
      ? Math.max(320, Math.round(resolution.width))
      : DEFAULT_DISPLAY_RESOLUTION.width;
  const height =
    typeof resolution?.height === "number" && Number.isFinite(resolution.height)
      ? Math.max(240, Math.round(resolution.height))
      : DEFAULT_DISPLAY_RESOLUTION.height;
  const label =
    typeof resolution?.label === "string" && resolution.label.trim()
      ? resolution.label.trim()
      : `${width} x ${height}`;

  return { width, height, label };
}

export function nowIso() {
  return new Date().toISOString();
}

export function createMachine(
  machineId: number,
  config: ChallengeConfig = DEFAULT_CHALLENGE_CONFIG,
): MachineState {
  const challengeConfig = normalizeChallengeConfig(config);

  return {
    machineId,
    sensorId: null,
    sensorName: null,
    sensorRegisteredAt: null,
    participant: null,
    challengeConfig,
    status: "idle",
    distance: 0,
    speed: 0,
    elapsedTime: 0,
    remainingTime: challengeConfig.targetTime,
    countdownValue: null,
    sensorReady: false,
    raceSelected: false,
    result: null,
    lastSensorReceivedAt: null,
    lastRecordUpdatedAt: null,
    updatedAt: nowIso(),
  };
}

export function createInitialControlState(
  machineCount = DEFAULT_MACHINE_COUNT,
): ControlState {
  const count = clampMachineCount(machineCount);

  return {
    version: 1,
    updatedAt: nowIso(),
    machineCount: count,
    challengeConfig: DEFAULT_CHALLENGE_CONFIG,
    displayResolution: DEFAULT_DISPLAY_RESOLUTION,
    displayLayout: getDefaultDisplayLayout(DEFAULT_DISPLAY_RESOLUTION),
    participantAssignmentMode: DEFAULT_PARTICIPANT_ASSIGNMENT_MODE,
    nextParticipantNumber: 1,
    machines: Array.from({ length: count }, (_, index) =>
      createMachine(index + 1, DEFAULT_CHALLENGE_CONFIG),
    ),
    records: [],
  };
}

export function resizeMachines(
  machines: MachineState[],
  machineCount: number,
  config: ChallengeConfig = DEFAULT_CHALLENGE_CONFIG,
): MachineState[] {
  const count = clampMachineCount(machineCount);

  return Array.from({ length: count }, (_, index) => {
    const machineId = index + 1;
    const existing = machines.find((machine) => machine.machineId === machineId);

    return existing ?? createMachine(machineId, config);
  });
}

export function resetMachineForChallenge(
  machine: MachineState,
  config: ChallengeConfig = machine.challengeConfig,
): MachineState {
  const challengeConfig = normalizeChallengeConfig(config);

  return {
    ...machine,
    challengeConfig,
    status: "idle",
    distance: 0,
    speed: 0,
    elapsedTime: 0,
    remainingTime: challengeConfig.targetTime,
    countdownValue: null,
    sensorReady: false,
    result: null,
    lastRecordUpdatedAt: null,
    updatedAt: nowIso(),
  };
}

export function applySensorSample(
  machine: MachineState,
  sample: SensorSample,
): MachineState {
  const receivedAt = nowIso();

  return {
    ...machine,
    status: "running",
    sensorId: sample.sensorId ?? machine.sensorId,
    sensorName: sample.sensorName ?? machine.sensorName,
    distance: sample.distance,
    speed: sample.speed,
    elapsedTime: sample.elapsedTime,
    remainingTime: sample.remainingTime,
    sensorReady: true,
    lastSensorReceivedAt: receivedAt,
    updatedAt: receivedAt,
  };
}

export function createRecord(
  machine: MachineState,
  config: ChallengeConfig = machine.challengeConfig,
): ChallengeRecord | null {
  const participant = machine.participant?.trim();
  const challengeConfig = normalizeChallengeConfig(config);

  if (!participant) {
    return null;
  }

  return {
    id: `${machine.machineId}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`,
    machineId: machine.machineId,
    participant,
    distance: Math.round(machine.distance),
    elapsedTime: Number(machine.elapsedTime.toFixed(2)),
    challengeType: challengeConfig.challengeType,
    targetTime:
      challengeConfig.challengeType === "time"
        ? challengeConfig.targetTime
        : null,
    targetDistance:
      challengeConfig.challengeType === "distance"
        ? challengeConfig.targetDistance
        : null,
    createdAt: nowIso(),
  };
}

export function matchesChallenge(
  record: ChallengeRecord,
  config: ChallengeConfig,
) {
  if (record.challengeType !== config.challengeType) {
    return false;
  }

  if (config.challengeType === "time") {
    return record.targetTime === config.targetTime;
  }

  return record.targetDistance === config.targetDistance;
}

export function rankRecords(
  records: ChallengeRecord[],
  config: ChallengeConfig,
): RankedRecord[] {
  return records
    .filter((record) => matchesChallenge(record, config))
    .slice()
    .sort((first, second) => {
      if (config.challengeType === "time") {
        return (
          second.distance - first.distance ||
          first.elapsedTime - second.elapsedTime ||
          first.createdAt.localeCompare(second.createdAt)
        );
      }

      return (
        first.elapsedTime - second.elapsedTime ||
        second.distance - first.distance ||
        first.createdAt.localeCompare(second.createdAt)
      );
    })
    .map((record, index) => ({
      ...record,
      rank: index + 1,
    }));
}

export function formatDistance(value: number) {
  return `${Math.max(0, Math.round(value))}m`;
}

export function formatSeconds(value: number) {
  return `${Math.max(0, value).toFixed(1)}s`;
}

export function getChallengeLabel(config: ChallengeConfig) {
  return config.challengeType === "time"
    ? `${config.targetTime}s TIME`
    : `${config.targetDistance}m DISTANCE`;
}
