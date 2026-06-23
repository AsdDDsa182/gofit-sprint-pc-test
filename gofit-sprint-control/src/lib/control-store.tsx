"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  applySensorSample,
  clampMachineCount,
  createInitialControlState,
  createMachine,
  createRecord,
  DEFAULT_PARTICIPANT_ASSIGNMENT_MODE,
  matchesChallenge,
  normalizeChallengeConfig,
  normalizeDisplayLayout,
  nowIso,
  normalizeDisplayResolution,
  rankRecords,
  resetMachineForChallenge,
  resizeMachines,
  RANKING_LIMIT,
} from "./challenge";
import { RunnBleSensorProvider } from "./sensors/runn-ble-sensor-provider";
import {
  ChallengeConfig,
  ChallengeType,
  ControlState,
  DisplayLayout,
  DisplayResolution,
  MachineState,
  MachineStatus,
  ParticipantAssignmentMode,
  RankedRecord,
  SensorSample,
} from "./types";

const STORAGE_KEY = "gofit-sprint-control.state.v1";
const CHANNEL_NAME = "gofit-sprint-control.channel.v1";
const WARMUP_DETECT_DURATION = 1200;
const WARMUP_DURATION = 2600;
const READY_DURATION = 4000;
const COUNTDOWN_STEP_DURATION = 900;
const GO_DURATION = 500;
const FINISH_DURATION = 4000;
const FINISH_EXIT_DURATION = 600;
const RECORD_REVEAL_DELAY = 0;
const RECORD_LABEL_LIFT_DURATION = 1400;
const RECORD_VALUE_ENTER_DURATION = 760;
const RECORD_VALUE_HOLD_DURATION = 5000;
const RECORD_EXIT_DURATION = 600;
const RANK_REVEAL_DURATION =
  RECORD_REVEAL_DELAY +
  RECORD_LABEL_LIFT_DURATION +
  RECORD_VALUE_ENTER_DURATION +
  RECORD_VALUE_HOLD_DURATION +
  RECORD_EXIT_DURATION;
const RANKING_REVEAL_DURATION = 1400;
const RESULT_RETURN_DURATION = 10000;
const AUTO_START_MIN_SPEED = 0.2;
const AUTO_START_MIN_DISTANCE_DELTA = 0.03;
const AUTO_START_CONFIRMATION_MS = 700;
const AUTO_START_STALE_MS = 1200;
const RUNTIME_STATE_PERSIST_INTERVAL_MS = 1000;
const ACTIVE_STATUSES: MachineStatus[] = [
  "warmup",
  "ready",
  "countdown",
  "go",
  "running",
  "finish",
  "finishExit",
  "rankReveal",
  "rankingReveal",
];
const STOPPABLE_STATUSES: MachineStatus[] = [
  "warmup",
  "ready",
  "countdown",
  "go",
  "running",
];

type ControlStoreValue = {
  state: ControlState;
  rankedRecords: RankedRecord[];
  currentRanks: Map<number, number>;
  setMachineCount: (machineCount: number) => void;
  setChallengeConfig: (config: ChallengeConfig) => void;
  clearRankingByChallengeType: (challengeType: ChallengeType) => void;
  setDisplayResolution: (resolution: DisplayResolution) => void;
  setDisplayLayout: (layout: DisplayLayout) => void;
  setParticipantAssignmentMode: (mode: ParticipantAssignmentMode) => void;
  assignParticipant: (machineId: number, participant: string) => void;
  toggleRaceSelection: (machineId: number) => void;
  setRaceSelection: (machineIds: number[], selected: boolean) => void;
  removeMachines: (machineIds: number[]) => void;
  registerMachineSensor: (machineId: number) => Promise<void>;
  reconnectMachineSensor: (machineId: number) => Promise<void>;
  clearMachineSensor: (machineId: number) => void;
  startMachine: (machineId: number) => void;
  stopMachine: (machineId: number) => void;
  resetMachine: (machineId: number) => void;
  startSelected: () => void;
  stopSelected: () => void;
  resetSelected: () => void;
  stopAll: () => void;
  resetAll: () => void;
  resetOperationData: () => void;
};

const ControlStoreContext = createContext<ControlStoreValue | null>(null);
type ControlStoreMode = "controller" | "display";

type AutoStartDetectionState = {
  firstMovementAt: number | null;
  lastMovementAt: number | null;
  lastDistance: number | null;
  triggered: boolean;
};

function normalizeParticipantAssignmentMode(
  mode: unknown,
): ParticipantAssignmentMode {
  return mode === "auto" || mode === "manual"
    ? mode
    : DEFAULT_PARTICIPANT_ASSIGNMENT_MODE;
}

function normalizeParticipantNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(1, Math.round(value))
    : 1;
}

function formatAutoParticipantName(value: number) {
  return `참가자 ${String(value).padStart(3, "0")}`;
}

