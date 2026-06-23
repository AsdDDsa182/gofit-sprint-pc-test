import { ChallengeConfig, MachineState, SensorSample } from "../types";

export type SensorFinishReason = "completed" | "stopped";

export type SensorRunContext = {
  machine: MachineState;
  config: ChallengeConfig;
  onSample: (sample: SensorSample) => void;
  onFinish: (sample: SensorSample, reason: SensorFinishReason) => void;
  onError: (message: string) => void;
};

export type SensorMovementWatchContext = {
  machine: MachineState;
  config: ChallengeConfig;
  onSample: (sample: SensorSample) => void;
  onError?: (message: string) => void;
};

export interface SensorProvider {
  prepareMachine(machine: MachineState): Promise<void>;
  startMachine(context: SensorRunContext): void;
  watchMovement(context: SensorMovementWatchContext): void;
  stopMachine(machineId: number): void;
  stopMovementWatch(machineId: number): void;
  isMachineRunning(machineId: number): boolean;
  isMovementWatchActive(machineId: number): boolean;
  stopAll(): void;
}
