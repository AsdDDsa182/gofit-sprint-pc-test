"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { Clock, Crown, Flag, Settings, SportShoe, Timer, X } from "lucide-react";
import {
  ChallengeRecord,
  ChallengeConfig,
  ChallengeType,
  DISTANCE_OPTIONS,
  GameStage,
  MachineSession,
  RankedChallengeRecord,
  TIME_OPTIONS,
  createChallengeRecord,
  createInitialSession,
  formatMeters,
  formatSeconds,
  matchesChallengeRecord,
  normalizeChallengeRecord,
  rankChallengeRecords,
} from "@/lib/challenge";
import { createDistanceAccumulator } from "@/lib/sensors/distance-accumulator";
import { createDefaultRunnSensorProvider } from "@/lib/sensors/runn-provider";
import type {
  RunnSensorDevice,
  RunnSensorProvider,
  RunnSensorSample,
  RunnSensorSnapshot,
} from "@/lib/sensors/types";

const COPY = {
  settings: "\uc124\uc815",
  currentRanking: "\ud604\uc7ac \ub7ad\ud0b9\ubcf4\uae30",
  closeRanking: "\ub7ad\ud0b9 \ub2eb\uae30",
  currentRankingTitle: "CURRENT RANKING",
  rankingScope: "\ud604\uc7ac \ucc4c\ub9b0\uc9c0 \uae30\uc900",
  nickname: "\ub2c9\ub124\uc784",
  start: "\uc900\ube44\ud558\uae30",
  namePlaceholder: "\ucc38\uac00\uc790\uba85\uc744 \uc785\ub825\ud574\uc8fc\uc138\uc694",
  save: "\uc800\uc7a5",
  selected: "\uc120\ud0dd\ub428 ",
  challengeType: "\ucc4c\ub9b0\uc9c0 \ud0c0\uc785",
  distanceChallenge: "\uac70\ub9ac \ucc4c\ub9b0\uc9c0",
  timeChallenge: "\uc2dc\uac04 \ucc4c\ub9b0\uc9c0",
  distanceOptions: "\uac70\ub9ac \ucc4c\ub9b0\uc9c0 \uc635\uc158",
  timeOptions: "\uc2dc\uac04 \ucc4c\ub9b0\uc9c0 \uc635\uc158",
  customInput: "\uc9c1\uc811 \uc785\ub825",
  customDistance: "\uac70\ub9ac \uc9c1\uc811 \uc785\ub825",
  customTime: "\uc2dc\uac04 \uc9c1\uc811 \uc785\ub825",
  currentDistance: "\ud604\uc7ac \uac70\ub9ac",
  target: "\ubaa9\ud45c",
  elapsedTime: "\uacbd\uacfc \uc2dc\uac04",
  remainingTime: "\ub0a8\uc740 \uc2dc\uac04",
  finalRecord: "\ucd5c\uc885 \uae30\ub85d",
  challenge: "\ucc4c\ub9b0\uc9c0",
  completedDistance: "\uc644\uc8fc \uac70\ub9ac",
  endedDistance: "\uc885\ub8cc \uac70\ub9ac",
  record: "\uae30\ub85d",
  complete: "\uc644\ub8cc",
  endChallenge: "\ucc4c\ub9b0\uc9c0 \uc885\ub8cc",
  currentRank: "\ud604\uc7ac \uc21c\uc704",
  rankSuffix: "\uc704",
  topTwentyRanking: "TOP 20 RANKING",
  settingsTitle: "\uc124\uc815 \ud654\uba74",
  challengeSettings: "\ucc4c\ub9b0\uc9c0 \uc124\uc815",
  idleScreenSettings: "\ub300\uae30\ud654\uba74 \uc124\uc815",
  challengeScreenSettings: "\ucc4c\ub9b0\uc9c0 \ud654\uba74 \uc124\uc815",
  sensorConnectionSettings: "\uc13c\uc11c \uc5f0\uacb0",
  idleMediaSettings: "\ub300\uae30\ud654\uba74 \ubbf8\ub514\uc5b4",
  challengeMediaSettings: "\ucc4c\ub9b0\uc9c0 \ubc30\uacbd \ubbf8\ub514\uc5b4",
  mediaFile: "\ubbf8\ub514\uc5b4 \ud30c\uc77c",
  selectMedia: "\uc0ac\uc9c4/\uc601\uc0c1 \uc120\ud0dd",
  remove: "\uc0ad\uc81c",
  idleScreenUse: "\ub300\uae30\ud654\uba74 \uc0ac\uc6a9",
  challengeMediaUse: "\ucc4c\ub9b0\uc9c0 \ubc30\uacbd \uc0ac\uc6a9",
  hideMetricUntilWarning: "\uacbd\uace0 \uad6c\uac04 \uc804\uae4c\uc9c0 \uc22b\uc790 \uc228\uae30\uae30",
  hideMetricUntilWarningHint:
    "\uc2dc\uac04 \ucc4c\ub9b0\uc9c0\ub294 10\ucd08, \uac70\ub9ac \ucc4c\ub9b0\uc9c0\ub294 10m \ub0a8\uc744 \ub54c\ubd80\ud130\ub9cc \uae30\ub85d\uc744 \ubcf4\uc5ec\uc90d\ub2c8\ub2e4.",
  noMediaSelected: "\uc120\ud0dd\ub41c \ubbf8\ub514\uc5b4\uac00 \uc5c6\uc2b5\ub2c8\ub2e4",
  localMediaHint:
    "\ud0dc\ube14\ub9bf \ub610\ub294 PC\uc5d0 \uc800\uc7a5\ub41c \uc0ac\uc9c4\uc774\ub098 \uc601\uc0c1\uc744 \uc120\ud0dd\ud569\ub2c8\ub2e4.",
  idleTouchPrompt: "\ud654\uba74\uc744 \ud130\uce58\ud574\uc8fc\uc138\uc694",
  rankingReset: "\ub7ad\ud0b9 \ucd08\uae30\ud654",
  resetSettings: "\ucd08\uae30\ud654",
  resetSettingsTitle: "\uc124\uc815 \ucd08\uae30\ud654",
  resetSettingsWarning:
    "\ub4f1\ub85d\ub41c \ubbf8\ub514\uc5b4, \ucc4c\ub9b0\uc9c0 \uc124\uc815, \ub7ad\ud0b9 \uae30\ub85d\uc744 \ucd08\uae30 \uc0c1\ud0dc\ub85c \ub3cc\ub9bd\ub2c8\ub2e4. \uc9c4\ud589\ud558\uc2dc\uaca0\uc2b5\ub2c8\uae4c?",
  resetSettingsDetail:
    "\uae30\ubcf8\uac12\uc740 \uc2dc\uac04 \ucc4c\ub9b0\uc9c0 30\ucd08, \uac70\ub9ac \ucc4c\ub9b0\uc9c0 100m\uc785\ub2c8\ub2e4.",
  change: "\ubcc0\uacbd\ud558\uae30",
  cancel: "\ucde8\uc18c",
  closeSettings: "\uc124\uc815 \ub2eb\uae30",
  saveSettings: "\uc800\uc7a5\ud558\uae30",
  rankingResetWarning:
    "\ucc4c\ub9b0\uc9c0 \uc720\ud615, \uc2dc\uac04, \uac70\ub9ac \uae30\uc900\uc774 \ubc14\ub00c\uba74 \uc804\uccb4 \ub7ad\ud0b9 \uae30\ub85d\uc774 \ucd08\uae30\ud654\ub429\ub2c8\ub2e4. \ubcc0\uacbd\ud558\uc2dc\uaca0\uc2b5\ub2c8\uae4c?",
  rankingResetDetail:
    "\uae30\uc874 \uc21c\uc704\ub97c \uc720\uc9c0\ud558\ub824\uba74 \ucde8\uc18c\ub97c \uc120\ud0dd\ud558\uc138\uc694.",
  warmupTitle: "\uc6cc\ubc0d\uc5c5\uc744 \uc2dc\uc791\ud574\uc8fc\uc138\uc694!",
  sensorChecking: "\uc13c\uc11c \uac10\uc9c0\uc911",
  sensorDetected: "\uc13c\uc11c \uac10\uc9c0\uc644\ub8cc",
  returningHome: "\uba54\uc778 \ud654\uba74\uc73c\ub85c \ub3cc\uc544\uac00\ub294\uc911...",
  loading: "LOADING",
  runnSensorConnecting: "\ub7ec\ub2dd \uc13c\uc11c \uc5f0\uacb0\uc911",
  runnSensorScanning: "\ub7ec\ub2dd \uc13c\uc11c \uac80\uc0c9\uc911",
  runnSensorConnected: "\ub7ec\ub2dd \uc13c\uc11c \uc2e0\ud638 \ub300\uae30\uc911",
  runnSensorReceiving: "\ub7ec\ub2dd \uc13c\uc11c \uac10\uc9c0\uc644\ub8cc",
  runnSensorError: "\ub7ec\ub2dd \uc13c\uc11c \uc5f0\uacb0 \uc624\ub958",
  sensorStatus: "\uc5f0\uacb0 \uc0c1\ud0dc",
  sensorDevice: "\uc5f0\uacb0 \uae30\uae30",
  sensorLastSignal: "\ub9c8\uc9c0\ub9c9 \uc218\uc2e0",
  sensorSpeed: "\uc18d\ub3c4",
  sensorCadence: "\ucf00\uc774\ub358\uc2a4",
  sensorDiscoveredDevices: "\ubc1c\uacac\ub41c \uae30\uae30",
  sensorNoDevice: "\uc5f0\uacb0\ub41c \uc13c\uc11c\uac00 \uc5c6\uc2b5\ub2c8\ub2e4",
  sensorNoSignal: "\uc218\uc2e0\ub41c \uc2e0\ud638\uac00 \uc5c6\uc2b5\ub2c8\ub2e4",
  sensorScan: "\ub7ec\ub2dd \uc13c\uc11c \uac80\uc0c9",
  sensorSelect: "\uc774 \uc13c\uc11c\ub85c \uace0\uc815",
  sensorDeviceConnecting: "\uc5f0\uacb0\uc911...",
  sensorDeviceConnected: "\uc5f0\uacb0\ub428",
  sensorDeviceDisconnecting: "\ud574\uc81c\uc911...",
  sensorSearchLoading: "\uc13c\uc11c \uac80\uc0c9\uc911...",
  sensorSearchEmpty: "\ubc1c\uacac\ub41c \ub7ec\ub2dd \uc13c\uc11c\uac00 \uc5c6\uc2b5\ub2c8\ub2e4",
  sensorSearchAgain: "\ub2e4\uc2dc \uac80\uc0c9",
} as const;

const SECOND_SUFFIX = "\ucd08";
const DEFAULT_TARGET_TIME = 30;
const DEFAULT_TARGET_DISTANCE = 100;
const RESULT_AUTO_RETURN_SECONDS = 20;
const RANKING_STORAGE_KEY = "gofit-sprint.records.v1";
const SENSOR_SETTINGS_STORAGE_KEY = "gofit-sprint.sensor.v1";
const RANKING_STORAGE_LIMIT = 200;
const VISIBLE_RANKING_LIMIT = 20;
const CURRENT_RANKING_LIMIT = 200;
const RANKING_ROW_ANIMATION_LIMIT = 8;
const IDLE_SCREEN_TIMEOUT_MS = 30000;
const SENSOR_DETECTED_CONFIRMATION_MS = 4000;
const READY_HOLD_MS = 4000;
const APP_BOOT_MIN_MS = 600;
const APP_BOOT_MAX_MS = 2200;
const FONT_BOOT_TIMEOUT_MS = 1800;
const LOGO_SRC = "/brand/gofit-sprint-logo.png";
const LOGO_ALT = "GOFIT SPRINT";
const DISPLAY_DISTANCE_BASE_FOLLOW_SPEED_MPS = 1.2;
const DISPLAY_DISTANCE_GAP_FOLLOW_FACTOR = 2.4;
const DISPLAY_DISTANCE_MAX_FOLLOW_SPEED_MPS = 18;

function blurInputOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== "Enter") {
    return;
  }

  event.preventDefault();
  event.currentTarget.blur();
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function advanceDisplayDistance(
  currentDistance: number,
  targetDistance: number,
  deltaSeconds: number,
  speedMps: number,
) {
  const current = Math.max(0, currentDistance);
  const target = Math.max(0, targetDistance);

  if (target <= current || speedMps <= 0 || deltaSeconds <= 0) {
    return current;
  }

  const gap = target - current;
  const followSpeed = Math.min(
    DISPLAY_DISTANCE_MAX_FOLLOW_SPEED_MPS,
    Math.max(
      Math.max(0, speedMps),
      DISPLAY_DISTANCE_BASE_FOLLOW_SPEED_MPS +
        gap * DISPLAY_DISTANCE_GAP_FOLLOW_FACTOR,
    ),
  );
  const next = Math.min(target, current + followSpeed * deltaSeconds);
  const currentMeter = Math.floor(current);
  const nextMeter = Math.floor(next);

  if (nextMeter > currentMeter + 1) {
    return Math.min(target, currentMeter + 1 + 0.001);
  }

  return next;
}

