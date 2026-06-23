export type ChallengeType = "time" | "distance";

export type ParticipantAssignmentMode = "manual" | "auto";

export type MachineStatus =
  | "idle"
  | "assigned"
  | "autoWaiting"
  | "warmup"
  | "ready"
  | "countdown"
  | "go"
  | "running"
  | "finish"
  | "finishExit"
  | "rankReveal"
  | "rankingReveal"
  | "result"
  | "error";

export type ChallengeConfig = {
  challengeType: ChallengeType;
  targetTime: number;
  targetDistance: number;
};

export type DisplayResolution = {
  width: number;
  height: number;
  label: string;
};

export type DisplayLayout = {
  machineSlotWidth: number;
  rankingPanelWidth: number;
};

export type MachineResult = {
  distance: number;
  elapsedTime: number;
  finishedAt: string;
};

export type MachineState = {
  machineId: number;
  sensorId: string | null;
  sensorName: string | null;
  sensorRegisteredAt: string | null;
  participant: string | null;
  challengeConfig: ChallengeConfig;
  status: MachineStatus;
  distance: number;
  speed: number;
  elapsedTime: number;
  remainingTime: number;
  countdownValue: number | null;
  sensorReady: boolean;
  raceSelected: boolean;
  result: MachineResult | null;
  lastSensorReceivedAt: string | null;
  lastRecordUpdatedAt: string | null;
  updatedAt: string;
};

export type ChallengeRecord = {
  id: string;
  machineId: number;
  participant: string;
  distance: number;
  elapsedTime: number;
  challengeType: ChallengeType;
  targetTime: number | null;
  targetDistance: number | null;
  createdAt: string;
};

export type RankedRecord = ChallengeRecord & {
  rank: number;
};

export type ControlState = {
  version: 1;
  updatedAt: string;
  machineCount: number;
  challengeConfig: ChallengeConfig;
  displayResolution: DisplayResolution;
  displayLayout: DisplayLayout;
  participantAssignmentMode: ParticipantAssignmentMode;
  nextParticipantNumber: number;
  machines: MachineState[];
  records: ChallengeRecord[];
};

export type SensorSample = {
  distance: number;
  speed: number;
  elapsedTime: number;
  remainingTime: number;
  sensorId?: string | null;
  sensorName?: string | null;
};
