import { ChallengeConfig, MachineState, SensorSample } from "../types";
import { createDistanceAccumulator } from "./distance-accumulator";
import {
  SensorMovementWatchContext,
  SensorProvider,
  SensorRunContext,
  SensorFinishReason,
} from "./sensor-provider";
import type {
  RunnSensorConnectOptions,
  RunnSensorDevice,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
} from "./types";
import { createWebBluetoothRunnSensorProvider } from "./web-bluetooth-runn-provider";

const RUN_TICK_MS = 100;
const FRESH_SAMPLE_WINDOW_MS = 1000;

type DistanceAccumulator = ReturnType<typeof createDistanceAccumulator>;

type ActiveRun = {
  config: ChallengeConfig;
  accumulator: DistanceAccumulator;
  startTimestamp: number;
  intervalId: number | null;
  lastSample: SensorSample;
  isFinished: boolean;
  onSample: SensorRunContext["onSample"];
  onFinish: SensorRunContext["onFinish"];
  onError: SensorRunContext["onError"];
};

type MovementWatch = {
  config: ChallengeConfig;
  accumulator: DistanceAccumulator;
  onSample: SensorMovementWatchContext["onSample"];
  onError?: SensorMovementWatchContext["onError"];
};

type MachineSession = {
  provider: RunnSensorProvider;
  latestSnapshot: RunnSensorSnapshot;
  unsubscribe: (() => void) | null;
  connectionPromise: Promise<void> | null;
  run: ActiveRun | null;
  movementWatch: MovementWatch | null;
};

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isConnected(snapshot: RunnSensorSnapshot) {
  return (
    (snapshot.status === "connected" ||
      snapshot.status === "receiving" ||
      snapshot.status === "ready") &&
    snapshot.connectedDevice !== null
  );
}

function isUsableSample(sample: RunnSensorSample | null): sample is RunnSensorSample {
  return (
    sample !== null &&
    Number.isFinite(sample.speedKph) &&
    Number.isFinite(sample.speedMps) &&
    Number.isFinite(sample.timestamp)
  );
}

function getConnectOptions(
  machine: MachineState,
  allowPrompt: boolean,
): RunnSensorConnectOptions | undefined {
  const sensorId = machine.sensorId?.trim();

  if (!sensorId) {
    return allowPrompt ? undefined : { allowPrompt: false };
  }

  return {
    deviceId: sensorId,
    deviceName: sensorId,
    allowPrompt,
  };
}

function getSampleSpeed(sample: RunnSensorSample | null, now: number) {
  if (!isUsableSample(sample) || now - sample.timestamp > FRESH_SAMPLE_WINDOW_MS) {
    return 0;
  }

  return sample.speedKph;
}

function getSensorFields(snapshot: RunnSensorSnapshot) {
  const device = snapshot.connectedDevice;
  const sensorName = device?.name?.trim() || device?.deviceId || null;

  return {
    sensorId: device?.deviceId ?? sensorName,
    sensorName,
  };
}

function getRemainingTime(config: ChallengeConfig, elapsedTime: number) {
  return Math.max(0, config.targetTime - elapsedTime);
}

export class RunnBleSensorProvider implements SensorProvider {
  private sessions = new Map<number, MachineSession>();

  async selectMachineSensor(machineId: number): Promise<RunnSensorDevice> {
    const session = this.getSession(machineId);

    this.stopMachine(machineId);
    session.provider.disconnect();
    await session.provider.scan();

    const snapshot = session.provider.getSnapshot();

    if (snapshot.status === "error") {
      throw new Error(snapshot.errorMessage ?? "러닝 센서 검색에 실패했습니다.");
    }

    const device = snapshot.discoveredDevices[0];

    if (!device) {
      throw new Error("선택된 러닝 센서가 없습니다.");
    }

    return device;
  }

  async prepareMachine(machine: MachineState) {
    const session = this.getSession(machine.machineId);
    await this.ensureConnected(session, machine, true);
  }