function preloadBrandLogo(timeoutMs = 1500) {
  return new Promise<void>((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }

    const image = new window.Image();
    let isSettled = false;

    const finish = () => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      resolve();
    };

    const timeout = window.setTimeout(finish, timeoutMs);
    const finishWithCleanup = () => {
      window.clearTimeout(timeout);
      finish();
    };

    image.decoding = "sync";
    image.onload = finishWithCleanup;
    image.onerror = finishWithCleanup;
    image.src = LOGO_SRC;

    if (image.complete) {
      finishWithCleanup();
    }
  });
}

function waitForFonts(timeoutMs = FONT_BOOT_TIMEOUT_MS) {
  return new Promise<void>((resolve) => {
    if (typeof document === "undefined") {
      resolve();
      return;
    }

    if (!document.fonts) {
      resolve();
      return;
    }

    let isSettled = false;

    const finish = () => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      resolve();
    };

    const timeout = window.setTimeout(finish, timeoutMs);
    const requestedFontLoads = [
      document.fonts.load(
        "900 1rem Orbitron",
        "GOFIT SPRINT READY GO FINISH YOUR SCORE TOP 5 RANKING 0123456789.0m",
      ),
      document.fonts.load(
        "800 1rem Orbitron",
        "GOFIT SPRINT READY GO FINISH YOUR SCORE TOP 5 RANKING 0123456789.0m",
      ),
      document.fonts.load(
        "700 1rem Orbitron",
        "GOFIT SPRINT READY GO FINISH YOUR SCORE TOP 5 RANKING 0123456789.0m",
      ),
      document.fonts.load(
        "900 1rem Pretendard",
        "\ucc38\uac00\uc790\uba85\uc744 \uc785\ub825\ud574\uc8fc\uc138\uc694 \uc900\ube44\ud558\uae30 \uc124\uc815 \ud604\uc7ac \uc21c\uc704 \ucd5c\uc885 \uae30\ub85d",
      ),
      document.fonts.load(
        "700 1rem Pretendard",
        "\ucc38\uac00\uc790\uba85\uc744 \uc785\ub825\ud574\uc8fc\uc138\uc694 \uc900\ube44\ud558\uae30 \uc124\uc815 \ud604\uc7ac \uc21c\uc704 \ucd5c\uc885 \uae30\ub85d",
      ),
    ];

    Promise.all([...requestedFontLoads, document.fonts.ready])
      .then(() => {
        window.clearTimeout(timeout);
        finish();
      })
      .catch(() => {
        window.clearTimeout(timeout);
        finish();
      });
  });
}

const DEFAULT_CONFIG: ChallengeConfig = {
  challengeType: "time",
  targetTime: DEFAULT_TARGET_TIME,
  targetDistance: null,
};

type RankingSnapshot = {
  currentRank: number | null;
  currentRecordCreatedAt: string | null;
  topRecords: RankedChallengeRecord[];
};

type ReadySensorState =
  | "idle"
  | "connecting"
  | "connected"
  | "receiving"
  | "ready"
  | "error";
type SettingsCategory = "challenge" | "idle" | "challengeScreen" | "sensor";
type PendingSettingsChange =
  | {
      kind: "type";
      challengeType: ChallengeType;
    }
  | {
      kind: "timePreset";
      value: string;
    }
  | {
      kind: "distancePreset";
      value: string;
    }
  | {
      kind: "save";
      config: ChallengeConfig;
    }
  | {
      kind: "reset";
    };

type LocalMediaState = {
  fileName: string;
  fileSize: number;
  fileType: string;
  mediaType: "image" | "video";
  url: string;
};

type PreferredRunnSensor = {
  deviceId: string;
  name: string | null;
  selectedAt: string;
};

const INITIAL_SENSOR_SNAPSHOT: RunnSensorSnapshot = {
  status: "idle",
  sample: null,
  discoveredDevices: [],
  connectedDevice: null,
  errorMessage: null,
};

function hasValidRunnSample(
  snapshot: RunnSensorSnapshot,
): snapshot is RunnSensorSnapshot & { sample: RunnSensorSample } {
  return (
    snapshot.sample !== null &&
    Number.isFinite(snapshot.sample.speedMps) &&
    snapshot.sample.speedMps >= 0 &&
    (snapshot.sample.speedTimestamp !== null ||
      snapshot.sample.distanceTimestamp !== null)
  );
}

function toReadySensorState(snapshot: RunnSensorSnapshot): ReadySensorState {
  if (snapshot.status === "error") {
    return "error";
  }

  if (hasValidRunnSample(snapshot)) {
    return "receiving";
  }

  if (snapshot.status === "connected") {
    return "connected";
  }

  if (snapshot.status === "connecting" || snapshot.status === "scanning") {
    return "connecting";
  }

  return "idle";
}

function isRunnSensorConnected(snapshot: RunnSensorSnapshot) {
  return (
    snapshot.connectedDevice !== null &&
    (snapshot.status === "connected" ||
      snapshot.status === "receiving" ||
      snapshot.status === "ready")
  );
}

function formatSensorStatus(snapshot: RunnSensorSnapshot) {
  if (snapshot.status === "scanning") {
    return COPY.runnSensorScanning;
  }

  if (snapshot.status === "connecting") {
    return COPY.runnSensorConnecting;
  }

  if (snapshot.status === "connected") {
    return COPY.runnSensorConnected;
  }

  if (snapshot.status === "receiving" || snapshot.status === "ready") {
    return COPY.runnSensorReceiving;
  }

  if (snapshot.status === "error") {
    return COPY.runnSensorError;
  }

  return COPY.sensorNoDevice;
}

function formatSensorDeviceName(snapshot: RunnSensorSnapshot) {
  const device = snapshot.connectedDevice;

  if (!device) {
    return COPY.sensorNoDevice;
  }

  return device.name ? `${device.name} (${device.deviceId})` : device.deviceId;
}

function formatSensorSignalAge(sample: RunnSensorSample | null) {
  if (!sample) {
    return COPY.sensorNoSignal;
  }

  const ageSeconds = Math.max(0, (performance.now() - sample.timestamp) / 1000);

  if (ageSeconds < 1) {
    return "\ubc29\uae08 \uc218\uc2e0";
  }

  return `${ageSeconds.toFixed(1)}${SECOND_SUFFIX} \uc804`;
}

function formatSensorSpeed(sample: RunnSensorSample | null) {
  return sample ? `${sample.speedKph.toFixed(1)} kph` : "-";
}

function formatNullableSensorValue(value: number | null | undefined, suffix: string) {
  return typeof value === "number" && Number.isFinite(value)
    ? `${value.toFixed(1)}${suffix}`
    : "-";
}

function toPreferredRunnSensor(device: RunnSensorDevice): PreferredRunnSensor {
  return {
    deviceId: device.deviceId,
    name: device.name,
    selectedAt: new Date().toISOString(),
  };
}

function isLegacyMockRunnSensor(deviceId: string, name: string | null) {
  return [deviceId, name]
    .filter((value): value is string => typeof value === "string")
    .some((value) => value.toLowerCase().includes("mock"));
}

function getSensorDialogDevices(snapshot: RunnSensorSnapshot) {
  const devices: RunnSensorDevice[] = [];
  const addDevice = (device: RunnSensorDevice | null) => {
    if (!device) {
      return;
    }

    if (devices.some((knownDevice) => knownDevice.deviceId === device.deviceId)) {
      return;
    }

    devices.push(device);
  };

  addDevice(snapshot.connectedDevice);
  snapshot.discoveredDevices.forEach(addDevice);

  return devices;
}

function toPositiveNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function formatRunningSeconds(value: number) {
  return Math.max(0, value).toFixed(1);
}

function getIntegerDigitCount(value: number, minimumDigits = 1) {
  return Math.max(
    minimumDigits,
    String(Math.max(0, Math.ceil(value))).length,
  );
}

function createDraftConfig(
  challengeType: ChallengeType,
  draftTimePreset: string,
  draftDistancePreset: string,
  customDraftTime: string,
  customDraftDistance: string,
): ChallengeConfig {
  if (challengeType === "time") {
    return {
      challengeType: "time",
      targetTime: toPositiveNumber(
        customDraftTime.trim() || draftTimePreset,
        DEFAULT_TARGET_TIME,
      ),
      targetDistance: null,
    };
  }

  return {
    challengeType: "distance",
    targetTime: null,
    targetDistance: toPositiveNumber(
      customDraftDistance.trim() || draftDistancePreset,
      DEFAULT_TARGET_DISTANCE,
    ),
  };
}

function hasRankingScopeChanged(
  currentConfig: ChallengeConfig,
  nextConfig: ChallengeConfig,
) {
  return (
    currentConfig.challengeType !== nextConfig.challengeType ||
    currentConfig.targetTime !== nextConfig.targetTime ||
    currentConfig.targetDistance !== nextConfig.targetDistance
  );
}

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function readRankingRecords() {
  if (typeof window === "undefined") {
    return [];
  }

  const rawRecords = window.localStorage.getItem(RANKING_STORAGE_KEY);

  if (!rawRecords) {
    return [];
  }

  try {
    const parsedRecords: unknown = JSON.parse(rawRecords);

    if (!Array.isArray(parsedRecords)) {
      return [];
    }

    return parsedRecords
      .map(normalizeChallengeRecord)
      .filter((record): record is ChallengeRecord => record !== null);
  } catch {
    return [];
  }
}

function writeRankingRecords(records: ChallengeRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(records));
}