function readAutoParticipantNumber(participant: string | null | undefined) {
  const match = participant?.trim().match(/^참가자\s+(\d+)$/);

  if (!match) {
    return null;
  }

  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function getNextAutoParticipantNumber(
  records: ControlState["records"],
  machines: MachineState[],
) {
  let highestNumber = 0;

  records.forEach((record) => {
    highestNumber = Math.max(
      highestNumber,
      readAutoParticipantNumber(record.participant) ?? 0,
    );
  });

  machines.forEach((machine) => {
    highestNumber = Math.max(
      highestNumber,
      readAutoParticipantNumber(machine.participant) ?? 0,
    );
  });

  return highestNumber + 1;
}

function resetMachineForAssignmentMode(
  machine: MachineState,
  participantAssignmentMode: ParticipantAssignmentMode,
  config: ChallengeConfig = machine.challengeConfig,
): MachineState {
  const resetMachine = resetMachineForChallenge(machine, config);

  if (participantAssignmentMode !== "auto") {
    return resetMachine;
  }

  return {
    ...resetMachine,
    participant: null,
    raceSelected: false,
    status: "autoWaiting",
  };
}

function canStartMachine(
  machine: MachineState,
  participantAssignmentMode: ParticipantAssignmentMode,
) {
  if (isActiveMachine(machine)) {
    return false;
  }

  if (!machine.sensorId?.trim()) {
    return false;
  }

  return (
    participantAssignmentMode === "auto" || Boolean(machine.participant?.trim())
  );
}

function sanitizeMachine(machine: MachineState, config: ChallengeConfig) {
  const challengeConfig = normalizeChallengeConfig(
    machine.challengeConfig,
    config,
  );

  return {
    ...machine,
    challengeConfig,
    sensorName:
      typeof machine.sensorName === "string"
        ? machine.sensorName
        : typeof machine.sensorId === "string"
        ? machine.sensorId
        : null,
    sensorRegisteredAt:
      typeof machine.sensorRegisteredAt === "string"
        ? machine.sensorRegisteredAt
        : null,
    remainingTime:
      typeof machine.remainingTime === "number"
        ? machine.remainingTime
        : challengeConfig.targetTime,
    countdownValue: machine.countdownValue ?? null,
    sensorReady: machine.sensorReady ?? false,
    raceSelected: machine.raceSelected ?? false,
    lastSensorReceivedAt:
      typeof machine.lastSensorReceivedAt === "string"
        ? machine.lastSensorReceivedAt
        : null,
    lastRecordUpdatedAt:
      typeof machine.lastRecordUpdatedAt === "string"
        ? machine.lastRecordUpdatedAt
        : null,
    updatedAt: machine.updatedAt || nowIso(),
  };
}

function normalizeState(candidate: unknown): ControlState {
  if (!candidate || typeof candidate !== "object") {
    return createInitialControlState();
  }

  const state = candidate as Partial<ControlState>;
  const initial = createInitialControlState();
  const machineCount = clampMachineCount(
    typeof state.machineCount === "number"
      ? state.machineCount
      : initial.machineCount,
  );
  const challengeConfig = normalizeChallengeConfig(state.challengeConfig);
  const machines = resizeMachines(
    Array.isArray(state.machines)
      ? state.machines.map((machine, index) =>
          sanitizeMachine(
            {
              ...createMachine(index + 1, challengeConfig),
              ...machine,
              machineId:
                typeof machine.machineId === "number"
                  ? machine.machineId
                  : index + 1,
            },
            challengeConfig,
          ),
        )
      : [],
    machineCount,
    challengeConfig,
  );

  const displayResolution = normalizeDisplayResolution(state.displayResolution);

  return {
    version: 1,
    updatedAt: typeof state.updatedAt === "string" ? state.updatedAt : nowIso(),
    machineCount,
    challengeConfig,
    displayResolution,
    displayLayout: normalizeDisplayLayout(state.displayLayout, displayResolution),
    participantAssignmentMode: normalizeParticipantAssignmentMode(
      state.participantAssignmentMode,
    ),
    nextParticipantNumber: normalizeParticipantNumber(
      state.nextParticipantNumber,
    ),
    machines,
    records: Array.isArray(state.records) ? state.records : [],
  };
}

function isActiveMachine(machine: MachineState) {
  return ACTIVE_STATUSES.includes(machine.status);
}

function isStoppableMachine(machine: MachineState) {
  return STOPPABLE_STATUSES.includes(machine.status);
}

function readStoredState() {
  if (typeof window === "undefined") {
    return createInitialControlState();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeState(JSON.parse(raw)) : createInitialControlState();
  } catch {
    return createInitialControlState();
  }
}

function persistState(state: ControlState, channel?: BroadcastChannel | null) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  channel?.postMessage(state);
}

function broadcastState(state: ControlState, channel?: BroadcastChannel | null) {
  channel?.postMessage(state);
}

function upsertFinishedRecord(
  state: ControlState,
  machine: MachineState,
): ControlState {
  const record = createRecord(machine, machine.challengeConfig);

  if (!record) {
    return state;
  }

  return {
    ...state,
    records: [record, ...state.records].slice(0, RANKING_LIMIT),
    machines: state.machines.map((candidate) =>
      candidate.machineId === record.machineId
        ? { ...candidate, lastRecordUpdatedAt: record.createdAt }
        : candidate,
    ),
  };
}

function buildFinishedMachine(
  machine: MachineState,
  sample?: SensorSample,
): MachineState {
  const sampledMachine = sample ? applySensorSample(machine, sample) : machine;

  return {
    ...sampledMachine,
    status: "finish",
    speed: 0,
    countdownValue: null,
    sensorReady: true,
    result: {
      distance: sampledMachine.distance,
      elapsedTime: sampledMachine.elapsedTime,
      finishedAt: nowIso(),
    },
    updatedAt: nowIso(),
  };
}

function applyAutoWaitingSensorSample(
  machine: MachineState,
  sample: SensorSample,
): MachineState {
  const receivedAt = nowIso();

  return {
    ...machine,
    sensorId: sample.sensorId ?? machine.sensorId,
    sensorName: sample.sensorName ?? machine.sensorName,
    speed: sample.speed >= AUTO_START_MIN_SPEED ? sample.speed : 0,
    sensorReady: true,
    lastSensorReceivedAt: receivedAt,
    updatedAt: receivedAt,
  };
}

function applyRuntimeSensorSample(
  machine: MachineState,
  sample: SensorSample,
): MachineState {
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
    lastSensorReceivedAt: nowIso(),
  };
}

function getElapsedSinceUpdate(machine: MachineState) {
  const updatedAt = Date.parse(machine.updatedAt);

  if (!Number.isFinite(updatedAt)) {
    return 0;
  }

  return Math.max(0, Date.now() - updatedAt);
}