  async reconnectMachine(machine: MachineState) {
    const session = this.getSession(machine.machineId);
    await this.ensureConnected(session, machine, false);
  }

  startMachine(context: SensorRunContext) {
    const machineId = context.machine.machineId;
    this.stopMachine(machineId);

    const session = this.getSession(machineId);
    const initialElapsedTime = Math.max(0, context.machine.elapsedTime);
    const initialDistance = Math.max(0, context.machine.distance);
    const startTimestamp = performance.now() - initialElapsedTime * 1000;
    const run: ActiveRun = {
      config: context.config,
      accumulator: createDistanceAccumulator(initialDistance, startTimestamp),
      startTimestamp,
      intervalId: null,
      lastSample: {
        distance: initialDistance,
        speed: 0,
        elapsedTime: initialElapsedTime,
        remainingTime: getRemainingTime(context.config, initialElapsedTime),
      },
      isFinished: false,
      onSample: context.onSample,
      onFinish: context.onFinish,
      onError: context.onError,
    };

    session.run = run;

    void this.ensureConnected(session, context.machine, true)
      .then(() => {
        if (session.run !== run || run.isFinished) {
          return;
        }

        run.intervalId = window.setInterval(
          () => this.emitRunSample(machineId),
          RUN_TICK_MS,
        );
        this.emitRunSample(machineId);
      })
      .catch((error) => {
        if (session.run !== run) {
          return;
        }

        context.onError(toErrorMessage(error));
        this.stopMachine(machineId);
      });
  }

  watchMovement(context: SensorMovementWatchContext) {
    const machineId = context.machine.machineId;
    const session = this.getSession(machineId);

    this.stopMovementWatch(machineId);

    session.movementWatch = {
      config: context.config,
      accumulator: createDistanceAccumulator(0, performance.now()),
      onSample: context.onSample,
      onError: context.onError,
    };

    if (isConnected(session.latestSnapshot)) {
      this.emitMovementSample(machineId);
      return;
    }

    if (!context.machine.sensorId) {
      return;
    }

    void this.ensureConnected(session, context.machine, false).catch((error) => {
      if (session.movementWatch) {
        context.onError?.(toErrorMessage(error));
      }
    });
  }

  stopMachine(machineId: number) {
    const session = this.sessions.get(machineId);

    if (!session?.run) {
      this.stopMovementWatch(machineId);
      return;
    }

    if (session.run.intervalId !== null) {
      window.clearInterval(session.run.intervalId);
    }

    session.run = null;
    this.stopMovementWatch(machineId);
  }

  stopMovementWatch(machineId: number) {
    const session = this.sessions.get(machineId);

    if (!session) {
      return;
    }

    session.movementWatch = null;
  }

  isMachineRunning(machineId: number) {
    return this.sessions.get(machineId)?.run != null;
  }

  isMovementWatchActive(machineId: number) {
    return this.sessions.get(machineId)?.movementWatch != null;
  }

  stopAll() {
    this.sessions.forEach((session) => {
      if (session.run?.intervalId != null) {
        window.clearInterval(session.run.intervalId);
      }

      session.unsubscribe?.();
      session.provider.disconnect();
    });
    this.sessions.clear();
  }

  private getSession(machineId: number): MachineSession {
    const existing = this.sessions.get(machineId);

    if (existing) {
      return existing;
    }

    const provider = createWebBluetoothRunnSensorProvider();
    const session: MachineSession = {
      provider,
      latestSnapshot: provider.getSnapshot(),
      unsubscribe: null,
      connectionPromise: null,
      run: null,
      movementWatch: null,
    };

    session.unsubscribe = provider.subscribe((snapshot) => {
      session.latestSnapshot = snapshot;
      this.handleSnapshot(machineId, snapshot);
    });
    this.sessions.set(machineId, session);

    return session;
  }