function readPreferredRunnSensor(): PreferredRunnSensor | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(SENSOR_SETTINGS_STORAGE_KEY);

    if (!rawValue) {
      return null;
    }

    const parsed = JSON.parse(rawValue) as Partial<PreferredRunnSensor>;

    if (typeof parsed.deviceId !== "string") {
      return null;
    }

    const name = typeof parsed.name === "string" ? parsed.name : null;

    if (isLegacyMockRunnSensor(parsed.deviceId, name)) {
      window.localStorage.removeItem(SENSOR_SETTINGS_STORAGE_KEY);
      return null;
    }

    return {
      deviceId: parsed.deviceId,
      name,
      selectedAt:
        typeof parsed.selectedAt === "string"
          ? parsed.selectedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writePreferredRunnSensor(sensor: PreferredRunnSensor | null) {
  if (typeof window === "undefined") {
    return;
  }

  if (!sensor) {
    window.localStorage.removeItem(SENSOR_SETTINGS_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(SENSOR_SETTINGS_STORAGE_KEY, JSON.stringify(sensor));
}

function toStoredRecord(record: ChallengeRecord): ChallengeRecord {
  return {
    machineId: record.machineId,
    participant: record.participant,
    distance: record.distance,
    elapsedTime: record.elapsedTime,
    challengeType: record.challengeType,
    targetTime: record.targetTime,
    targetDistance: record.targetDistance,
    createdAt: record.createdAt,
  };
}

function saveChallengeRecord(session: MachineSession): RankingSnapshot {
  const record = createChallengeRecord(session);
  const existingRecords = readRankingRecords();
  const rankedRecords = rankChallengeRecords([...existingRecords, record], record);
  const currentRank =
    rankedRecords.find(
      (rankedRecord) => rankedRecord.createdAt === record.createdAt,
    )?.rank ?? null;
  const recordsFromOtherChallenges = existingRecords.filter(
    (existingRecord) => !matchesChallengeRecord(existingRecord, record),
  );

  writeRankingRecords(
    [
      ...recordsFromOtherChallenges,
      ...rankedRecords.slice(0, RANKING_STORAGE_LIMIT).map(toStoredRecord),
    ],
  );

  return {
    currentRank,
    currentRecordCreatedAt: record.createdAt,
    topRecords: rankedRecords.slice(0, VISIBLE_RANKING_LIMIT),
  };
}

export default function Home() {
  const [isBooting, setIsBooting] = useState(true);
  const [stage, setStage] = useState<GameStage>("setup");
  const [nickname, setNickname] = useState("");
  const [config, setConfig] = useState<ChallengeConfig>(DEFAULT_CONFIG);
  const [session, setSession] = useState<MachineSession | null>(null);
  const [displayDistance, setDisplayDistance] = useState(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCurrentRankingOpen, setIsCurrentRankingOpen] = useState(false);
  const [draftType, setDraftType] = useState<ChallengeType>(
    DEFAULT_CONFIG.challengeType,
  );
  const [draftTimePreset, setDraftTimePreset] = useState(
    String(DEFAULT_TARGET_TIME),
  );
  const [draftDistancePreset, setDraftDistancePreset] = useState(
    String(DEFAULT_TARGET_DISTANCE),
  );
  const [customDraftTime, setCustomDraftTime] = useState("");
  const [customDraftDistance, setCustomDraftDistance] = useState("");
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>("challenge");
  const [idleScreenMedia, setIdleScreenMedia] =
    useState<LocalMediaState | null>(null);
  const [isIdleScreenEnabled, setIsIdleScreenEnabled] =
    useState(false);
  const [isIdleScreenVisible, setIsIdleScreenVisible] = useState(false);
  const [challengeScreenMedia, setChallengeScreenMedia] =
    useState<LocalMediaState | null>(null);
  const [isChallengeMediaEnabled, setIsChallengeMediaEnabled] =
    useState(false);
  const [hideMetricUntilWarning, setHideMetricUntilWarning] = useState(false);
  const [pendingSettingsChange, setPendingSettingsChange] =
    useState<PendingSettingsChange | null>(null);
  const [hasConfirmedRankingReset, setHasConfirmedRankingReset] =
    useState(false);
  const [countdownValue, setCountdownValue] = useState(3);
  const [resultCountdown, setResultCountdown] = useState(
    RESULT_AUTO_RETURN_SECONDS,
  );
  const [rankingSnapshot, setRankingSnapshot] =
    useState<RankingSnapshot | null>(null);
  const [readySensorState, setReadySensorState] =
    useState<ReadySensorState>("idle");
  const [sensorSnapshot, setSensorSnapshot] = useState<RunnSensorSnapshot>(
    INITIAL_SENSOR_SNAPSHOT,
  );
  const [preferredSensor, setPreferredSensor] =
    useState<PreferredRunnSensor | null>(null);
  const [isSensorSearchOpen, setIsSensorSearchOpen] = useState(false);
  const [connectingSensorDeviceId, setConnectingSensorDeviceId] =
    useState<string | null>(null);
  const [disconnectingSensorDeviceId, setDisconnectingSensorDeviceId] =
    useState<string | null>(null);
  const [isReturningHome, setIsReturningHome] = useState(false);
  const sessionRef = useRef<MachineSession | null>(null);
  const sensorProviderRef = useRef<RunnSensorProvider | null>(null);
  const hasSavedResultRef = useRef(false);
  const isReturningHomeRef = useRef(false);
  const idleScreenMediaUrlRef = useRef<string | null>(null);
  const challengeScreenMediaUrlRef = useRef<string | null>(null);

  const trimmedNickname = nickname.trim();
  const canStart = trimmedNickname.length > 0;
  const isSetup = stage === "setup";
  const canEndChallenge =
    stage === "ready" ||
    stage === "countdown" ||
    stage === "go" ||
    stage === "running";
  const currentRankingRecords = isCurrentRankingOpen
    ? rankChallengeRecords(readRankingRecords(), config).slice(
        0,
        CURRENT_RANKING_LIMIT,
      )
    : [];

  const getSensorProvider = useCallback(() => {
    if (sensorProviderRef.current === null) {
      sensorProviderRef.current = createDefaultRunnSensorProvider();
    }

    return sensorProviderRef.current;
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function prepareInitialScreen() {
      await Promise.all([
        wait(APP_BOOT_MIN_MS),
        Promise.race([
          Promise.all([waitForFonts(), preloadBrandLogo(1000)]),
          wait(APP_BOOT_MAX_MS),
        ]),
      ]);

      if (!isCancelled) {
        setIsBooting(false);
      }
    }

    void prepareInitialScreen();

    return () => {
      isCancelled = true;
    };
  }, []);

  function startChallenge() {
    if (!canStart) {
      return;
    }

    setIsSettingsOpen(false);
    setIsCurrentRankingOpen(false);
    setRankingSnapshot(null);
    setReadySensorState("connecting");
    hasSavedResultRef.current = false;
    setDisplayDistance(0);
    setSession(createInitialSession(trimmedNickname, config));
    setStage("ready");
  }

  function scanSensors() {
    setIsSensorSearchOpen(true);
    void getSensorProvider().scan();
  }

  function closeSensorSearch() {
    setIsSensorSearchOpen(false);
  }

  async function connectSensorDevice(device: RunnSensorDevice) {
    if (connectingSensorDeviceId || disconnectingSensorDeviceId) {
      return;
    }

    const sensorProvider = getSensorProvider();
    const snapshot = sensorProvider.getSnapshot();

    if (isRunnSensorConnected(snapshot)) {
      return;
    }

    setConnectingSensorDeviceId(device.deviceId);

    try {
      await sensorProvider.connect({
        deviceId: device.deviceId,
        deviceName: device.name,
      });

      const nextSnapshot = sensorProvider.getSnapshot();

      if (
        isRunnSensorConnected(nextSnapshot) &&
        nextSnapshot.connectedDevice?.deviceId === device.deviceId
      ) {
        const nextSensor = toPreferredRunnSensor(
          nextSnapshot.connectedDevice ?? device,
        );
        setPreferredSensor(nextSensor);
        writePreferredRunnSensor(nextSensor);
      } else {
        setPreferredSensor(null);
        writePreferredRunnSensor(null);
      }
    } finally {
      setConnectingSensorDeviceId((currentDeviceId) =>
        currentDeviceId === device.deviceId ? null : currentDeviceId,
      );
    }
  }

  function disconnectSensorDevice(device: RunnSensorDevice) {
    if (disconnectingSensorDeviceId) {
      return;
    }

    setDisconnectingSensorDeviceId(device.deviceId);
    getSensorProvider().disconnect();
    setPreferredSensor(null);
    writePreferredRunnSensor(null);

    window.setTimeout(() => {
      setDisconnectingSensorDeviceId((currentDeviceId) =>
        currentDeviceId === device.deviceId ? null : currentDeviceId,
      );
    }, 300);
  }

  function handleSensorDeviceAction(device: RunnSensorDevice) {
    const snapshot = getSensorProvider().getSnapshot();

    if (
      isRunnSensorConnected(snapshot) &&
      snapshot.connectedDevice?.deviceId === device.deviceId
    ) {
      disconnectSensorDevice(device);
      return;
    }

    void connectSensorDevice(device);
  }

  function syncDraftFromConfig(nextConfig = config) {
    setDraftType(nextConfig.challengeType);
    setDraftTimePreset(String(nextConfig.targetTime ?? DEFAULT_TARGET_TIME));
    setDraftDistancePreset(
      String(nextConfig.targetDistance ?? DEFAULT_TARGET_DISTANCE),
    );
    setCustomDraftTime("");
    setCustomDraftDistance("");
  }

  function openSettings() {
    syncDraftFromConfig();
    setPendingSettingsChange(null);
    setHasConfirmedRankingReset(false);
    setIsCurrentRankingOpen(false);
    setIsSettingsOpen(true);
  }

  function saveSettings() {
    const nextConfig = createDraftConfig(
      draftType,
      draftTimePreset,
      draftDistancePreset,
      customDraftTime,
      customDraftDistance,
    );

    if (
      hasRankingScopeChanged(config, nextConfig) &&
      !hasConfirmedRankingReset
    ) {
      setPendingSettingsChange({ kind: "save", config: nextConfig });
      return;
    }

    setConfig(nextConfig);
    syncDraftFromConfig(nextConfig);
    setRankingSnapshot(null);
    setIsSettingsOpen(false);
    setHasConfirmedRankingReset(false);
  }

  function requestDraftTypeChange(nextType: ChallengeType) {
    if (nextType === draftType) {
      return;
    }

    if (hasConfirmedRankingReset) {
      setDraftType(nextType);
      setCustomDraftTime("");
      setCustomDraftDistance("");
      return;
    }

    setPendingSettingsChange({ kind: "type", challengeType: nextType });
  }

  function requestDraftTimePresetChange(value: string) {
    if (value === draftTimePreset && customDraftTime.trim() === "") {
      return;
    }

    if (
      hasRankingScopeChanged(config, {
        challengeType: "time",
        targetTime: toPositiveNumber(value, DEFAULT_TARGET_TIME),
        targetDistance: null,
      }) &&
      !hasConfirmedRankingReset
    ) {
      setPendingSettingsChange({ kind: "timePreset", value });
      return;
    }

    setDraftTimePreset(value);
    setCustomDraftTime("");
  }

  function requestDraftDistancePresetChange(value: string) {
    if (value === draftDistancePreset && customDraftDistance.trim() === "") {
      return;
    }

    if (
      hasRankingScopeChanged(config, {
        challengeType: "distance",
        targetTime: null,
        targetDistance: toPositiveNumber(value, DEFAULT_TARGET_DISTANCE),
      }) &&
      !hasConfirmedRankingReset
    ) {
      setPendingSettingsChange({ kind: "distancePreset", value });
      return;
    }

    setDraftDistancePreset(value);
    setCustomDraftDistance("");
  }

  function confirmSettingsChange() {
    if (!pendingSettingsChange) {
      return;
    }

    if (pendingSettingsChange.kind === "reset") {
      resetSettingsToDefault();
      return;
    }

    writeRankingRecords([]);
    setRankingSnapshot(null);
    setHasConfirmedRankingReset(true);

    if (pendingSettingsChange.kind === "type") {
      setDraftType(pendingSettingsChange.challengeType);
      setCustomDraftTime("");
      setCustomDraftDistance("");
      setPendingSettingsChange(null);
      return;
    }

    if (pendingSettingsChange.kind === "timePreset") {
      setDraftTimePreset(pendingSettingsChange.value);
      setCustomDraftTime("");
      setPendingSettingsChange(null);
      return;
    }

    if (pendingSettingsChange.kind === "distancePreset") {
      setDraftDistancePreset(pendingSettingsChange.value);
      setCustomDraftDistance("");
      setPendingSettingsChange(null);
      return;
    }

    setConfig(pendingSettingsChange.config);
    syncDraftFromConfig(pendingSettingsChange.config);
    setPendingSettingsChange(null);
    setIsSettingsOpen(false);
    setHasConfirmedRankingReset(false);
  }

  function cancelSettingsChange() {
    setPendingSettingsChange(null);
  }

  function closeSettings() {
    setPendingSettingsChange(null);
    setHasConfirmedRankingReset(false);
    syncDraftFromConfig();
    setIsSettingsOpen(false);
  }

  function createLocalMediaState(file: File): LocalMediaState {
    const lowerFileName = file.name.toLowerCase();
    const isImage =
      file.type.startsWith("image/") ||
      /\.(avif|gif|jpe?g|png|webp)$/.test(lowerFileName);

    return {
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || "media",
      mediaType: isImage ? "image" : "video",
      url: window.URL.createObjectURL(file),
    };
  }

  function handleIdleScreenMediaChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (idleScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(idleScreenMediaUrlRef.current);
    }

    const media = createLocalMediaState(file);
    idleScreenMediaUrlRef.current = media.url;
    setIdleScreenMedia(media);
    setIsIdleScreenEnabled(true);
    event.target.value = "";
  }

  function removeIdleScreenMedia() {
    if (idleScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(idleScreenMediaUrlRef.current);
      idleScreenMediaUrlRef.current = null;
    }

    setIdleScreenMedia(null);
    setIsIdleScreenEnabled(false);
  }

  function handleChallengeScreenMediaChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (challengeScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(challengeScreenMediaUrlRef.current);
    }

    const media = createLocalMediaState(file);
    challengeScreenMediaUrlRef.current = media.url;
    setChallengeScreenMedia(media);
    setIsChallengeMediaEnabled(true);
    event.target.value = "";
  }

  function removeChallengeScreenMedia() {
    if (challengeScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(challengeScreenMediaUrlRef.current);
      challengeScreenMediaUrlRef.current = null;
    }

    setChallengeScreenMedia(null);
    setIsChallengeMediaEnabled(false);
  }

  function resetSettingsToDefault() {
    if (idleScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(idleScreenMediaUrlRef.current);
      idleScreenMediaUrlRef.current = null;
    }

    if (challengeScreenMediaUrlRef.current) {
      window.URL.revokeObjectURL(challengeScreenMediaUrlRef.current);
      challengeScreenMediaUrlRef.current = null;
    }

    writeRankingRecords([]);
    setConfig(DEFAULT_CONFIG);
    syncDraftFromConfig(DEFAULT_CONFIG);
    setSettingsCategory("challenge");
    setIdleScreenMedia(null);
    setIsIdleScreenEnabled(false);
    setIsIdleScreenVisible(false);
    setChallengeScreenMedia(null);
    setIsChallengeMediaEnabled(false);
    setHideMetricUntilWarning(false);
    setRankingSnapshot(null);
    setPendingSettingsChange(null);
    setHasConfirmedRankingReset(false);
  }

  const resetChallenge = useCallback(() => {
    setStage("setup");
    setSession(null);
    setDisplayDistance(0);
    setNickname("");
    setCountdownValue(3);
    setResultCountdown(RESULT_AUTO_RETURN_SECONDS);
    setRankingSnapshot(null);
    setReadySensorState("idle");
    setIsCurrentRankingOpen(false);
    hasSavedResultRef.current = false;
  }, []);

  const returnToHomeWithLoading = useCallback(async () => {
    if (isReturningHomeRef.current) {
      return;
    }

    isReturningHomeRef.current = true;
    setIsReturningHome(true);

    try {
      await preloadBrandLogo();
      await wait(1000);
      resetChallenge();
      await wait(120);
    } finally {
      isReturningHomeRef.current = false;
      setIsReturningHome(false);
    }
  }, [resetChallenge]);

  function endChallenge() {
    resetChallenge();
  }

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    const sensorProvider = getSensorProvider();
    setSensorSnapshot(sensorProvider.getSnapshot());

    return sensorProvider.subscribe(setSensorSnapshot);
  }, [getSensorProvider]);

  useEffect(() => {
    setPreferredSensor(readPreferredRunnSensor());
  }, []);

  useEffect(() => {
    return () => {
      if (idleScreenMediaUrlRef.current) {
        window.URL.revokeObjectURL(idleScreenMediaUrlRef.current);
      }

      if (challengeScreenMediaUrlRef.current) {
        window.URL.revokeObjectURL(challengeScreenMediaUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const canShowIdleScreen =
      stage === "setup" &&
      !isSettingsOpen &&
      !isCurrentRankingOpen &&
      isIdleScreenEnabled;
    let idleTimer: number | null = null;

    if (!canShowIdleScreen) {
      setIsIdleScreenVisible(false);
      return;
    }

    const resetIdleTimer = () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }

      setIsIdleScreenVisible(false);
      idleTimer = window.setTimeout(() => {
        setIsIdleScreenVisible(true);
      }, IDLE_SCREEN_TIMEOUT_MS);
    };

    resetIdleTimer();
    window.addEventListener("pointerdown", resetIdleTimer);
    window.addEventListener("keydown", resetIdleTimer);

    return () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }

      window.removeEventListener("pointerdown", resetIdleTimer);
      window.removeEventListener("keydown", resetIdleTimer);
    };
  }, [stage, isSettingsOpen, isCurrentRankingOpen, isIdleScreenEnabled]);

  useEffect(() => {
    if (stage !== "ready") {
      return;
    }

    if (!preferredSensor) {
      setReadySensorState("error");
      return;
    }

    const sensorProvider = getSensorProvider();
    let readyTimer: number | null = null;
    let countdownTimer: number | null = null;
    let hasReachedReady = false;
    const clearReadyTimers = () => {
      if (readyTimer !== null) {
        window.clearTimeout(readyTimer);
        readyTimer = null;
      }

      if (countdownTimer !== null) {
        window.clearTimeout(countdownTimer);
        countdownTimer = null;
      }
    };
    const handleSensorSnapshot = (snapshot: RunnSensorSnapshot) => {
      if (hasReachedReady) {
        return;
      }

      const nextSensorState = toReadySensorState(snapshot);
      setReadySensorState(nextSensorState);

      if (nextSensorState !== "receiving") {
        clearReadyTimers();
        return;
      }

      if (readyTimer !== null || countdownTimer !== null) {
        return;
      }

      readyTimer = window.setTimeout(() => {
        hasReachedReady = true;
        setReadySensorState("ready");
        countdownTimer = window.setTimeout(() => {
          setStage("countdown");
        }, READY_HOLD_MS);
      }, SENSOR_DETECTED_CONFIRMATION_MS);
    };
    const unsubscribe = sensorProvider.subscribe(handleSensorSnapshot);

    void sensorProvider.connect({
      deviceId: preferredSensor.deviceId,
      deviceName: preferredSensor.name,
    }).catch(() => {
      setReadySensorState("error");
    });

    return () => {
      unsubscribe();
      clearReadyTimers();
    };
  }, [stage, getSensorProvider, preferredSensor]);

  useEffect(() => {
    if (stage !== "countdown") {
      return;
    }

    let nextValue = 3;
    setCountdownValue(nextValue);

    const countdownTimer = window.setInterval(() => {
      nextValue -= 1;

      if (nextValue >= 1) {
        setCountdownValue(nextValue);
        return;
      }

      window.clearInterval(countdownTimer);
      setStage("go");
    }, 1000);

    return () => window.clearInterval(countdownTimer);
  }, [stage]);

  useEffect(() => {
    if (stage !== "go") {
      return;
    }

    const goTimer = window.setTimeout(() => {
      setSession((current) =>
        current ? { ...current, status: "running" } : current,
      );
      setStage("running");
    }, 500);

    return () => window.clearTimeout(goTimer);
  }, [stage]);

  useEffect(() => {
    if (stage !== "running") {
      return;
    }

    const baseSession = sessionRef.current;

    if (!baseSession) {
      return;
    }

    const sensorProvider = getSensorProvider();
    const startedAt = performance.now();
    const distanceAccumulator = createDistanceAccumulator(
      baseSession.distance,
      startedAt,
    );
    const animationFrame: { current: number | null } = { current: null };
    let visualDistance = baseSession.distance;
    let lastFrameAt = startedAt;

    if (preferredSensor) {
      void sensorProvider.connect({
        deviceId: preferredSensor.deviceId,
        deviceName: preferredSensor.name,
      });
    }

    const finish = (finalDistance: number, finalElapsedTime: number) => {
      setDisplayDistance(finalDistance);
      setSession((current) =>
        current
          ? {
              ...current,
              distance: finalDistance,
              elapsedTime: finalElapsedTime,
              status: "finished",
            }
          : current,
      );
      setStage("finish");
    };

    const tick = (now: number) => {
      const elapsedTime = Math.max(0, (now - startedAt) / 1000);
      const frameSeconds = Math.max(0, (now - lastFrameAt) / 1000);
      lastFrameAt = now;
      const sensorSnapshot = sensorProvider.getSnapshot();
      const distance = hasValidRunnSample(sensorSnapshot)
        ? distanceAccumulator.update(sensorSnapshot.sample)
        : distanceAccumulator.getDistance();
      const currentSpeedMps = hasValidRunnSample(sensorSnapshot)
        ? sensorSnapshot.sample.speedMps
        : 0;

      visualDistance = advanceDisplayDistance(
        visualDistance,
        distance,
        frameSeconds,
        currentSpeedMps,
      );

      if (
        baseSession.challengeType === "distance" &&
        baseSession.targetDistance !== null &&
        distance >= baseSession.targetDistance
      ) {
        finish(baseSession.targetDistance, elapsedTime);
        return;
      }

      if (
        baseSession.challengeType === "time" &&
        baseSession.targetTime !== null &&
        elapsedTime >= baseSession.targetTime
      ) {
        finish(distance, baseSession.targetTime);
        return;
      }

      setSession((current) =>
        current
          ? {
              ...current,
              distance,
              elapsedTime,
              status: "running",
            }
          : current,
      );
      setDisplayDistance(visualDistance);

      animationFrame.current = window.requestAnimationFrame(tick);
    };

    animationFrame.current = window.requestAnimationFrame(tick);

    return () => {
      if (animationFrame.current !== null) {
        window.cancelAnimationFrame(animationFrame.current);
      }
    };
  }, [stage, getSensorProvider, preferredSensor]);

  useEffect(() => {
    if (stage !== "finish") {
      return;
    }

    const finishTimer = window.setTimeout(() => {
      setStage("result");
    }, 1500);

    return () => window.clearTimeout(finishTimer);
  }, [stage]);

  useEffect(() => {
    if (stage !== "result" || !session) {
      return;
    }

    if (session.status !== "finished") {
      setRankingSnapshot(null);
      return;
    }

    if (hasSavedResultRef.current) {
      return;
    }

    setRankingSnapshot(saveChallengeRecord(session));
    hasSavedResultRef.current = true;
  }, [stage, session]);

  useEffect(() => {
    if (stage !== "result") {
      return;
    }

    setResultCountdown(RESULT_AUTO_RETURN_SECONDS);

    const countdownTimer = window.setInterval(() => {
      setResultCountdown((current) => Math.max(0, current - 1));
    }, 1000);

    const resultTimer = window.setTimeout(() => {
      void returnToHomeWithLoading();
    }, RESULT_AUTO_RETURN_SECONDS * 1000);

    return () => {
      window.clearInterval(countdownTimer);
      window.clearTimeout(resultTimer);
    };
  }, [stage, returnToHomeWithLoading]);

  return (
    <main className="app-root relative isolate overflow-hidden bg-[var(--color-bg)] text-white antialiased">
      {isBooting ? (
        <AppBootScreen />
      ) : (
        <>
          <div className="app-content relative z-10">
        {canEndChallenge ? (
          <button
            type="button"
            className="challenge-end-button fixed z-10 rounded-full border border-[var(--color-danger)] bg-[var(--color-danger-bg)] font-bold text-red-200"
            onClick={endChallenge}
          >
            {COPY.endChallenge}
          </button>
        ) : null}

      {isSetup && isSettingsOpen ? (
        <SettingsView
          customDraftDistance={customDraftDistance}
          customDraftTime={customDraftTime}
          draftDistancePreset={draftDistancePreset}
          draftTimePreset={draftTimePreset}
          draftType={draftType}
          idleScreenMedia={idleScreenMedia}
          isChallengeMediaEnabled={isChallengeMediaEnabled}
          isIdleScreenEnabled={isIdleScreenEnabled}
          challengeScreenMedia={challengeScreenMedia}
          hideMetricUntilWarning={hideMetricUntilWarning}
          onCustomDraftDistanceChange={setCustomDraftDistance}
          onCustomDraftTimeChange={setCustomDraftTime}
          onDraftDistancePresetChange={requestDraftDistancePresetChange}
          onDraftTimePresetChange={requestDraftTimePresetChange}
          onDraftTypeChange={requestDraftTypeChange}
          onChallengeMediaChange={handleChallengeScreenMediaChange}
          onChallengeMediaRemove={removeChallengeScreenMedia}
          onChallengeMediaToggle={setIsChallengeMediaEnabled}
          onHideMetricUntilWarningToggle={setHideMetricUntilWarning}
          onIdleMediaChange={handleIdleScreenMediaChange}
          onIdleMediaRemove={removeIdleScreenMedia}
          onIdleScreenToggle={setIsIdleScreenEnabled}
          onCancelSettingsChange={cancelSettingsChange}
          onCategoryChange={setSettingsCategory}
          onClose={closeSettings}
          onConfirmSettingsChange={confirmSettingsChange}
          onRequestReset={() => setPendingSettingsChange({ kind: "reset" })}
          onSave={saveSettings}
          activeCategory={settingsCategory}
          pendingSettingsChange={pendingSettingsChange}
          sensorSnapshot={sensorSnapshot}
          isSensorSearchOpen={isSensorSearchOpen}
          connectingSensorDeviceId={connectingSensorDeviceId}
          disconnectingSensorDeviceId={disconnectingSensorDeviceId}
          onSensorDeviceAction={handleSensorDeviceAction}
          onSensorSearchClose={closeSensorSearch}
          onSensorScan={scanSensors}
        />
      ) : null}

      {isSetup && isCurrentRankingOpen ? (
        <CurrentRankingView
          config={config}
          records={currentRankingRecords}
          onClose={() => setIsCurrentRankingOpen(false)}
        />
      ) : null}

      {isSetup && !isSettingsOpen && !isCurrentRankingOpen ? (
        <>
          <div className="setup-actions fixed z-10 flex items-center">
            <button
              type="button"
              className="current-ranking-button flex items-center justify-center rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] font-bold text-white"
              onClick={() => {
                setIsIdleScreenVisible(false);
                setIsCurrentRankingOpen(true);
              }}
            >
              <Crown aria-hidden="true" className="shrink-0 text-[var(--color-brand-yellow)]" />
              <span>{COPY.currentRanking}</span>
            </button>
            <button
              type="button"
              aria-label={COPY.settings}
              title={COPY.settings}
              className="settings-button flex items-center justify-center rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] text-white disabled:text-neutral-600"
              onClick={openSettings}
            >
              <Settings aria-hidden="true" size={24} strokeWidth={2.2} />
            </button>
          </div>

          <section className="home-shell mx-auto flex w-full flex-col items-center justify-center text-center">
            <form
              className="home-form grid w-full items-center justify-items-center"
              onSubmit={(event) => event.preventDefault()}
            >
              <div className="home-kicker flex w-full max-w-xl items-center justify-center gap-5 self-end">
                <span className="h-px flex-1 bg-[var(--color-brand-yellow)]" />
                <p className="font-display text-xs font-bold uppercase tracking-[0.55em] text-neutral-300">
                  CHALLENGE YOUR LIMIT
                </p>
                <span className="h-px flex-1 bg-[var(--color-brand-yellow)]" />
              </div>

              <BrandLogo
                width={250}
                height={100}
                className="home-logo h-auto"
                priority
              />

              <div className="home-controls grid w-full max-w-xl self-start">
                <input
                  aria-label={COPY.nickname}
                  className="home-name-input w-full rounded-3xl border border-[var(--color-brand-yellow)] bg-[var(--color-panel)] text-center text-3xl font-bold text-white outline-none placeholder:text-neutral-500"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  onKeyDown={blurInputOnEnter}
                  placeholder={COPY.namePlaceholder}
                  autoComplete="off"
                />

                <button
                  type="button"
                  disabled={!canStart}
                  className="home-start-button relative flex w-full items-center justify-center rounded-3xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] text-4xl font-black text-black disabled:border-[var(--color-line)] disabled:bg-[var(--color-panel-muted)] disabled:text-neutral-600"
                  onClick={startChallenge}
                >
                  <span>{COPY.start}</span>
                </button>
              </div>
            </form>
          </section>
        </>
      ) : null}

      {stage === "ready" ? (
        <ReadyView sensorState={readySensorState} />
      ) : null}
      {stage === "countdown" ? (
        <CountdownText key={countdownValue} value={countdownValue} />
      ) : null}
      {stage === "go" ? <CenteredText>GO</CenteredText> : null}

      {stage === "running" && session ? (
        <RunningView
          displayDistance={displayDistance}
          hideMetricUntilWarning={hideMetricUntilWarning}
          media={isChallengeMediaEnabled ? challengeScreenMedia : null}
          session={session}
        />
      ) : null}

      {stage === "finish" ? <FinishView /> : null}

      {stage === "result" && session ? (
        <ResultView
          countdown={resultCountdown}
          rankingSnapshot={rankingSnapshot}
          session={session}
          onRestart={returnToHomeWithLoading}
        />
      ) : null}
          </div>
          {isIdleScreenVisible ? (
            <IdleScreen
              media={idleScreenMedia}
              onDismiss={() => setIsIdleScreenVisible(false)}
            />
          ) : null}
          {isReturningHome ? <ReturningHomeOverlay /> : null}
        </>
      )}
    </main>
  );
}