export function ControlStoreProvider({
  children,
  mode = "controller",
}: {
  children: ReactNode;
  mode?: ControlStoreMode;
}) {
  const [state, setState] = useState<ControlState>(() =>
    createInitialControlState(),
  );
  const [hasMounted, setHasMounted] = useState(false);
  const providerRef = useRef(new RunnBleSensorProvider());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const timersRef = useRef(new Map<string, number>());
  const autoStartDetectionsRef = useRef(new Map<number, AutoStartDetectionState>());
  const lastRuntimePersistedAtRef = useRef(0);
  const stateRef = useRef(state);
  const isController = mode === "controller";

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const clearTimer = useCallback((key: string) => {
    const timerId = timersRef.current.get(key);

    if (timerId) {
      window.clearTimeout(timerId);
      timersRef.current.delete(key);
    }
  }, []);

  const clearMachineTimers = useCallback(
    (machineId: number) => {
      [
        "warmup-detected",
        "warmup-ready",
        "countdown-3",
        "countdown-2",
        "countdown-1",
        "go",
        "running",
        "finishExit",
        "rankReveal",
        "rankingReveal",
        "result",
        "return",
      ].forEach((step) => clearTimer(`${machineId}:${step}`));
      providerRef.current.stopMovementWatch(machineId);
      autoStartDetectionsRef.current.delete(machineId);
    },
    [clearTimer],
  );

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    timersRef.current.clear();
    autoStartDetectionsRef.current.clear();
  }, []);

  const schedule = useCallback((key: string, callback: () => void, delay: number) => {
    clearTimer(key);
    const timerId = window.setTimeout(() => {
      timersRef.current.delete(key);
      callback();
    }, delay);
    timersRef.current.set(key, timerId);
  }, [clearTimer]);

  const ensureSchedule = useCallback(
    (key: string, callback: () => void, delay: number) => {
      if (timersRef.current.has(key)) {
        return;
      }

      schedule(key, callback, Math.max(0, delay));
    },
    [schedule],
  );

  const updateState = useCallback(
    (updater: (current: ControlState) => ControlState) => {
      setState((current) => {
        const next = normalizeState({
          ...updater(current),
          updatedAt: nowIso(),
        });
        stateRef.current = next;
        if (isController) {
          persistState(next, channelRef.current);
        }
        return next;
      });
    },
    [isController],
  );

  const updateRuntimeState = useCallback(
    (updater: (current: ControlState) => ControlState) => {
      setState((current) => {
        const next = updater(current);
        stateRef.current = next;

        if (isController) {
          broadcastState(next, channelRef.current);

          const now = performance.now();
          if (
            now - lastRuntimePersistedAtRef.current >=
            RUNTIME_STATE_PERSIST_INTERVAL_MS
          ) {
            lastRuntimePersistedAtRef.current = now;
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          }
        }

        return next;
      });
    },
    [isController],
  );

  const markMachineSensorError = useCallback(
    (machineId: number, message: string) => {
      void message;
      updateState((current) => ({
        ...current,
        machines: current.machines.map((machine) =>
          machine.machineId === machineId
            ? {
                ...machine,
                status: "error",
                speed: 0,
                sensorReady: false,
                updatedAt: nowIso(),
              }
            : machine,
        ),
      }));
    },
    [updateState],
  );

  const finishMachine = useCallback(
    (machineId: number, sample?: SensorSample) => {
      providerRef.current.stopMachine(machineId);
      clearMachineTimers(machineId);

      updateState((current) => {
        let finishedMachine: MachineState | null = null;
        const machines: MachineState[] = current.machines.map((machine) => {
          if (machine.machineId !== machineId) {
            return machine;
          }

          if (!isStoppableMachine(machine)) {
            return machine;
          }

          finishedMachine = buildFinishedMachine(machine, sample);
          return finishedMachine;
        });
        const next = { ...current, machines };

        return finishedMachine ? upsertFinishedRecord(next, finishedMachine) : next;
      });

      schedule(
        `${machineId}:finishExit`,
        () => {
          updateState((current) => ({
            ...current,
            machines: current.machines.map((machine) =>
              machine.machineId === machineId && machine.status === "finish"
                ? { ...machine, status: "finishExit", updatedAt: nowIso() }
                : machine,
            ),
          }));
        },
        FINISH_DURATION,
      );

      schedule(
        `${machineId}:rankReveal`,
        () => {
          updateState((current) => ({
            ...current,
            machines: current.machines.map((machine) =>
              machine.machineId === machineId &&
              machine.status === "finishExit"
                ? { ...machine, status: "rankReveal", updatedAt: nowIso() }
                : machine,
            ),
          }));
        },
        FINISH_DURATION + FINISH_EXIT_DURATION,
      );

      schedule(
        `${machineId}:rankingReveal`,
        () => {
          updateState((current) => ({
            ...current,
            machines: current.machines.map((machine) =>
              machine.machineId === machineId && machine.status === "rankReveal"
                ? { ...machine, status: "rankingReveal", updatedAt: nowIso() }
                : machine,
            ),
          }));
        },
        FINISH_DURATION + FINISH_EXIT_DURATION + RANK_REVEAL_DURATION,
      );

      schedule(
        `${machineId}:result`,
        () => {
          updateState((current) => ({
            ...current,
            machines: current.machines.map((machine) =>
              machine.machineId === machineId &&
              machine.status === "rankingReveal"
                ? { ...machine, status: "result", updatedAt: nowIso() }
                : machine,
            ),
          }));
        },
        FINISH_DURATION +
          FINISH_EXIT_DURATION +
          RANK_REVEAL_DURATION +
          RANKING_REVEAL_DURATION,
      );

      schedule(
        `${machineId}:return`,
        () => {
          updateState((current) => {
            const machines = current.machines.map((machine) =>
              machine.machineId === machineId && machine.status === "result"
                ? resetMachineForAssignmentMode(
                    machine,
                    current.participantAssignmentMode,
                    machine.challengeConfig,
                  )
                : machine,
            );

            return {
              ...current,
              nextParticipantNumber:
                current.participantAssignmentMode === "auto"
                  ? getNextAutoParticipantNumber(current.records, machines)
                  : current.nextParticipantNumber,
              machines,
            };
          });
        },
        FINISH_DURATION +
          FINISH_EXIT_DURATION +
          RANK_REVEAL_DURATION +
          RANKING_REVEAL_DURATION +
          RESULT_RETURN_DURATION,
      );
    },
    [clearMachineTimers, schedule, updateState],
  );

  const startProviderRun = useCallback(
    (runMachine: MachineState) => {
      const machineId = runMachine.machineId;
      const config = normalizeChallengeConfig(runMachine.challengeConfig);

      providerRef.current.startMachine({
        machine: { ...runMachine, challengeConfig: config },
        config,
        onSample: (sample) => {
          updateRuntimeState((latest) => ({
            ...latest,
            machines: latest.machines.map((candidate) =>
              candidate.machineId === machineId
                ? applyRuntimeSensorSample(candidate, sample)
                : candidate,
            ),
          }));
        },
        onFinish: (sample) => finishMachine(machineId, sample),
        onError: (message) => markMachineSensorError(machineId, message),
      });
    },
    [finishMachine, markMachineSensorError, updateRuntimeState],
  );

  const beginSensorRun = useCallback(
    (machineId: number) => {
      const current = stateRef.current;
      const machine = current.machines.find(
        (candidate) => candidate.machineId === machineId,
      );

      if (!machine || !machine.participant?.trim()) {
        return;
      }

      const config = normalizeChallengeConfig(machine.challengeConfig);
      const runMachine = {
        ...machine,
        challengeConfig: config,
        status: "running" as const,
        distance: 0,
        speed: 0,
        elapsedTime: 0,
        remainingTime: config.targetTime,
        countdownValue: null,
        sensorReady: true,
        result: null,
        updatedAt: nowIso(),
      };

      updateState((latest) => ({
        ...latest,
        machines: latest.machines.map((candidate) =>
          candidate.machineId === machineId ? runMachine : candidate,
        ),
      }));

      startProviderRun(runMachine);
    },
    [startProviderRun, updateState],
  );

  const startPreparedSequence = useCallback(
    (ids: number[]) => {
      ids.forEach((machineId) => {
        providerRef.current.stopMachine(machineId);
        clearMachineTimers(machineId);
      });

      updateState((current) => {
        let nextParticipantNumber = current.nextParticipantNumber;
        const targetIds = new Set(ids);
        const now = nowIso();
        let assignedParticipantCount = 0;

        const machines: MachineState[] = current.machines.map((machine) => {
          if (
            !targetIds.has(machine.machineId) ||
            !canStartMachine(machine, current.participantAssignmentMode)
          ) {
            return machine;
          }

          const challengeConfig = normalizeChallengeConfig(
            machine.challengeConfig,
          );
          const participant =
            current.participantAssignmentMode === "auto"
              ? formatAutoParticipantName(nextParticipantNumber++)
              : machine.participant?.trim() || null;

          if (current.participantAssignmentMode === "auto") {
            assignedParticipantCount += 1;
          }

          return {
            ...machine,
            participant,
            challengeConfig,
            status: "warmup",
            distance: 0,
            speed: 0,
            elapsedTime: 0,
            remainingTime: challengeConfig.targetTime,
            countdownValue: null,
            sensorReady: true,
            result: null,
            lastRecordUpdatedAt: null,
            updatedAt: now,
          };
        });

        return {
          ...current,
          nextParticipantNumber:
            current.participantAssignmentMode === "auto"
              ? current.nextParticipantNumber + assignedParticipantCount
              : current.nextParticipantNumber,
          machines,
        };
      });

      ids.forEach((machineId) => {
        schedule(
          `${machineId}:warmup-detected`,
          () =>
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId && machine.status === "warmup"
                  ? {
                      ...machine,
                      sensorReady: true,
                      updatedAt: nowIso(),
                    }
                  : machine,
              ),
            })),
          WARMUP_DETECT_DURATION,
        );
        schedule(
          `${machineId}:warmup-ready`,
          () =>
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId && machine.status === "warmup"
                  ? {
                      ...machine,
                      status: "ready",
                      sensorReady: true,
                      updatedAt: nowIso(),
                    }
                  : machine,
              ),
            })),
          WARMUP_DURATION,
        );
        schedule(
          `${machineId}:countdown-3`,
          () =>
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId && machine.status === "ready"
                  ? {
                      ...machine,
                      status: "countdown",
                      countdownValue: 3,
                      updatedAt: nowIso(),
                    }
                  : machine,
              ),
            })),
          WARMUP_DURATION + READY_DURATION,
        );
        schedule(
          `${machineId}:countdown-2`,
          () =>
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId &&
                machine.status === "countdown"
                  ? { ...machine, countdownValue: 2, updatedAt: nowIso() }
                  : machine,
              ),
            })),
          WARMUP_DURATION + READY_DURATION + COUNTDOWN_STEP_DURATION,
        );
        schedule(
          `${machineId}:countdown-1`,
          () =>
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId &&
                machine.status === "countdown"
                  ? { ...machine, countdownValue: 1, updatedAt: nowIso() }
                  : machine,
              ),
            })),
          WARMUP_DURATION + READY_DURATION + COUNTDOWN_STEP_DURATION * 2,
        );
        schedule(
          `${machineId}:go`,
          () => {
            updateState((current) => ({
              ...current,
              machines: current.machines.map((machine) =>
                machine.machineId === machineId &&
                machine.status === "countdown"
                  ? {
                      ...machine,
                      status: "go",
                      countdownValue: null,
                      updatedAt: nowIso(),
                    }
                  : machine,
              ),
            }));

            schedule(
              `${machineId}:running`,
              () => beginSensorRun(machineId),
              GO_DURATION,
            );
          },
          WARMUP_DURATION + READY_DURATION + COUNTDOWN_STEP_DURATION * 3,
        );
      });
    },
    [beginSensorRun, clearMachineTimers, schedule, updateState],
  );

  const startSequence = useCallback(
    (machineIds: number[]) => {
      const participantAssignmentMode =
        stateRef.current.participantAssignmentMode;
      const ids = Array.from(new Set(machineIds))
        .sort((left, right) => left - right)
        .filter((machineId) =>
          stateRef.current.machines.some(
            (machine) =>
              machine.machineId === machineId &&
              canStartMachine(machine, participantAssignmentMode),
          ),
        );

      if (ids.length === 0) {
        return;
      }

      void (async () => {
        try {
          for (const machineId of ids) {
            const machine = stateRef.current.machines.find(
              (candidate) => candidate.machineId === machineId,
            );

            if (!machine) {
              continue;
            }

            await providerRef.current.prepareMachine(machine);
          }
        } catch (error) {
          ids.forEach((machineId) =>
            markMachineSensorError(
              machineId,
              error instanceof Error ? error.message : String(error),
            ),
          );
          return;
        }

        startPreparedSequence(ids);
      })();
    },
    [markMachineSensorError, startPreparedSequence],
  );

  const handleAutoStartSample = useCallback(
    (machineId: number, sample: SensorSample) => {
      updateRuntimeState((current) => ({
        ...current,
        machines: current.machines.map((machine) =>
          machine.machineId === machineId && machine.status === "autoWaiting"
            ? applyAutoWaitingSensorSample(machine, sample)
            : machine,
        ),
      }));

      const currentMachine = stateRef.current.machines.find(
        (machine) => machine.machineId === machineId,
      );

      if (
        !currentMachine ||
        currentMachine.status !== "autoWaiting" ||
        currentMachine.participant
      ) {
        return;
      }

      const now = performance.now();
      const detection =
        autoStartDetectionsRef.current.get(machineId) ??
        ({
          firstMovementAt: null,
          lastMovementAt: null,
          lastDistance: null,
          triggered: false,
        } satisfies AutoStartDetectionState);
      const distanceDelta =
        detection.lastDistance === null
          ? 0
          : sample.distance - detection.lastDistance;
      const isMoving = distanceDelta >= AUTO_START_MIN_DISTANCE_DELTA;

      detection.lastDistance = sample.distance;

      if (!isMoving) {
        if (
          detection.lastMovementAt !== null &&
          now - detection.lastMovementAt > AUTO_START_STALE_MS
        ) {
          detection.firstMovementAt = null;
          detection.lastMovementAt = null;
        }

        autoStartDetectionsRef.current.set(machineId, detection);
        return;
      }

      if (
        detection.firstMovementAt === null ||
        (detection.lastMovementAt !== null &&
          now - detection.lastMovementAt > AUTO_START_STALE_MS)
      ) {
        detection.firstMovementAt = now;
      }

      detection.lastMovementAt = now;

      if (
        detection.firstMovementAt !== null &&
        now - detection.firstMovementAt >= AUTO_START_CONFIRMATION_MS &&
        !detection.triggered
      ) {
        detection.triggered = true;
        autoStartDetectionsRef.current.delete(machineId);
        providerRef.current.stopMovementWatch(machineId);
        startSequence([machineId]);
        return;
      }

      autoStartDetectionsRef.current.set(machineId, detection);
    },
    [startSequence, updateRuntimeState],
  );

  useEffect(() => {
    const stored = readStoredState();
    const provider = providerRef.current;
    stateRef.current = stored;
    setState(stored);

    if ("BroadcastChannel" in window) {
      channelRef.current = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current.onmessage = (event) => {
        const next = normalizeState(event.data);
        stateRef.current = next;
        setState(next);
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const next = normalizeState(JSON.parse(event.newValue));
          stateRef.current = next;
          setState(next);
        } catch {
          const next = createInitialControlState();
          stateRef.current = next;
          setState(next);
        }
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      provider.stopAll();
      clearAllTimers();
      channelRef.current?.close();
      window.removeEventListener("storage", handleStorage);
    };
  }, [clearAllTimers]);

  const machineLifecycleKey = useMemo(
    () =>
      state.machines
        .map((machine) =>
          [
            machine.machineId,
            machine.status,
            machine.updatedAt,
            machine.sensorReady ? 1 : 0,
            machine.countdownValue ?? "",
            machine.sensorId ?? "",
            machine.participant ?? "",
            machine.challengeConfig.challengeType,
            machine.challengeConfig.targetTime,
            machine.challengeConfig.targetDistance,
          ].join(":"),
        )
        .join("|"),
    [state.machines],
  );

  useEffect(() => {
    if (!isController) {
      return;
    }

    const transitionMachine = (
      machineId: number,
      expectedStatus: MachineStatus,
      patch: Partial<MachineState>,
    ) => {
      updateState((current) => ({
        ...current,
        machines: current.machines.map((machine) =>
          machine.machineId === machineId && machine.status === expectedStatus
            ? { ...machine, ...patch, updatedAt: nowIso() }
            : machine,
        ),
      }));
    };

    stateRef.current.machines.forEach((machine) => {
      const machineId = machine.machineId;
      const elapsed = getElapsedSinceUpdate(machine);

      if (machine.status === "autoWaiting") {
        if (providerRef.current.isMachineRunning(machineId)) {
          providerRef.current.stopMachine(machineId);
        }

        if (!providerRef.current.isMovementWatchActive(machineId)) {
          const config = normalizeChallengeConfig(machine.challengeConfig);
          providerRef.current.watchMovement({
            machine: { ...machine, challengeConfig: config },
            config,
            onSample: (sample) => handleAutoStartSample(machineId, sample),
            onError: (message) => markMachineSensorError(machineId, message),
          });
        }
        return;
      }

      if (providerRef.current.isMovementWatchActive(machineId)) {
        providerRef.current.stopMovementWatch(machineId);
        autoStartDetectionsRef.current.delete(machineId);
      }

      if (machine.status === "running") {
        if (!providerRef.current.isMachineRunning(machineId)) {
          startProviderRun(machine);
        }
        return;
      }

      if (providerRef.current.isMachineRunning(machineId)) {
        providerRef.current.stopMachine(machineId);
      }

      if (machine.status === "warmup") {
        if (!machine.sensorReady) {
          ensureSchedule(
            `${machineId}:warmup-detected`,
            () =>
              transitionMachine(machineId, "warmup", {
                sensorReady: true,
              }),
            WARMUP_DETECT_DURATION - elapsed,
          );
        }

        ensureSchedule(
          `${machineId}:warmup-ready`,
          () =>
            transitionMachine(machineId, "warmup", {
              status: "ready",
              sensorReady: true,
            }),
          WARMUP_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "ready") {
        ensureSchedule(
          `${machineId}:countdown-3`,
          () =>
            transitionMachine(machineId, "ready", {
              status: "countdown",
              countdownValue: 3,
            }),
          READY_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "countdown") {
        if (machine.countdownValue === 3) {
          ensureSchedule(
            `${machineId}:countdown-2`,
            () =>
              transitionMachine(machineId, "countdown", {
                countdownValue: 2,
              }),
            COUNTDOWN_STEP_DURATION - elapsed,
          );
          return;
        }

        if (machine.countdownValue === 2) {
          ensureSchedule(
            `${machineId}:countdown-1`,
            () =>
              transitionMachine(machineId, "countdown", {
                countdownValue: 1,
              }),
            COUNTDOWN_STEP_DURATION - elapsed,
          );
          return;
        }

        ensureSchedule(
          `${machineId}:go`,
          () =>
            transitionMachine(machineId, "countdown", {
              status: "go",
              countdownValue: null,
            }),
          COUNTDOWN_STEP_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "go") {
        ensureSchedule(
          `${machineId}:running`,
          () => beginSensorRun(machineId),
          GO_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "finish") {
        ensureSchedule(
          `${machineId}:finishExit`,
          () =>
            transitionMachine(machineId, "finish", {
              status: "finishExit",
            }),
          FINISH_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "finishExit") {
        ensureSchedule(
          `${machineId}:rankReveal`,
          () =>
            transitionMachine(machineId, "finishExit", {
              status: "rankReveal",
            }),
          FINISH_EXIT_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "rankReveal") {
        ensureSchedule(
          `${machineId}:rankingReveal`,
          () =>
            transitionMachine(machineId, "rankReveal", {
              status: "rankingReveal",
            }),
          RANK_REVEAL_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "rankingReveal") {
        ensureSchedule(
          `${machineId}:result`,
          () =>
            transitionMachine(machineId, "rankingReveal", {
              status: "result",
            }),
          RANKING_REVEAL_DURATION - elapsed,
        );
        return;
      }

      if (machine.status === "result") {
        ensureSchedule(
          `${machineId}:return`,
          () => {
            updateState((current) => {
              const machines = current.machines.map((candidate) =>
                candidate.machineId === machineId &&
                candidate.status === "result"
                  ? resetMachineForAssignmentMode(
                      candidate,
                      current.participantAssignmentMode,
                      candidate.challengeConfig,
                    )
                  : candidate,
              );

              return {
                ...current,
                nextParticipantNumber:
                  current.participantAssignmentMode === "auto"
                    ? getNextAutoParticipantNumber(current.records, machines)
                    : current.nextParticipantNumber,
                machines,
              };
            });
          },
          RESULT_RETURN_DURATION - elapsed,
        );
      }
    });
  }, [
    beginSensorRun,
    ensureSchedule,
    handleAutoStartSample,
    isController,
    markMachineSensorError,
    startProviderRun,
    machineLifecycleKey,
    updateState,
  ]);

  const rankedRecords = useMemo(
    () => rankRecords(state.records, state.challengeConfig),
    [state.records, state.challengeConfig],
  );

  const machineRankingKey = useMemo(
    () =>
      state.machines
        .map((machine) =>
          [
            machine.machineId,
            machine.challengeConfig.challengeType,
            machine.challengeConfig.targetTime,
            machine.challengeConfig.targetDistance,
          ].join(":"),
        )
        .join("|"),
    [state.machines],
  );
  const machineRankingSnapshot = useMemo(() => {
    if (!machineRankingKey) {
      return [];
    }

    return stateRef.current.machines.map((machine) => ({
        machineId: machine.machineId,
        challengeConfig: machine.challengeConfig,
      }));
  }, [machineRankingKey]);

  const currentRanks = useMemo(() => {
    const ranks = new Map<number, number>();

    machineRankingSnapshot.forEach((machine) => {
      const config = normalizeChallengeConfig(
        machine.challengeConfig,
        state.challengeConfig,
      );
      const latestRecord = state.records.find(
        (record) =>
          record.machineId === machine.machineId &&
          matchesChallenge(record, config),
      );

      if (!latestRecord) {
        return;
      }

      const rankedRecord = rankRecords(state.records, config).find(
        (record) => record.id === latestRecord.id,
      );

      if (rankedRecord) {
        ranks.set(machine.machineId, rankedRecord.rank);
      }
    });

    return ranks;
  }, [machineRankingSnapshot, state.challengeConfig, state.records]);

  const value = useMemo<ControlStoreValue>(
    () => ({
      state,
      rankedRecords,
      currentRanks,
      setMachineCount: (machineCount) => {
        if (!isController) {
          return;
        }

        providerRef.current.stopAll();
        clearAllTimers();
        updateState((current) => {
          const machines = resizeMachines(
            current.machines,
            machineCount,
            current.challengeConfig,
          ).map((machine) =>
            resetMachineForAssignmentMode(
              machine,
              current.participantAssignmentMode,
              machine.challengeConfig,
            ),
          );

          return {
            ...current,
            machineCount: clampMachineCount(machineCount),
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      setChallengeConfig: (challengeConfig) => {
        if (!isController) {
          return;
        }

        providerRef.current.stopAll();
        clearAllTimers();
        const nextConfig = normalizeChallengeConfig(challengeConfig);
        updateState((current) => {
          const machines = current.machines.map((machine) =>
            resetMachineForAssignmentMode(
              machine,
              current.participantAssignmentMode,
              nextConfig,
            ),
          );

          return {
            ...current,
            challengeConfig: nextConfig,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      clearRankingByChallengeType: (challengeType) => {
        if (!isController) {
          return;
        }

        updateState((current) => ({
          ...current,
          records: current.records.filter(
            (record) => record.challengeType !== challengeType,
          ),
        }));
      },
      setDisplayResolution: (displayResolution) => {
        if (!isController) {
          return;
        }

        updateState((current) => ({
          ...current,
          displayResolution: normalizeDisplayResolution(displayResolution),
        }));
      },
      setDisplayLayout: (displayLayout) => {
        if (!isController) {
          return;
        }

        updateState((current) => ({
          ...current,
          displayLayout: normalizeDisplayLayout(
            displayLayout,
            current.displayResolution,
          ),
        }));
      },
      setParticipantAssignmentMode: (mode) => {
        if (!isController) {
          return;
        }

        const nextMode = normalizeParticipantAssignmentMode(mode);
        providerRef.current.stopAll();
        clearAllTimers();
        updateState((current) => {
          const records: ControlState["records"] = [];
          const machines = current.machines.map((machine) =>
            resetMachineForAssignmentMode(
              createMachine(machine.machineId, machine.challengeConfig),
              nextMode,
              machine.challengeConfig,
            ),
          );

          return {
            ...current,
            participantAssignmentMode: nextMode,
            nextParticipantNumber:
              nextMode === "auto"
                ? getNextAutoParticipantNumber(records, machines)
                : 1,
            records,
            machines,
          };
        });
      },
      assignParticipant: (machineId, participant) => {
        if (!isController) {
          return;
        }

        if (stateRef.current.participantAssignmentMode === "auto") {
          return;
        }

        updateState((current) => ({
          ...current,
          machines: current.machines.map((machine) => {
            if (machine.machineId !== machineId) {
              return machine;
            }

            const name = participant.trim();
            const isRunning = isActiveMachine(machine);

            return {
              ...machine,
              participant: name || null,
              raceSelected: name ? machine.raceSelected : false,
              status: isRunning ? machine.status : "idle",
              updatedAt: nowIso(),
            };
          }),
        }));
      },
      toggleRaceSelection: (machineId) => {
        if (!isController) {
          return;
        }

        updateState((current) => ({
          ...current,
          machines: current.machines.map((machine) =>
            machine.machineId === machineId
              ? {
                  ...machine,
                  raceSelected: !machine.raceSelected,
                  updatedAt: nowIso(),
                }
              : machine,
          ),
        }));
      },
      setRaceSelection: (machineIds, selected) => {
        if (!isController) {
          return;
        }

        const targetIds = new Set(machineIds);

        if (targetIds.size === 0) {
          return;
        }

        updateState((current) => ({
          ...current,
          machines: current.machines.map((machine) =>
            targetIds.has(machine.machineId) && !isActiveMachine(machine)
              ? {
                  ...machine,
                  raceSelected: selected,
                  updatedAt: nowIso(),
                }
              : machine,
          ),
        }));
      },
      removeMachines: (machineIds) => {
        if (!isController) {
          return;
        }

        const targetIds = new Set(machineIds);

        if (targetIds.size === 0) {
          return;
        }

        if (stateRef.current.machines.some(isActiveMachine)) {
          return;
        }

        clearAllTimers();
        updateState((current) => {
          const remaining = current.machines.filter(
            (machine) => !targetIds.has(machine.machineId),
          );

          if (remaining.length === current.machines.length) {
            return current;
          }

          const idMap = new Map<number, number>();
          const machines = remaining.map((machine, index) => {
            const nextMachineId = index + 1;
            idMap.set(machine.machineId, nextMachineId);

            return {
              ...machine,
              machineId: nextMachineId,
              raceSelected: false,
              updatedAt: nowIso(),
            };
          });

          return {
            ...current,
            machineCount: machines.length,
            machines,
            records: current.records
              .filter((record) => idMap.has(record.machineId))
              .map((record) => ({
                ...record,
                machineId: idMap.get(record.machineId) ?? record.machineId,
              })),
          };
        });
      },
      registerMachineSensor: async (machineId) => {
        if (!isController) {
          return;
        }

        const machine = stateRef.current.machines.find(
          (candidate) => candidate.machineId === machineId,
        );

        if (!machine || isActiveMachine(machine)) {
          return;
        }

        try {
          const device = await providerRef.current.selectMachineSensor(machineId);
          const sensorName = device.name?.trim() || device.deviceId;

          updateState((current) => ({
            ...current,
            machines: current.machines.map((candidate) => {
              if (candidate.machineId !== machineId) {
                return candidate;
              }

              return {
                ...candidate,
                sensorId: device.deviceId,
                sensorName,
                sensorRegisteredAt: nowIso(),
                sensorReady: false,
                lastSensorReceivedAt: null,
                speed: 0,
                status:
                  current.participantAssignmentMode === "auto"
                    ? "autoWaiting"
                    : candidate.status === "error"
                    ? "idle"
                    : candidate.status,
                updatedAt: nowIso(),
              };
            }),
          }));
        } catch (error) {
          markMachineSensorError(
            machineId,
            error instanceof Error ? error.message : String(error),
          );
          throw error;
        }
      },
      reconnectMachineSensor: async (machineId) => {
        if (!isController) {
          return;
        }

        const machine = stateRef.current.machines.find(
          (candidate) => candidate.machineId === machineId,
        );

        if (!machine || isActiveMachine(machine)) {
          return;
        }

        if (!machine.sensorId?.trim()) {
          throw new Error("고정된 러닝 센서가 없습니다.");
        }

        clearMachineTimers(machineId);
        updateState((current) => ({
          ...current,
          machines: current.machines.map((candidate) => {
            if (candidate.machineId !== machineId) {
              return candidate;
            }

            return {
              ...candidate,
              sensorReady: false,
              speed: 0,
              status:
                current.participantAssignmentMode === "auto"
                  ? "autoWaiting"
                  : candidate.status === "error"
                  ? "idle"
                  : candidate.status,
              updatedAt: nowIso(),
            };
          }),
        }));

        try {
          const preparedMachine = stateRef.current.machines.find(
            (candidate) => candidate.machineId === machineId,
          );

          if (!preparedMachine) {
            return;
          }

          await providerRef.current.reconnectMachine(preparedMachine);

          updateState((current) => ({
            ...current,
            machines: current.machines.map((candidate) => {
              if (candidate.machineId !== machineId) {
                return candidate;
              }

              return {
                ...candidate,
                sensorReady: true,
                status:
                  current.participantAssignmentMode === "auto"
                    ? "autoWaiting"
                    : candidate.status === "error"
                    ? "idle"
                    : candidate.status,
                updatedAt: nowIso(),
              };
            }),
          }));
        } catch (error) {
          markMachineSensorError(
            machineId,
            error instanceof Error ? error.message : String(error),
          );
          throw error;
        }
      },
      clearMachineSensor: (machineId) => {
        if (!isController) {
          return;
        }

        providerRef.current.stopMachine(machineId);
        clearMachineTimers(machineId);
        updateState((current) => ({
          ...current,
          machines: current.machines.map((machine) => {
            if (machine.machineId !== machineId) {
              return machine;
            }

            return {
              ...machine,
              sensorId: null,
              sensorName: null,
              sensorRegisteredAt: null,
              sensorReady: false,
              speed: 0,
              lastSensorReceivedAt: null,
              status:
                current.participantAssignmentMode === "auto"
                  ? "autoWaiting"
                  : "idle",
              updatedAt: nowIso(),
            };
          }),
        }));
      },
      startMachine: (machineId) => {
        if (!isController) {
          return;
        }

        if (stateRef.current.participantAssignmentMode === "auto") {
          return;
        }

        startSequence([machineId]);
      },
      stopMachine: (machineId) => {
        if (!isController) {
          return;
        }

        providerRef.current.stopMachine(machineId);
        clearMachineTimers(machineId);
        updateState((current) => {
          const machines = current.machines.map((machine) =>
            machine.machineId === machineId && isStoppableMachine(machine)
              ? resetMachineForAssignmentMode(
                  machine,
                  current.participantAssignmentMode,
                  machine.challengeConfig,
                )
              : machine,
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      resetMachine: (machineId) => {
        if (!isController) {
          return;
        }

        providerRef.current.stopMachine(machineId);
        clearMachineTimers(machineId);
        updateState((current) => {
          const machines = current.machines.map((machine) =>
            machine.machineId === machineId
              ? resetMachineForAssignmentMode(
                  machine,
                  current.participantAssignmentMode,
                  machine.challengeConfig,
                )
              : machine,
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      startSelected: () => {
        if (!isController) {
          return;
        }

        if (stateRef.current.participantAssignmentMode === "auto") {
          return;
        }

        const machineIds = stateRef.current.machines
          .filter(
            (machine) =>
              machine.raceSelected &&
              canStartMachine(
                machine,
                stateRef.current.participantAssignmentMode,
              ),
          )
          .map((machine) => machine.machineId);
        startSequence(machineIds);
      },
      stopSelected: () => {
        if (!isController) {
          return;
        }

        const machineIds = stateRef.current.machines
          .filter((machine) => machine.raceSelected && isStoppableMachine(machine))
          .map((machine) => machine.machineId);

        if (machineIds.length === 0) {
          return;
        }

        machineIds.forEach((machineId) => {
          providerRef.current.stopMachine(machineId);
          clearMachineTimers(machineId);
        });

        const targetIds = new Set(machineIds);

        updateState((current) => {
          const machines = current.machines.map((machine) =>
            targetIds.has(machine.machineId) && isStoppableMachine(machine)
              ? resetMachineForAssignmentMode(
                  machine,
                  current.participantAssignmentMode,
                  machine.challengeConfig,
                )
              : machine,
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      resetSelected: () => {
        if (!isController) {
          return;
        }

        const machineIds = stateRef.current.machines
          .filter((machine) => machine.raceSelected)
          .map((machine) => machine.machineId);

        if (machineIds.length === 0) {
          return;
        }

        machineIds.forEach((machineId) => {
          providerRef.current.stopMachine(machineId);
          clearMachineTimers(machineId);
        });

        const targetIds = new Set(machineIds);

        updateState((current) => {
          const machines = current.machines.map((machine) =>
            targetIds.has(machine.machineId)
              ? resetMachineForAssignmentMode(
                  machine,
                  current.participantAssignmentMode,
                  machine.challengeConfig,
                )
              : machine,
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      stopAll: () => {
        if (!isController) {
          return;
        }

        providerRef.current.stopAll();
        clearAllTimers();
        updateState((current) => {
          const machines = current.machines.map((machine) =>
            isStoppableMachine(machine)
              ? resetMachineForAssignmentMode(
                  machine,
                  current.participantAssignmentMode,
                  machine.challengeConfig,
                )
              : machine,
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      resetAll: () => {
        if (!isController) {
          return;
        }

        providerRef.current.stopAll();
        clearAllTimers();
        updateState((current) => {
          const machines = current.machines.map((machine) =>
            resetMachineForAssignmentMode(
              createMachine(machine.machineId, machine.challengeConfig),
              current.participantAssignmentMode,
              machine.challengeConfig,
            ),
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(current.records, machines)
                : current.nextParticipantNumber,
            machines,
          };
        });
      },
      resetOperationData: () => {
        if (!isController) {
          return;
        }

        providerRef.current.stopAll();
        clearAllTimers();
        updateState((current) => {
          const records: ControlState["records"] = [];
          const machines = current.machines.map((machine) =>
            resetMachineForAssignmentMode(
              createMachine(machine.machineId, machine.challengeConfig),
              current.participantAssignmentMode,
              machine.challengeConfig,
            ),
          );

          return {
            ...current,
            nextParticipantNumber:
              current.participantAssignmentMode === "auto"
                ? getNextAutoParticipantNumber(records, machines)
                : 1,
            records,
            machines,
          };
        });
      },
    }),
    [
      clearAllTimers,
      clearMachineTimers,
      currentRanks,
      isController,
      markMachineSensorError,
      rankedRecords,
      startSequence,
      state,
      updateState,
    ],
  );

  if (!hasMounted) {
    return null;
  }

  return (
    <ControlStoreContext.Provider value={value}>
      {children}
    </ControlStoreContext.Provider>
  );
}

export function useControlStore() {
  const value = useContext(ControlStoreContext);

  if (!value) {
    throw new Error("useControlStore must be used inside ControlStoreProvider");
  }

  return value;
}