  private async ensureConnected(
    session: MachineSession,
    machine: MachineState,
    allowPrompt: boolean,
  ) {
    if (isConnected(session.latestSnapshot)) {
      return;
    }

    if (session.connectionPromise) {
      await session.connectionPromise;
      this.assertConnected(session.latestSnapshot);
      return;
    }

    const options = getConnectOptions(machine, allowPrompt);

    if (!allowPrompt && !options) {
      return;
    }

    session.connectionPromise = session.provider
      .connect(options)
      .finally(() => {
        session.connectionPromise = null;
      });

    await session.connectionPromise;
    this.assertConnected(session.provider.getSnapshot());
  }

  private assertConnected(snapshot: RunnSensorSnapshot) {
    if (snapshot.status === "error") {
      throw new Error(snapshot.errorMessage ?? "러닝 센서 연결에 실패했습니다.");
    }

    if (!isConnected(snapshot)) {
      throw new Error("러닝 센서가 연결되지 않았습니다.");
    }
  }

  private handleSnapshot(machineId: number, snapshot: RunnSensorSnapshot) {
    const session = this.sessions.get(machineId);

    if (!session) {
      return;
    }

    if (snapshot.status === "error") {
      const message = snapshot.errorMessage ?? "러닝 센서 수신 오류입니다.";
      session.run?.onError(message);
      session.movementWatch?.onError?.(message);
      return;
    }

    if (!isUsableSample(snapshot.sample)) {
      return;
    }

    if (session.movementWatch) {
      this.emitMovementSample(machineId);
    }

    if (session.run) {
      this.emitRunSample(machineId);
    }
  }

  private emitMovementSample(machineId: number) {
    const session = this.sessions.get(machineId);
    const watch = session?.movementWatch;

    if (!session || !watch) {
      return;
    }

    const snapshot = session.latestSnapshot;
    const now = performance.now();
    const distance = isUsableSample(snapshot.sample)
      ? watch.accumulator.update(snapshot.sample)
      : watch.accumulator.getDistance();

    watch.onSample({
      distance,
      speed: getSampleSpeed(snapshot.sample, now),
      elapsedTime: 0,
      remainingTime: watch.config.targetTime,
      ...getSensorFields(snapshot),
    });
  }

  private emitRunSample(machineId: number) {
    const session = this.sessions.get(machineId);
    const run = session?.run;

    if (!session || !run || run.isFinished) {
      return;
    }

    const snapshot = session.latestSnapshot;
    const now = performance.now();
    const elapsedTime = Math.max(0, (now - run.startTimestamp) / 1000);
    const distance = isUsableSample(snapshot.sample)
      ? run.accumulator.update(snapshot.sample)
      : run.accumulator.getDistance();
    const sample: SensorSample = {
      distance,
      speed: getSampleSpeed(snapshot.sample, now),
      elapsedTime,
      remainingTime: getRemainingTime(run.config, elapsedTime),
      ...getSensorFields(snapshot),
    };

    if (
      run.config.challengeType === "distance" &&
      distance >= run.config.targetDistance
    ) {
      this.finishMachine(machineId, {
        ...sample,
        distance: run.config.targetDistance,
      });
      return;
    }

    if (
      run.config.challengeType === "time" &&
      elapsedTime >= run.config.targetTime
    ) {
      this.finishMachine(machineId, {
        ...sample,
        elapsedTime: run.config.targetTime,
        remainingTime: 0,
      });
      return;
    }

    run.lastSample = sample;
    run.onSample(sample);
  }

  private finishMachine(
    machineId: number,
    sample: SensorSample,
    reason: SensorFinishReason = "completed",
  ) {
    const session = this.sessions.get(machineId);
    const run = session?.run;

    if (!session || !run || run.isFinished) {
      return;
    }

    run.isFinished = true;

    if (run.intervalId !== null) {
      window.clearInterval(run.intervalId);
    }

    session.run = null;
    run.lastSample = sample;
    run.onSample(sample);
    run.onFinish(sample, reason);
  }
}