function AppBootScreen() {
  return (
    <section
      aria-live="polite"
      className="app-boot-screen flex items-center justify-center text-center"
    >
      <AppLoadingIndicator label={COPY.loading} />
    </section>
  );
}

function AppLoadingIndicator({ label }: { label: string }) {
  return (
    <div className="app-boot-content grid justify-items-center">
      <p className="app-boot-label font-black">{label}</p>
      <div className="app-boot-line" aria-hidden="true" />
    </div>
  );
}

function BrandLogo({
  className,
  height,
  priority = false,
  width,
}: {
  className?: string;
  height: number;
  priority?: boolean;
  width: number;
}) {
  return (
    // This is a fixed UI asset. Loading it directly avoids the async
    // /_next/image optimization hop during repeated screen transitions.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={LOGO_ALT}
      className={className}
      decoding="sync"
      draggable={false}
      fetchPriority={priority ? "high" : "auto"}
      height={height}
      loading="eager"
      src={LOGO_SRC}
      width={width}
    />
  );
}

function ReturningHomeOverlay() {
  return (
    <div
      aria-live="polite"
      className="returning-home-overlay fixed inset-0 z-50 flex items-center justify-center bg-black text-center text-white"
    >
      <div className="returning-home-content grid justify-items-center">
        <p className="returning-home-label font-ko font-black">
          {COPY.returningHome}
        </p>
        <div className="returning-home-dots flex items-center justify-center">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

function MediaFill({
  className = "h-full w-full object-contain",
  media,
}: {
  className?: string;
  media: LocalMediaState;
}) {
  if (media.mediaType === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt=""
        aria-hidden="true"
        className={className}
        draggable={false}
        src={media.url}
      />
    );
  }

  return (
    <video
      key={media.url}
      aria-hidden="true"
      className={className}
      src={media.url}
      autoPlay
      loop
      draggable={false}
      muted
      playsInline
    />
  );
}

function IdleScreen({
  media,
  onDismiss,
}: {
  media: LocalMediaState | null;
  onDismiss: () => void;
}) {
  return (
    <section
      className="idle-screen fixed inset-0 z-40 flex items-end justify-center overflow-hidden bg-black"
      onPointerDown={onDismiss}
    >
      {media ? (
        <MediaFill className="absolute inset-0 h-full w-full object-contain" media={media} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <BrandLogo
            width={250}
            height={100}
            className="idle-logo h-auto"
            priority
          />
        </div>
      )}
      <p className="idle-touch-prompt relative z-10 rounded-3xl border border-[var(--color-brand-yellow)] bg-black text-3xl font-black text-white">
        {COPY.idleTouchPrompt}
      </p>
    </section>
  );
}

function CenteredText({ children }: { children: React.ReactNode }) {
  return (
    <section className="centered-screen stage-screen flex items-center justify-center text-center">
      <p className="font-display stage-hero stage-title font-black leading-none tracking-normal">
        {children}
      </p>
    </section>
  );
}

function CountdownText({ value }: { value: number }) {
  return (
    <section className="centered-screen stage-screen flex items-center justify-center text-center">
      <div className="countdown-orbit-wrap stage-hero">
        <svg
          aria-hidden="true"
          className="countdown-orbit"
          viewBox="0 0 100 100"
        >
          <g transform="rotate(-90 50 50)">
            <circle
              className="countdown-orbit-line"
              cx="50"
              cy="50"
              fill="none"
              pathLength="100"
              r="46"
              strokeDasharray="0 100"
              strokeDashoffset="0"
            >
              <animate
                attributeName="stroke-dasharray"
                calcMode="spline"
                dur="1s"
                fill="freeze"
                keySplines="0.65 0 0.35 1; 0.65 0 0.35 1"
                keyTimes="0; 0.5; 1"
                values="0 100; 42 100; 0 100"
              />
              <animate
                attributeName="stroke-dashoffset"
                calcMode="spline"
                dur="1s"
                fill="freeze"
                keySplines="0.65 0 0.35 1; 0.65 0 0.35 1"
                keyTimes="0; 0.5; 1"
                values="0; -50; -100"
              />
              <animate
                attributeName="opacity"
                calcMode="spline"
                dur="1s"
                fill="freeze"
                keySplines="0.65 0 0.35 1; 0.65 0 0.35 1; 0.65 0 0.35 1; 0.65 0 0.35 1"
                keyTimes="0; 0.08; 0.5; 0.92; 1"
                values="0; 1; 1; 1; 0"
              />
            </circle>
          </g>
        </svg>
        <p
          className={`font-display countdown-number stage-title font-black leading-none tracking-normal ${
            value === 1 ? "countdown-number--one" : ""
          }`}
        >
          {value}
        </p>
      </div>
    </section>
  );
}

function ReadyView({ sensorState }: { sensorState: ReadySensorState }) {
  if (sensorState !== "ready") {
    return <WarmupSensorView sensorState={sensorState} />;
  }

  return (
    <section className="ready-shell flex flex-col items-center justify-center text-center">
      <p className="font-display stage-hero stage-title font-black leading-none tracking-normal">
        READY
      </p>

      <div className="ready-arrow-flow" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <span
            key={index}
            className="ready-arrow"
            style={
              {
                "--ready-arrow-index": index,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </section>
  );
}

function WarmupSensorView({
  sensorState,
}: {
  sensorState: Exclude<ReadySensorState, "ready">;
}) {
  const isDetected = sensorState === "receiving";
  const isError = sensorState === "error";
  const statusCopy =
    sensorState === "receiving"
      ? COPY.runnSensorReceiving
      : sensorState === "connected"
        ? COPY.runnSensorConnected
        : sensorState === "error"
          ? COPY.runnSensorError
          : COPY.runnSensorConnecting;

  return (
    <section className="ready-warmup-shell flex items-center justify-center">
      <div className="ready-warmup-content grid w-full grid-cols-[minmax(0,1fr)_auto] items-center">
        <div className="ready-warmup-copy">
          <p className="font-display text-sm font-black uppercase tracking-[0.55em] text-[var(--color-brand-yellow)]">
            SENSOR CHECK
          </p>
          <h1 className="ready-warmup-title mt-6 font-black leading-tight text-white">
            {COPY.warmupTitle}
          </h1>
          <p
            className={`ready-warmup-status mt-7 font-black leading-snug ${
              isDetected ? "ready-warmup-status--detected" : ""
            }`}
          >
            {isError ? COPY.runnSensorError : statusCopy}
          </p>
          <div
            className={`ready-warmup-dots mt-10 ${
              isDetected ? "ready-warmup-dots--detected" : ""
            }`}
            aria-hidden="true"
          >
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="ready-warmup-icon" aria-hidden="true">
          <SportShoe size={156} strokeWidth={1.35} />
        </div>
      </div>
    </section>
  );
}

function FinishView() {
  return (
    <section
      aria-label="GOFIT SPRINT FINISH"
      className="finish-stage"
    >
      <div className="finish-lockup">
        <h1 aria-label="FINISH" className="finish-title">
          FINISH
        </h1>
      </div>
    </section>
  );
}

function SettingsView({
  activeCategory,
  challengeScreenMedia,
  customDraftDistance,
  customDraftTime,
  draftDistancePreset,
  draftTimePreset,
  draftType,
  hideMetricUntilWarning,
  idleScreenMedia,
  isChallengeMediaEnabled,
  isIdleScreenEnabled,
  onChallengeMediaChange,
  onChallengeMediaRemove,
  onChallengeMediaToggle,
  onCancelSettingsChange,
  onCategoryChange,
  onClose,
  onConfirmSettingsChange,
  onCustomDraftDistanceChange,
  onCustomDraftTimeChange,
  onDraftDistancePresetChange,
  onDraftTimePresetChange,
  onDraftTypeChange,
  onHideMetricUntilWarningToggle,
  onIdleMediaChange,
  onIdleMediaRemove,
  onIdleScreenToggle,
  onRequestReset,
  onSave,
  onSensorDeviceAction,
  onSensorSearchClose,
  onSensorScan,
  pendingSettingsChange,
  sensorSnapshot,
  isSensorSearchOpen,
  connectingSensorDeviceId,
  disconnectingSensorDeviceId,
}: {
  activeCategory: SettingsCategory;
  challengeScreenMedia: LocalMediaState | null;
  connectingSensorDeviceId: string | null;
  customDraftDistance: string;
  customDraftTime: string;
  disconnectingSensorDeviceId: string | null;
  draftDistancePreset: string;
  draftTimePreset: string;
  draftType: ChallengeType;
  hideMetricUntilWarning: boolean;
  idleScreenMedia: LocalMediaState | null;
  isChallengeMediaEnabled: boolean;
  isIdleScreenEnabled: boolean;
  isSensorSearchOpen: boolean;
  onChallengeMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onChallengeMediaRemove: () => void;
  onChallengeMediaToggle: (value: boolean) => void;
  onCancelSettingsChange: () => void;
  onCategoryChange: (category: SettingsCategory) => void;
  onClose: () => void;
  onConfirmSettingsChange: () => void;
  onCustomDraftDistanceChange: (value: string) => void;
  onCustomDraftTimeChange: (value: string) => void;
  onDraftDistancePresetChange: (value: string) => void;
  onDraftTimePresetChange: (value: string) => void;
  onDraftTypeChange: (value: ChallengeType) => void;
  onHideMetricUntilWarningToggle: (value: boolean) => void;
  onIdleMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onIdleMediaRemove: () => void;
  onIdleScreenToggle: (value: boolean) => void;
  onRequestReset: () => void;
  onSave: () => void;
  onSensorDeviceAction: (device: RunnSensorDevice) => void;
  onSensorSearchClose: () => void;
  onSensorScan: () => void;
  pendingSettingsChange: PendingSettingsChange | null;
  sensorSnapshot: RunnSensorSnapshot;
}) {
  const confirmationTitle =
    pendingSettingsChange?.kind === "reset"
      ? COPY.resetSettingsTitle
      : COPY.rankingReset;
  const confirmationWarning =
    pendingSettingsChange?.kind === "reset"
      ? COPY.resetSettingsWarning
      : COPY.rankingResetWarning;
  const confirmationDetail =
    pendingSettingsChange?.kind === "reset"
      ? COPY.resetSettingsDetail
      : COPY.rankingResetDetail;
  const confirmationAction =
    pendingSettingsChange?.kind === "reset" ? COPY.resetSettings : COPY.change;

  return (
    <section
      className="settings-overlay fixed inset-0 z-30 flex items-center justify-center bg-[var(--color-bg)] text-white"
    >
      <div className="settings-shell relative grid w-full rounded-[2rem] border border-[var(--color-line)]">
        <button
          type="button"
          aria-label={COPY.closeSettings}
          className="settings-close-button absolute z-20 flex items-center justify-center rounded-full border border-[var(--color-line)] bg-[var(--color-panel)] text-2xl font-black text-white"
          onClick={onClose}
        >
          <X aria-hidden="true" size={30} strokeWidth={2.8} />
        </button>

        {pendingSettingsChange ? (
          <div className="settings-confirmation-layer absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg)] px-8">
            <div className="settings-confirmation-card w-full max-w-xl rounded-[2rem] border border-[var(--color-brand-yellow)] bg-[var(--color-panel)] p-8 text-center">
              <p className="settings-confirmation-title text-4xl font-black">{confirmationTitle}</p>
              <p className="settings-confirmation-warning mt-5 text-xl font-bold text-neutral-200">
                {confirmationWarning}
              </p>
              <p className="settings-confirmation-detail mt-2 text-base font-bold text-neutral-500">
                {confirmationDetail}
              </p>
              <div className="settings-confirmation-actions mt-8 grid grid-cols-2 gap-4">
                <button
                  type="button"
                  className="settings-confirmation-button rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel-muted)] px-6 py-4 text-2xl font-black text-white"
                  onClick={onCancelSettingsChange}
                >
                  {COPY.cancel}
                </button>
                <button
                  type="button"
                  className="settings-confirmation-button rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-6 py-4 text-2xl font-black text-black"
                  onClick={onConfirmSettingsChange}
                >
                  {confirmationAction}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <aside className="settings-sidebar flex min-h-0 flex-col border-r border-[var(--color-line)] px-5 py-6">
          <BrandLogo
            width={250}
            height={100}
            className="settings-sidebar-logo mb-8 h-auto w-32"
            priority
          />

          <nav className="settings-nav grid gap-3">
            <SettingsCategoryButton
              isSelected={activeCategory === "challenge"}
              onClick={() => onCategoryChange("challenge")}
            >
              {COPY.challengeSettings}
            </SettingsCategoryButton>
            <SettingsCategoryButton
              isSelected={activeCategory === "idle"}
              onClick={() => onCategoryChange("idle")}
            >
              {COPY.idleScreenSettings}
            </SettingsCategoryButton>
            <SettingsCategoryButton
              isSelected={activeCategory === "challengeScreen"}
              onClick={() => onCategoryChange("challengeScreen")}
            >
              {COPY.challengeScreenSettings}
            </SettingsCategoryButton>
            <SettingsCategoryButton
              isSelected={activeCategory === "sensor"}
              onClick={() => onCategoryChange("sensor")}
            >
              {COPY.sensorConnectionSettings}
            </SettingsCategoryButton>
          </nav>

          <div className="settings-sidebar-actions mt-auto grid gap-3">
            <button
              type="button"
              className="settings-sidebar-save-button rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-4 py-3 text-sm font-black text-black"
              onClick={onSave}
            >
              {COPY.saveSettings}
            </button>

            <button
              type="button"
              className="settings-reset-button rounded-2xl border border-[var(--color-line)] bg-[var(--color-bg)] px-4 py-3 text-sm font-black text-neutral-200"
              onClick={onRequestReset}
            >
              {COPY.resetSettings}
            </button>
          </div>
        </aside>

        <div className="settings-body flex min-h-0 flex-col px-7 py-5">
          <header className="settings-header mb-4 flex shrink-0 items-center border-b border-[var(--color-line)] pb-4 pr-14">
            <div>
              <p className="font-display text-sm font-black text-[var(--color-brand-yellow)]">
                SETTINGS
              </p>
              <h1 className="settings-title mt-1 text-3xl font-black leading-none">
                {COPY.settingsTitle}
              </h1>
            </div>
          </header>

          {activeCategory === "challenge" ? (
            <div className="settings-challenge-panel flex min-h-0 flex-1 flex-col">
              <div className="settings-field mb-4">
                <p className="settings-field-label mb-2 text-base font-black text-neutral-200">
                  {COPY.challengeType}
                </p>
                <div className="settings-option-grid settings-option-grid--type grid grid-cols-2 gap-3">
                  <OptionButton
                    isSelected={draftType === "distance"}
                    onClick={() => onDraftTypeChange("distance")}
                  >
                    {COPY.distanceChallenge}
                  </OptionButton>
                  <OptionButton
                    isSelected={draftType === "time"}
                    onClick={() => onDraftTypeChange("time")}
                  >
                    {COPY.timeChallenge}
                  </OptionButton>
                </div>
              </div>

              {draftType === "distance" ? (
                <div className="settings-field">
                  <p className="settings-field-label mb-2 text-base font-black text-neutral-200">
                    {COPY.distanceOptions}
                  </p>
                  <div className="settings-option-grid settings-option-grid--distance grid grid-cols-5 gap-3">
                    {DISTANCE_OPTIONS.map((option) => (
                      <OptionButton
                        key={option}
                        isSelected={
                          customDraftDistance.trim() === "" &&
                          draftDistancePreset === String(option)
                        }
                        onClick={() =>
                          onDraftDistancePresetChange(String(option))
                        }
                      >
                        {option}m
                      </OptionButton>
                    ))}
                  </div>
                  <input
                    aria-label={COPY.customDistance}
                    className="settings-custom-input mt-3 w-full rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-xl font-black text-white outline-none placeholder:text-neutral-600 focus:border-[var(--color-brand-yellow)]"
                    inputMode="numeric"
                    value={customDraftDistance}
                    onChange={(event) =>
                      onCustomDraftDistanceChange(event.target.value)
                    }
                    onKeyDown={blurInputOnEnter}
                    placeholder={COPY.customInput}
                  />
                </div>
              ) : (
                <div className="settings-field">
                  <p className="settings-field-label mb-2 text-base font-black text-neutral-200">
                    {COPY.timeOptions}
                  </p>
                  <div className="settings-option-grid settings-option-grid--time grid grid-cols-4 gap-3">
                    {TIME_OPTIONS.map((option) => (
                      <OptionButton
                        key={option}
                        isSelected={
                          customDraftTime.trim() === "" &&
                          draftTimePreset === String(option)
                        }
                        onClick={() => onDraftTimePresetChange(String(option))}
                      >
                        {option}
                        {SECOND_SUFFIX}
                      </OptionButton>
                    ))}
                  </div>
                  <input
                    aria-label={COPY.customTime}
                    className="settings-custom-input mt-3 w-full rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-xl font-black text-white outline-none placeholder:text-neutral-600 focus:border-[var(--color-brand-yellow)]"
                    inputMode="decimal"
                    value={customDraftTime}
                    onChange={(event) =>
                      onCustomDraftTimeChange(event.target.value)
                    }
                    onKeyDown={blurInputOnEnter}
                    placeholder={COPY.customInput}
                  />
                </div>
              )}

            </div>
          ) : activeCategory === "idle" ? (
            <SettingsMediaPanel
              key="idle-media-settings"
              isEnabled={isIdleScreenEnabled}
              media={idleScreenMedia}
              onMediaChange={onIdleMediaChange}
              onMediaRemove={onIdleMediaRemove}
              onToggle={onIdleScreenToggle}
              title={COPY.idleMediaSettings}
              useLabel={COPY.idleScreenUse}
            />
          ) : activeCategory === "challengeScreen" ? (
            <SettingsMediaPanel
              key="challenge-media-settings"
              isEnabled={isChallengeMediaEnabled}
              media={challengeScreenMedia}
              onMediaChange={onChallengeMediaChange}
              onMediaRemove={onChallengeMediaRemove}
              onToggle={onChallengeMediaToggle}
              title={COPY.challengeMediaSettings}
              useLabel={COPY.challengeMediaUse}
            >
              <ToggleSetting
                key="hide-metric-until-warning"
                checked={hideMetricUntilWarning}
                description={COPY.hideMetricUntilWarningHint}
                label={COPY.hideMetricUntilWarning}
                onChange={onHideMetricUntilWarningToggle}
              />
            </SettingsMediaPanel>
          ) : (
            <SensorConnectionPanel
              connectingSensorDeviceId={connectingSensorDeviceId}
              disconnectingSensorDeviceId={disconnectingSensorDeviceId}
              isSearchOpen={isSensorSearchOpen}
              sensorSnapshot={sensorSnapshot}
              onDeviceAction={onSensorDeviceAction}
              onSearchClose={onSensorSearchClose}
              onScan={onSensorScan}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function SensorConnectionPanel({
  connectingSensorDeviceId,
  disconnectingSensorDeviceId,
  isSearchOpen,
  sensorSnapshot,
  onDeviceAction,
  onSearchClose,
  onScan,
}: {
  connectingSensorDeviceId: string | null;
  disconnectingSensorDeviceId: string | null;
  isSearchOpen: boolean;
  sensorSnapshot: RunnSensorSnapshot;
  onDeviceAction: (device: RunnSensorDevice) => void;
  onSearchClose: () => void;
  onScan: () => void;
}) {
  const sample = sensorSnapshot.sample;
  const devices = getSensorDialogDevices(sensorSnapshot);
  const isBusy =
    sensorSnapshot.status === "connecting" ||
    connectingSensorDeviceId !== null ||
    disconnectingSensorDeviceId !== null;

  return (
    <div className="sensor-panel min-h-0 flex-1 overflow-auto">
      <div className="sensor-panel-header flex min-w-0 items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-black">{COPY.sensorConnectionSettings}</h2>
          <p className="mt-2 text-sm font-bold text-neutral-400">
            {formatSensorStatus(sensorSnapshot)}
          </p>
        </div>

        <div className="sensor-panel-actions grid shrink-0 gap-3">
          <button
            type="button"
            className="sensor-action-button rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-base font-black text-white disabled:border-[var(--color-line)] disabled:bg-[var(--color-panel-muted)] disabled:text-neutral-600"
            onClick={onScan}
            disabled={isBusy}
          >
            {COPY.sensorScan}
          </button>
        </div>
      </div>

      {isSearchOpen ? (
        <SensorSearchDialog
          connectingSensorDeviceId={connectingSensorDeviceId}
          devices={devices}
          disconnectingSensorDeviceId={disconnectingSensorDeviceId}
          sensorSnapshot={sensorSnapshot}
          onClose={onSearchClose}
          onDeviceAction={onDeviceAction}
          onScan={onScan}
        />
      ) : null}

      <div className="sensor-metric-grid mt-5 grid grid-cols-3 gap-3">
        <SensorMetric label={COPY.sensorStatus} value={formatSensorStatus(sensorSnapshot)} />
        <SensorMetric label={COPY.sensorDevice} value={formatSensorDeviceName(sensorSnapshot)} />
        <SensorMetric label={COPY.sensorLastSignal} value={formatSensorSignalAge(sample)} />
        <SensorMetric label={COPY.sensorSpeed} value={formatSensorSpeed(sample)} />
        <SensorMetric
          label={COPY.sensorCadence}
          value={formatNullableSensorValue(sample?.cadence, " spm")}
        />
      </div>

      {sensorSnapshot.errorMessage ? (
        <p className="sensor-error mt-4 rounded-2xl border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-5 py-4 text-base font-bold text-red-100">
          {sensorSnapshot.errorMessage}
        </p>
      ) : null}
    </div>
  );
}

function SensorSearchDialog({
  connectingSensorDeviceId,
  devices,
  disconnectingSensorDeviceId,
  sensorSnapshot,
  onClose,
  onDeviceAction,
  onScan,
}: {
  connectingSensorDeviceId: string | null;
  devices: RunnSensorDevice[];
  disconnectingSensorDeviceId: string | null;
  sensorSnapshot: RunnSensorSnapshot;
  onClose: () => void;
  onDeviceAction: (device: RunnSensorDevice) => void;
  onScan: () => void;
}) {
  const isScanning = sensorSnapshot.status === "scanning";
  const isConnecting = sensorSnapshot.status === "connecting";
  const connectedDeviceId = isRunnSensorConnected(sensorSnapshot)
    ? sensorSnapshot.connectedDevice?.deviceId ?? null
    : null;
  const hasPendingAction =
    isConnecting ||
    connectingSensorDeviceId !== null ||
    disconnectingSensorDeviceId !== null;

  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 px-6 py-6"
      role="dialog"
    >
      <div className="grid max-h-full w-full max-w-3xl grid-rows-[auto_minmax(0,1fr)] rounded-[2rem] border border-[var(--color-line)] bg-[var(--color-bg)] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--color-line)] pb-4">
          <div>
            <p className="font-display text-sm font-black text-[var(--color-brand-yellow)]">
              SENSOR
            </p>
            <h3 className="mt-1 text-3xl font-black">
              {COPY.sensorDiscoveredDevices}
            </h3>
          </div>
          <button
            type="button"
            aria-label={COPY.closeSettings}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-line)] bg-[var(--color-panel)] text-white"
            onClick={onClose}
          >
            <X aria-hidden="true" size={24} strokeWidth={2.8} />
          </button>
        </div>

        <div className="min-h-0 overflow-auto pt-5">
          {isScanning ? (
            <div className="flex min-h-80 items-center justify-center text-center">
              <AppLoadingIndicator label={COPY.sensorSearchLoading} />
            </div>
          ) : devices.length > 0 ? (
            <ul className="grid gap-3">
              {devices.map((device) => {
                const isConnectedDevice = connectedDeviceId === device.deviceId;
                const isConnectingDevice =
                  connectingSensorDeviceId === device.deviceId;
                const isDisconnectingDevice =
                  disconnectingSensorDeviceId === device.deviceId;
                const isDisabled =
                  (hasPendingAction && !isConnectingDevice && !isDisconnectingDevice) ||
                  (!!connectedDeviceId && !isConnectedDevice);
                const label = isDisconnectingDevice
                  ? COPY.sensorDeviceDisconnecting
                  : isConnectingDevice
                    ? COPY.sensorDeviceConnecting
                    : isConnectedDevice
                      ? COPY.sensorDeviceConnected
                      : COPY.sensorSelect;

                return (
                  <li
                    key={device.deviceId}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 rounded-2xl border border-[var(--color-line)] bg-black/30 px-4 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-base font-black text-white">
                        {device.name ?? "\uc774\ub984 \uc5c6\uc74c"}
                      </span>
                      <span className="mt-1 block truncate text-sm font-bold text-neutral-500">
                        {device.deviceId}
                      </span>
                    </span>
                    <span className="text-sm font-black text-[var(--color-brand-yellow)]">
                      {device.rssi === null ? "-" : `${device.rssi} dBm`}
                    </span>
                    <button
                      type="button"
                      className="rounded-xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-4 py-2 text-sm font-black text-black disabled:border-[var(--color-line)] disabled:bg-[var(--color-panel-muted)] disabled:text-neutral-600"
                      onClick={() => onDeviceAction(device)}
                      disabled={isDisabled}
                    >
                      {label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="grid min-h-80 place-items-center rounded-3xl border border-[var(--color-line)] bg-[var(--color-panel)] p-8 text-center">
              <p className="text-xl font-black text-neutral-300">
                {COPY.sensorSearchEmpty}
              </p>
            </div>
          )}

          {!isScanning && sensorSnapshot.errorMessage ? (
            <p className="mt-4 rounded-2xl border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-5 py-4 text-base font-bold text-red-100">
              {sensorSnapshot.errorMessage}
            </p>
          ) : null}

          {!isScanning && !connectedDeviceId ? (
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-base font-black text-white disabled:text-neutral-600"
                onClick={onScan}
                disabled={hasPendingAction}
              >
                {COPY.sensorSearchAgain}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SensorMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="sensor-metric rounded-3xl border border-[var(--color-line)] bg-[var(--color-panel)] p-5">
      <p className="text-sm font-black text-neutral-500">{label}</p>
      <p className="mt-2 break-words text-xl font-black text-white">{value}</p>
    </div>
  );
}

function SettingsMediaPanel({
  children,
  isEnabled,
  media,
  onMediaChange,
  onMediaRemove,
  onToggle,
  title,
  useLabel,
}: {
  children?: React.ReactNode;
  isEnabled: boolean;
  media: LocalMediaState | null;
  onMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onMediaRemove: () => void;
  onToggle: (value: boolean) => void;
  title: string;
  useLabel: string;
}) {
  return (
    <div className="settings-media-panel grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] gap-6">
      <div className="settings-media-preview-column flex min-h-0 flex-col">
        <h2 className="mb-3 text-2xl font-black">{title}</h2>
        <div className="settings-media-preview relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-[var(--color-line)] bg-black">
          {media ? (
            <MediaFill className="h-full w-full object-contain" media={media} />
          ) : (
            <div className="flex h-full min-h-56 flex-col items-center justify-center gap-5 bg-black text-center">
              <BrandLogo
                width={250}
                height={100}
                className="h-auto w-52"
              />
              <p className="text-xl font-black text-neutral-400">
                {COPY.noMediaSelected}
              </p>
            </div>
          )}
        </div>

        <div className="settings-media-actions mt-4 grid grid-cols-2 gap-3">
          <label className="cursor-pointer rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-center text-xl font-black">
            {COPY.selectMedia}
            <input
              className="sr-only"
              type="file"
              accept="image/*,video/*"
              onChange={onMediaChange}
            />
          </label>
          <button
            type="button"
            className="rounded-2xl border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-5 py-3 text-xl font-black text-red-200 disabled:border-[var(--color-line)] disabled:bg-[var(--color-panel-muted)] disabled:text-neutral-600"
            onClick={onMediaRemove}
            disabled={!media}
          >
            {COPY.remove}
          </button>
        </div>
      </div>

      <div className="settings-media-info flex min-h-0 flex-col rounded-3xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
        <p className="settings-media-label text-lg font-black text-neutral-300">{COPY.mediaFile}</p>
        <p className="settings-media-name mt-2 break-all text-xl font-black text-white">
          {media?.fileName ?? COPY.noMediaSelected}
        </p>
        {media ? (
          <p className="settings-media-description mt-2 text-base font-bold text-neutral-400">
            {formatFileSize(media.fileSize)}
            {" \u00b7 "}
            {media.fileType}
          </p>
        ) : (
          <p className="settings-media-description mt-2 text-base font-bold text-neutral-400">
            {COPY.localMediaHint}
          </p>
        )}

        <div className="settings-media-divider my-4 h-px bg-[var(--color-line)]" />

        <ToggleSetting
          checked={isEnabled}
          description={COPY.localMediaHint}
          label={useLabel}
          onChange={onToggle}
        />

        {children ? (
          <>
            <div className="settings-media-divider my-4 h-px bg-[var(--color-line)]" />
            {children}
          </>
        ) : null}

      </div>
    </div>
  );
}

function ToggleSetting({
  checked,
  description,
  label,
  onChange,
}: {
  checked: boolean;
  description: string;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="settings-toggle-row flex min-w-0 items-center justify-between gap-5">
      <div className="settings-toggle-copy min-w-0">
        <p className="settings-toggle-label text-xl font-black">{label}</p>
        <p className="settings-toggle-description mt-1 text-sm font-bold text-neutral-500">
          {description}
        </p>
      </div>
      <button
        type="button"
        className={`settings-toggle ${checked ? "settings-toggle--on" : ""}`}
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
      >
        <span className="settings-toggle-thumb" />
      </button>
    </div>
  );
}

function RunningView({
  displayDistance,
  hideMetricUntilWarning,
  media,
  session,
}: {
  displayDistance: number;
  hideMetricUntilWarning: boolean;
  media: LocalMediaState | null;
  session: MachineSession;
}) {
  if (session.challengeType === "distance") {
    const targetDistance = session.targetDistance ?? 0;
    const remainingDistance = Math.max(0, targetDistance - session.distance);
    const isWarning = Math.ceil(remainingDistance) <= 10;
    const visibleDistance = Math.min(session.distance, displayDistance);

    return (
      <RunningScoreboard
        integerDigits={getIntegerDigitCount(targetDistance)}
        isWarning={isWarning}
        media={media}
        progress={targetDistance > 0 ? visibleDistance / targetDistance : 0}
        showMetric={!hideMetricUntilWarning || isWarning}
        value={formatMeters(visibleDistance)}
      />
    );
  }

  const remainingTime =
    session.targetTime === null ? 0 : session.targetTime - session.elapsedTime;
  const isWarning = remainingTime <= 10;

  return (
    <RunningScoreboard
      integerDigits={getIntegerDigitCount(session.targetTime ?? 0, 2)}
      isWarning={isWarning}
      media={media}
      progress={
        session.targetTime && session.targetTime > 0
          ? session.elapsedTime / session.targetTime
          : 0
      }
      showMetric={!hideMetricUntilWarning || isWarning}
      value={formatRunningSeconds(remainingTime)}
    />
  );
}

function SettingsCategoryButton({
  children,
  isSelected,
  onClick,
}: {
  children: React.ReactNode;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`settings-category-button rounded-2xl border px-4 py-4 text-left text-base font-black ${
        isSelected
          ? "border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] text-black"
          : "border-[var(--color-line)] bg-[var(--color-bg)] text-neutral-300"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function OptionButton({
  children,
  isSelected,
  onClick,
}: {
  children: React.ReactNode;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`option-button rounded-2xl border text-center font-black ${
        isSelected
          ? "border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] text-black"
          : "border-[var(--color-line)] bg-[var(--color-panel)] text-white"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function RunningScoreboard({
  integerDigits,
  isWarning,
  media,
  progress,
  showMetric,
  value,
}: {
  integerDigits: number;
  isWarning: boolean;
  media: LocalMediaState | null;
  progress: number;
  showMetric: boolean;
  value: string;
}) {
  const safeProgress = Math.min(1, Math.max(0, progress));

  return (
    <section className="running-stage fixed inset-0 text-center">
      {media ? (
        <div className="running-media-layer absolute inset-0 z-0 overflow-hidden bg-black">
          <MediaFill media={media} />
        </div>
      ) : null}
      <div className="running-shell relative z-10 mx-auto flex h-full w-full flex-col items-center justify-center">
        {showMetric ? (
          <p
            className={`running-score-text relative z-10 font-score running-value font-bold leading-none tracking-normal ${
              isWarning ? "text-red-500" : "text-white"
            }`}
          >
            <StableRunningMetricText integerDigits={integerDigits} value={value} />
          </p>
        ) : null}
      </div>
      <RunningProgressBar isWarning={isWarning} progress={safeProgress} />
    </section>
  );
}

function RunningProgressBar({
  isWarning,
  progress,
}: {
  isWarning: boolean;
  progress: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={`running-progress fixed ${
        isWarning ? "running-progress--warning" : ""
      }`}
    >
      <span
        className="running-progress-fill"
        style={{ "--running-progress": progress } as CSSProperties}
      />
    </div>
  );
}

function StableRunningMetricText({
  integerDigits,
  value,
}: {
  integerDigits: number;
  value: string;
}) {
  const match = value.match(/^(\d+)(?:\.(\d+))?(.*)$/);

  if (!match) {
    return <MetricText value={value} />;
  }

  const [, integerPart, decimalPart, unit] = match;
  const safeIntegerDigits = Math.max(integerDigits, integerPart.length);
  const unitFontClass = /[^\x00-\x7F]/.test(unit) ? "font-ko" : "font-score";
  const reservedMetricWidth =
    safeIntegerDigits * 0.72 +
    (decimalPart ? 0.28 + decimalPart.length * 0.72 : 0) +
    (unit ? 0.62 : 0);

  return (
    <span
      aria-label={value}
      className="running-metric"
      style={
        {
          "--running-metric-units": reservedMetricWidth,
          "--running-metric-width": `${reservedMetricWidth}em`,
        } as CSSProperties
      }
    >
      <span aria-hidden="true" className="running-metric-content">
        {integerPart.split("").map((character, index) => (
          <span key={`integer-${index}`} className="running-digit-slot">
            {character}
          </span>
        ))}
        {decimalPart ? (
          <>
            <span className="running-decimal-slot">.</span>
            {decimalPart.split("").map((character, index) => (
              <span key={`decimal-${index}`} className="running-digit-slot">
                {character}
              </span>
            ))}
          </>
        ) : null}
        {unit ? (
          <span className={`running-unit ${unitFontClass}`}>{unit}</span>
        ) : null}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}

function formatChallengeConfigLabel(config: ChallengeConfig) {
  return config.challengeType === "time"
    ? `${formatSeconds(config.targetTime, 0)} ${COPY.timeChallenge}`
    : `${formatMeters(config.targetDistance)} ${COPY.distanceChallenge}`;
}

function CurrentRankingView({
  config,
  records,
  onClose,
}: {
  config: ChallengeConfig;
  records: RankedChallengeRecord[];
  onClose: () => void;
}) {
  const rankingSlots = Array.from(
    { length: CURRENT_RANKING_LIMIT },
    (_, index) => ({
      index,
      rank: index + 1,
      record: records[index] ?? null,
    }),
  );

  return (
    <section className="current-ranking-overlay fixed inset-0 z-30 text-white">
      <div className="current-ranking-shell mx-auto grid min-h-0 rounded-[2rem] border border-white/15">
        <header className="current-ranking-header flex min-w-0 items-center justify-between">
          <div className="current-ranking-heading-lockup flex min-w-0 items-center">
            <BrandLogo
              width={150}
              height={60}
              className="current-ranking-logo h-auto object-contain"
              priority
            />
            <span className="current-ranking-divider" aria-hidden="true" />
            <div className="current-ranking-title-block min-w-0">
              <p className="font-display current-ranking-eyebrow font-black text-[var(--color-brand-yellow)]">
                TOP {CURRENT_RANKING_LIMIT}
              </p>
              <h2 className="font-display current-ranking-title font-black italic text-white">
                {COPY.currentRankingTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label={COPY.closeRanking}
            title={COPY.closeRanking}
            className="current-ranking-close flex items-center justify-center rounded-full border border-white/15 bg-black/45 text-white"
            onClick={onClose}
          >
            <X aria-hidden="true" strokeWidth={2.4} />
          </button>
        </header>

        <div className="current-ranking-title-row flex min-w-0 items-center justify-end">
          <p className="current-ranking-scope min-w-0 text-neutral-300">
            <span>{COPY.rankingScope}</span>
            <strong className="ml-3 text-white">
              {formatChallengeConfigLabel(config)}
            </strong>
          </p>
        </div>

        <ol className="current-ranking-list grid min-h-0 overflow-y-auto">
          {rankingSlots.map(({ index, rank, record }) =>
            record ? (
              <CurrentRankingListRow
                key={`${record.createdAt}-${record.participant}`}
                index={index}
                record={record}
              />
            ) : (
              <EmptyCurrentRankingListRow
                key={`current-ranking-empty-${rank}`}
                index={index}
                rank={rank}
              />
            ),
          )}
        </ol>
      </div>
    </section>
  );
}

function CurrentRankingListRow({
  index,
  record,
}: {
  index: number;
  record: RankedChallengeRecord;
}) {
  const rankTheme = getCurrentRankingRankTheme(record.rank);

  return (
    <li
      className={`current-ranking-row ${rankTheme} grid items-center`}
      style={
        {
          "--current-ranking-delay": `${Math.min(index, 12) * 28}ms`,
        } as CSSProperties
      }
    >
      <span className="current-ranking-rank font-display">{record.rank}</span>
      <span className="current-ranking-name min-w-0 truncate font-bold">
        {record.participant}
      </span>
      <span className="current-ranking-value shrink-0 text-right font-black">
        <MetricText value={formatRankingRecordValue(record)} />
      </span>
    </li>
  );
}

function EmptyCurrentRankingListRow({
  index,
  rank,
}: {
  index: number;
  rank: number;
}) {
  const rankTheme = getCurrentRankingRankTheme(rank);

  return (
    <li
      className={`current-ranking-row current-ranking-row--empty ${rankTheme} grid items-center`}
      style={
        {
          "--current-ranking-delay": `${Math.min(index, 12) * 28}ms`,
        } as CSSProperties
      }
    >
      <span className="current-ranking-rank font-display">{rank}</span>
      <span className="current-ranking-name min-w-0 truncate font-display">
        -
      </span>
      <span className="current-ranking-value shrink-0 text-right">-</span>
    </li>
  );
}

function getCurrentRankingRankTheme(rank: number) {
  if (rank === 1) {
    return "current-ranking-row--gold";
  }

  if (rank === 2) {
    return "current-ranking-row--silver";
  }

  if (rank === 3) {
    return "current-ranking-row--bronze";
  }

  return "";
}

function ResultView({
  countdown,
  rankingSnapshot,
  session,
  onRestart,
}: {
  countdown: number;
  rankingSnapshot: RankingSnapshot | null;
  session: MachineSession;
  onRestart: () => void;
}) {
  const resultValue =
    session.challengeType === "time"
      ? formatMeters(session.distance)
      : formatSeconds(session.elapsedTime, 2);
  const currentRank = rankingSnapshot?.currentRank ?? null;
  const isNewRecord = currentRank === 1;
  const challengeMetricLabel =
    session.challengeType === "time"
      ? "\ucc4c\ub9b0\uc9c0 \uc2dc\uac04"
      : "\ubaa9\ud45c \uac70\ub9ac";
  const challengeMetricValue =
    session.challengeType === "time"
      ? formatSeconds(session.targetTime ?? 0, 0)
      : formatMeters(session.targetDistance ?? session.distance);
  const recordMetricLabel =
    session.challengeType === "time" ? COPY.finalRecord : COPY.record;
  const resultScoreUnits = getMetricTextWidthUnits(resultValue);

  return (
    <section className="result-arena result-shell fixed inset-0 text-white">
      <div className="result-layout relative z-10 mx-auto grid h-full">
        <div
          className={`result-panels grid min-h-0 items-stretch ${
            rankingSnapshot ? "result-panels--ranked" : "result-panels--solo"
          }`}
        >
          <div className="result-panel result-score-column min-h-0 rounded-[2rem] border border-white/15">
            <div className="result-score-heading flex flex-col items-center">
              <div className="result-kicker-wrap flex items-center justify-center">
                <p className="font-display result-kicker font-black italic text-white">
                  YOUR SCORE
                </p>
              </div>

              <span
                aria-hidden="true"
                className="result-title-underline block"
              />
            </div>

            <div className="result-score-main text-center">
              <p
                className="font-score result-score-glow font-black italic leading-none tracking-normal"
                style={
                  {
                    "--result-score-units": resultScoreUnits,
                  } as CSSProperties
                }
              >
                <MetricText value={resultValue} unitClassName="result-score-unit" />
              </p>
              {isNewRecord ? (
                <p className="result-record-badge mx-auto inline-flex items-center rounded-full border border-[var(--color-brand-yellow)] bg-black/50 font-black text-[var(--color-brand-yellow)]">
                  <span className="font-display">NEW RECORD</span>
                </p>
              ) : null}
            </div>

            <div className="result-metrics grid grid-cols-2 border-t border-white/15 text-left">
              <ResultMetric
                icon={<Timer aria-hidden="true" size={32} strokeWidth={1.6} />}
                label={challengeMetricLabel}
                value={challengeMetricValue}
              />
              <ResultMetric
                icon={<Flag aria-hidden="true" size={32} strokeWidth={1.6} />}
                label={recordMetricLabel}
                value={resultValue}
              />
            </div>
            {!rankingSnapshot ? (
              <ResultCompletionControls
                countdown={countdown}
                onRestart={onRestart}
              />
            ) : null}
          </div>

          {rankingSnapshot ? (
            <aside className="result-panel result-ranking-column min-h-0 rounded-[2rem] border border-white/15">
              <div className="result-ranking-heading flex items-center justify-center">
                <Crown
                  aria-hidden="true"
                  className="result-title-icon"
                  size={36}
                  strokeWidth={1.8}
                />
                <p className="font-display result-ranking-title font-black italic text-white">
                  {COPY.topTwentyRanking}
                </p>
              </div>
              <ResultRankingRows
                currentRank={currentRank}
                records={rankingSnapshot.topRecords}
                session={session}
              />
              <ResultCompletionControls
                countdown={countdown}
                onRestart={onRestart}
              />
            </aside>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function ResultCompletionControls({
  countdown,
  onRestart,
}: {
  countdown: number;
  onRestart: () => void;
}) {
  return (
    <div className="result-completion">
      <div className="result-completion-content">
        <p className="result-completion-copy flex items-center font-bold text-neutral-300">
          <Clock
            aria-hidden="true"
            className="text-neutral-300"
            size={27}
            strokeWidth={1.8}
          />
          <span>
            {countdown}
            {SECOND_SUFFIX}
            {" \ud6c4 \uba54\uc778 \ud654\uba74\uc73c\ub85c \ub3cc\uc544\uac11\ub2c8\ub2e4"}
          </span>
        </p>
        <button
          type="button"
          className="result-completion-button rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] font-black text-black"
          onClick={onRestart}
        >
          {COPY.complete}
        </button>
      </div>
    </div>
  );
}

function ResultMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="result-metric flex min-w-0 items-center">
      <span className="result-metric-icon shrink-0">{icon}</span>
      <span className="min-w-0">
        <p className="result-metric-label font-bold text-neutral-400">{label}</p>
        <p className="result-metric-value mt-1 truncate font-black text-white">
          <MetricText value={value} />
        </p>
      </span>
    </div>
  );
}

function getMetricTextWidthUnits(value: string) {
  const match = value.match(/^(\d+(?:\.\d+)?)(.*)$/);

  if (!match) {
    return Math.max(value.length * 0.72, 1);
  }

  const [, number, unit] = match;
  const digitWidth = number.replace(".", "").length * 0.72;
  const decimalWidth = number.includes(".") ? 0.28 : 0;
  const unitWidth = unit ? Math.max(unit.length * 0.44, 0.44) : 0;

  return Math.max(digitWidth + decimalWidth + unitWidth, 1);
}

function MetricText({
  value,
  unitClassName = "",
}: {
  value: string;
  unitClassName?: string;
}) {
  const match = value.match(/^(\d+(?:\.\d+)?)(.*)$/);

  if (!match) {
    return <span className="font-score">{value}</span>;
  }

  const [, number, unit] = match;
  const unitFontClass = /[^\x00-\x7F]/.test(unit) ? "font-ko" : "font-score";

  return (
    <>
      <span className="font-score">{number}</span>
      {unit ? (
        <span className={`${unitFontClass} ${unitClassName}`.trim()}>
          {unit}
        </span>
      ) : null}
    </>
  );
}

function formatRankingRecordValue(record: ChallengeRecord) {
  return record.challengeType === "distance"
    ? formatSeconds(record.elapsedTime, 2)
    : formatMeters(record.distance);
}

function formatRankingSessionValue(session: MachineSession) {
  return session.challengeType === "distance"
    ? formatSeconds(session.elapsedTime, 2)
    : formatMeters(session.distance);
}

function getRankingRowDelay(index: number) {
  return `${420 + Math.min(index, RANKING_ROW_ANIMATION_LIMIT) * 34}ms`;
}

function ResultRankingRows({
  currentRank,
  records,
  session,
}: {
  currentRank: number | null;
  records: RankedChallengeRecord[];
  session: MachineSession;
}) {
  const rankingSlots = Array.from({ length: VISIBLE_RANKING_LIMIT }, (_, index) => ({
    index,
    record: records[index] ?? null,
    rank: index + 1,
  }));

  return (
    <>
      <ol className="result-ranking-list grid">
        {rankingSlots.map(({ index, rank, record }) =>
          record ? (
            <ResultRankingRow
              key={`${record.createdAt}-${record.participant}`}
              index={index}
              record={record}
            />
          ) : (
            <EmptyRankingRow key={`empty-rank-${rank}`} index={index} rank={rank} />
          ),
        )}
      </ol>

      <CurrentRankingRow currentRank={currentRank} session={session} />
    </>
  );
}

function CurrentRankingRow({
  currentRank,
  session,
}: {
  currentRank: number | null;
  session: MachineSession;
}) {
  const currentRankLabel =
    currentRank === null ? "-" : `${currentRank}${COPY.rankSuffix}`;

  return (
    <div
      className="result-ranking-current result-ranking-row ranking-row--you"
      style={
        {
          "--ranking-row-delay": getRankingRowDelay(VISIBLE_RANKING_LIMIT),
        } as CSSProperties
      }
    >
      <span className="result-rank-number result-rank-number--you-label">YOU</span>
      <span className="font-display result-current-rank-label min-w-0 flex-1 truncate">
        {currentRankLabel}
      </span>
      <span className="shrink-0">
        <MetricText value={formatRankingSessionValue(session)} />
      </span>
    </div>
  );
}

function EmptyRankingRow({ index, rank }: { index: number; rank: number }) {
  return (
    <li
      className="ranking-row result-ranking-row ranking-row--empty"
      style={
        {
          "--ranking-row-delay": getRankingRowDelay(index),
        } as CSSProperties
      }
    >
      <span className="result-rank-number">{rank}</span>
      <span className="font-display min-w-0 flex-1 truncate">-</span>
      <span className="shrink-0">-</span>
    </li>
  );
}

function ResultRankingRow({
  index,
  record,
}: {
  index: number;
  record: RankedChallengeRecord;
}) {
  const rankTheme =
    record.rank === 1
      ? "ranking-row--gold"
      : record.rank === 2
        ? "ranking-row--silver"
        : record.rank === 3
          ? "ranking-row--bronze"
          : "";

  return (
    <li
      className={`ranking-row result-ranking-row ${rankTheme}`}
      style={
        {
          "--ranking-row-delay": getRankingRowDelay(index),
        } as CSSProperties
      }
    >
      <span className="result-rank-number">{record.rank}</span>
      <span className="font-display min-w-0 flex-1 truncate">
        {record.participant}
      </span>
      <span className="shrink-0">
        <MetricText value={formatRankingRecordValue(record)} />
      </span>
    </li>
  );
}
