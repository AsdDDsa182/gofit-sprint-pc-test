"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import { Clock, Crown, Flag, Settings, SportShoe, Timer } from "lucide-react";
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
  createMockDistanceSource,
  formatMeters,
  formatSeconds,
  matchesChallengeRecord,
  normalizeChallengeRecord,
  rankChallengeRecords,
} from "@/lib/challenge";

const COPY = {
  settings: "\uc124\uc815",
  nickname: "\ub2c9\ub124\uc784",
  start: "\uc900\ube44\ud558\uae30",
  namePlaceholder: "\uc774\ub984\uc744 \uc785\ub825\ud558\uc138\uc694",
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
  topFiveRanking: "TOP 5 RANKING",
  settingsTitle: "\uc124\uc815 \ud654\uba74",
  challengeSettings: "\ucc4c\ub9b0\uc9c0 \uc124\uc815",
  idleScreenSettings: "\ub300\uae30\ud654\uba74 \uc124\uc815",
  challengeScreenSettings: "\ucc4c\ub9b0\uc9c0 \ud654\uba74 \uc124\uc815",
  backgroundVideoSettings: "\ubc30\uacbd \uc601\uc0c1 \uc124\uc815",
  idleMediaSettings: "\ub300\uae30\ud654\uba74 \ubbf8\ub514\uc5b4",
  challengeMediaSettings: "\ucc4c\ub9b0\uc9c0 \ubc30\uacbd \ubbf8\ub514\uc5b4",
  videoFile: "\uc601\uc0c1 \ud30c\uc77c",
  mediaFile: "\ubbf8\ub514\uc5b4 \ud30c\uc77c",
  selectVideo: "\uc601\uc0c1 \uc120\ud0dd",
  selectMedia: "\uc0ac\uc9c4/\uc601\uc0c1 \uc120\ud0dd",
  remove: "\uc0ad\uc81c",
  backgroundVideoUse: "\ubc30\uacbd \uc601\uc0c1 \uc0ac\uc6a9",
  idleScreenUse: "\ub300\uae30\ud654\uba74 \uc0ac\uc6a9",
  challengeMediaUse: "\ucc4c\ub9b0\uc9c0 \ubc30\uacbd \uc0ac\uc6a9",
  hideMetricUntilWarning: "\uacbd\uace0 \uad6c\uac04 \uc804\uae4c\uc9c0 \uc22b\uc790 \uc228\uae30\uae30",
  hideMetricUntilWarningHint:
    "\uc2dc\uac04 \ucc4c\ub9b0\uc9c0\ub294 10\ucd08, \uac70\ub9ac \ucc4c\ub9b0\uc9c0\ub294 10m \ub0a8\uc744 \ub54c\ubd80\ud130\ub9cc \uae30\ub85d\uc744 \ubcf4\uc5ec\uc90d\ub2c8\ub2e4.",
  noVideoSelected: "\uc120\ud0dd\ub41c \uc601\uc0c1\uc774 \uc5c6\uc2b5\ub2c8\ub2e4",
  noMediaSelected: "\uc120\ud0dd\ub41c \ubbf8\ub514\uc5b4\uac00 \uc5c6\uc2b5\ub2c8\ub2e4",
  localVideoHint:
    "\ud0dc\ube14\ub9bf \ub610\ub294 PC\uc5d0 \uc800\uc7a5\ub41c \uc601\uc0c1\uc744 \uc120\ud0dd\ud569\ub2c8\ub2e4.",
  localMediaHint:
    "\ud0dc\ube14\ub9bf \ub610\ub294 PC\uc5d0 \uc800\uc7a5\ub41c \uc0ac\uc9c4\uc774\ub098 \uc601\uc0c1\uc744 \uc120\ud0dd\ud569\ub2c8\ub2e4.",
  idleTouchPrompt: "\ud654\uba74\uc744 \ud130\uce58\ud574\uc8fc\uc138\uc694",
  recommendedSpec: "\uad8c\uc7a5 \uc0ac\uc591",
  recommendedResolution: "\ud574\uc0c1\ub3c4 1920 x 1080",
  recommendedFormat: "\ud30c\uc77c \ud615\uc2dd MP4, WebM, JPG, PNG",
  recommendedDuration: "\uad8c\uc7a5 \uae38\uc774 10\ucd08 ~ 60\ucd08",
  rankingReset: "\ub7ad\ud0b9 \ucd08\uae30\ud654",
  change: "\ubcc0\uacbd\ud558\uae30",
  cancel: "\ucde8\uc18c",
  closeSettings: "\uc124\uc815 \ub2eb\uae30",
  saveSettings: "\uc800\uc7a5\ud558\uae30",
  rankingResetWarning:
    "\ucc4c\ub9b0\uc9c0\ub97c \ubcc0\uacbd\ud558\uba74 \uc804\uccb4 \ub7ad\ud0b9 \uae30\ub85d\uc774 \ucd08\uae30\ud654\ub429\ub2c8\ub2e4. \ubcc0\uacbd\ud558\uc2dc\uaca0\uc2b5\ub2c8\uae4c?",
  rankingResetDetail:
    "\uae30\uc874 \uc21c\uc704\ub97c \uc720\uc9c0\ud558\ub824\uba74 \ucde8\uc18c\ub97c \uc120\ud0dd\ud558\uc138\uc694.",
  warmupTitle:
    "\ud2b8\ub808\ub4dc\ubc00\uc5d0\uc11c \ucc9c\ucc9c\ud788 \uc6cc\ubc0d\uc5c5\uc744 \uc2dc\uc791\ud574\uc8fc\uc138\uc694.",
  sensorChecking: "\uc13c\uc11c \uac10\uc9c0\uc911",
  sensorDetected: "\uc13c\uc11c \uac10\uc9c0\uc644\ub8cc",
} as const;

const SECOND_SUFFIX = "\ucd08";
const DEFAULT_TARGET_TIME = 42;
const DEFAULT_TARGET_DISTANCE = 300;
const RESULT_AUTO_RETURN_SECONDS = 20;
const RESULT_AUTO_RETURN_ENABLED = false;
const RANKING_STORAGE_KEY = "gofit-sprint.records.v1";
const RANKING_LIMIT = 10;
const VISIBLE_RANKING_LIMIT = 5;
const IDLE_SCREEN_TIMEOUT_MS = 30000;
const SENSOR_DETECTED_CONFIRMATION_MS = 2000;
const READY_HOLD_MS = 2000;
// Later replace this mock signal with the first valid RUNN sensor payload.
const MOCK_SENSOR_DETECTED = true;
const MOCK_SENSOR_DETECTION_DELAY_MS = 1000;
const LOGO_SRC = "/brand/gofit-sprint-logo.png";
const LOGO_ALT = "GOFIT SPRINT";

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

type ReadySensorState = "checking" | "detected" | "ready";
type SettingsCategory = "challenge" | "idle" | "challengeScreen";

type LocalMediaState = {
  fileName: string;
  fileSize: number;
  fileType: string;
  mediaType: "image" | "video";
  url: string;
};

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
  draftTime: string,
  draftDistance: string,
): ChallengeConfig {
  if (challengeType === "time") {
    return {
      challengeType: "time",
      targetTime: toPositiveNumber(draftTime, DEFAULT_TARGET_TIME),
      targetDistance: null,
    };
  }

  return {
    challengeType: "distance",
    targetTime: null,
    targetDistance: toPositiveNumber(draftDistance, DEFAULT_TARGET_DISTANCE),
  };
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
      ...rankedRecords.slice(0, RANKING_LIMIT).map(toStoredRecord),
    ],
  );

  return {
    currentRank,
    currentRecordCreatedAt: record.createdAt,
    topRecords: rankedRecords.slice(0, VISIBLE_RANKING_LIMIT),
  };
}

export default function Home() {
  const [stage, setStage] = useState<GameStage>("setup");
  const [nickname, setNickname] = useState("");
  const [config, setConfig] = useState<ChallengeConfig>(DEFAULT_CONFIG);
  const [session, setSession] = useState<MachineSession | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [draftType, setDraftType] = useState<ChallengeType>(
    DEFAULT_CONFIG.challengeType,
  );
  const [draftTime, setDraftTime] = useState(String(DEFAULT_TARGET_TIME));
  const [draftDistance, setDraftDistance] = useState(
    String(DEFAULT_TARGET_DISTANCE),
  );
  const [settingsCategory, setSettingsCategory] =
    useState<SettingsCategory>("challenge");
  const [idleScreenMedia, setIdleScreenMedia] =
    useState<LocalMediaState | null>(null);
  const [isIdleScreenEnabled, setIsIdleScreenEnabled] =
    useState(true);
  const [isIdleScreenVisible, setIsIdleScreenVisible] = useState(false);
  const [challengeScreenMedia, setChallengeScreenMedia] =
    useState<LocalMediaState | null>(null);
  const [isChallengeMediaEnabled, setIsChallengeMediaEnabled] =
    useState(true);
  const [hideMetricUntilWarning, setHideMetricUntilWarning] = useState(false);
  const [pendingChallengeType, setPendingChallengeType] =
    useState<ChallengeType | null>(null);
  const [countdownValue, setCountdownValue] = useState(3);
  const [resultCountdown, setResultCountdown] = useState(
    RESULT_AUTO_RETURN_SECONDS,
  );
  const [rankingSnapshot, setRankingSnapshot] =
    useState<RankingSnapshot | null>(null);
  const [readySensorState, setReadySensorState] =
    useState<ReadySensorState>("checking");
  const sessionRef = useRef<MachineSession | null>(null);
  const hasSavedResultRef = useRef(false);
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

  function startChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canStart) {
      return;
    }

    setIsSettingsOpen(false);
    setRankingSnapshot(null);
    setReadySensorState("checking");
    hasSavedResultRef.current = false;
    setSession(createInitialSession(trimmedNickname, config));
    setStage("ready");
  }

  function syncDraftFromConfig(nextConfig = config) {
    setDraftType(nextConfig.challengeType);
    setDraftTime(String(nextConfig.targetTime ?? DEFAULT_TARGET_TIME));
    setDraftDistance(
      String(nextConfig.targetDistance ?? DEFAULT_TARGET_DISTANCE),
    );
  }

  function openSettings() {
    syncDraftFromConfig();
    setPendingChallengeType(null);
    setIsSettingsOpen(true);
  }

  function saveSettings() {
    const nextConfig = createDraftConfig(draftType, draftTime, draftDistance);

    setConfig(nextConfig);
    syncDraftFromConfig(nextConfig);
    setRankingSnapshot(null);
    setIsSettingsOpen(false);
  }

  function requestDraftTypeChange(nextType: ChallengeType) {
    if (nextType === draftType) {
      return;
    }

    setPendingChallengeType(nextType);
  }

  function confirmDraftTypeChange() {
    if (!pendingChallengeType) {
      return;
    }

    writeRankingRecords([]);
    setRankingSnapshot(null);
    setDraftType(pendingChallengeType);
    setPendingChallengeType(null);
  }

  function cancelDraftTypeChange() {
    setPendingChallengeType(null);
  }

  function closeSettings() {
    setPendingChallengeType(null);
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

  function resetChallenge() {
    setStage("setup");
    setSession(null);
    setNickname("");
    setCountdownValue(3);
    setResultCountdown(RESULT_AUTO_RETURN_SECONDS);
    setRankingSnapshot(null);
    setReadySensorState("checking");
    hasSavedResultRef.current = false;
  }

  function endChallenge() {
    resetChallenge();
  }

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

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
      stage === "setup" && !isSettingsOpen && isIdleScreenEnabled;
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
  }, [stage, isSettingsOpen, isIdleScreenEnabled]);

  useEffect(() => {
    if (stage !== "ready") {
      return;
    }

    setReadySensorState("checking");

    if (!MOCK_SENSOR_DETECTED) {
      return;
    }

    let readyTimer: number | null = null;
    let countdownTimer: number | null = null;
    const sensorTimer = window.setTimeout(() => {
      setReadySensorState("detected");
      readyTimer = window.setTimeout(() => {
        setReadySensorState("ready");
        countdownTimer = window.setTimeout(() => {
          setStage("countdown");
        }, READY_HOLD_MS);
      }, SENSOR_DETECTED_CONFIRMATION_MS);
    }, MOCK_SENSOR_DETECTION_DELAY_MS);

    return () => {
      window.clearTimeout(sensorTimer);

      if (readyTimer !== null) {
        window.clearTimeout(readyTimer);
      }

      if (countdownTimer !== null) {
        window.clearTimeout(countdownTimer);
      }
    };
  }, [stage]);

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

    const distanceSource = createMockDistanceSource(baseSession.machineId);
    const startedAt = performance.now();
    const lastFrameAt = { current: startedAt };
    const animationFrame: { current: number | null } = { current: null };

    const finish = (finalDistance: number, finalElapsedTime: number) => {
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
      const deltaSeconds = Math.max(0, (now - lastFrameAt.current) / 1000);
      const elapsedTime = Math.max(0, (now - startedAt) / 1000);
      lastFrameAt.current = now;
      const distance = distanceSource.read(deltaSeconds, elapsedTime);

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

      animationFrame.current = window.requestAnimationFrame(tick);
    };

    animationFrame.current = window.requestAnimationFrame(tick);

    return () => {
      if (animationFrame.current !== null) {
        window.cancelAnimationFrame(animationFrame.current);
      }
    };
  }, [stage]);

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

    if (!RESULT_AUTO_RETURN_ENABLED) {
      return;
    }

    const countdownTimer = window.setInterval(() => {
      setResultCountdown((current) => Math.max(0, current - 1));
    }, 1000);

    const resultTimer = window.setTimeout(() => {
      setStage("setup");
      setSession(null);
      setNickname("");
      setCountdownValue(3);
      setResultCountdown(RESULT_AUTO_RETURN_SECONDS);
      setRankingSnapshot(null);
      hasSavedResultRef.current = false;
    }, RESULT_AUTO_RETURN_SECONDS * 1000);

    return () => {
      window.clearInterval(countdownTimer);
      window.clearTimeout(resultTimer);
    };
  }, [stage]);

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[var(--color-bg)] px-6 py-6 text-white antialiased">
      <div className="relative z-10">
        {canEndChallenge ? (
          <button
            type="button"
            className="fixed right-6 top-6 z-10 rounded-full border border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-5 py-3 text-lg font-bold text-red-200"
            onClick={endChallenge}
          >
            {COPY.endChallenge}
          </button>
        ) : null}

      {isSetup && isSettingsOpen ? (
        <SettingsView
          draftDistance={draftDistance}
          draftTime={draftTime}
          draftType={draftType}
          idleScreenMedia={idleScreenMedia}
          isChallengeMediaEnabled={isChallengeMediaEnabled}
          isIdleScreenEnabled={isIdleScreenEnabled}
          challengeScreenMedia={challengeScreenMedia}
          hideMetricUntilWarning={hideMetricUntilWarning}
          onDraftDistanceChange={setDraftDistance}
          onDraftTimeChange={setDraftTime}
          onDraftTypeChange={requestDraftTypeChange}
          onChallengeMediaChange={handleChallengeScreenMediaChange}
          onChallengeMediaRemove={removeChallengeScreenMedia}
          onChallengeMediaToggle={setIsChallengeMediaEnabled}
          onHideMetricUntilWarningToggle={setHideMetricUntilWarning}
          onIdleMediaChange={handleIdleScreenMediaChange}
          onIdleMediaRemove={removeIdleScreenMedia}
          onIdleScreenToggle={setIsIdleScreenEnabled}
          onCancelChallengeTypeChange={cancelDraftTypeChange}
          onCategoryChange={setSettingsCategory}
          onClose={closeSettings}
          onConfirmChallengeTypeChange={confirmDraftTypeChange}
          onSave={saveSettings}
          activeCategory={settingsCategory}
          pendingChallengeType={pendingChallengeType}
        />
      ) : null}

      {isSetup && !isSettingsOpen ? (
        <>
          <button
            type="button"
            aria-label={COPY.settings}
            title={COPY.settings}
            className="fixed right-6 top-6 z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] text-white disabled:text-neutral-600"
            onClick={openSettings}
          >
            <Settings aria-hidden="true" size={24} strokeWidth={2.2} />
          </button>

          <section className="home-screen mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-4xl flex-col items-center justify-center text-center">
            <form
              className="flex w-full flex-col items-center"
              onSubmit={startChallenge}
            >
              <div className="mb-8 flex w-full max-w-xl items-center justify-center gap-5">
                <span className="h-px flex-1 bg-[var(--color-brand-yellow)]" />
                <p className="font-display text-xs font-bold uppercase tracking-[0.55em] text-neutral-300">
                  CHALLENGE YOUR LIMIT
                </p>
                <span className="h-px flex-1 bg-[var(--color-brand-yellow)]" />
              </div>

              <Image
                src={LOGO_SRC}
                alt={LOGO_ALT}
                width={250}
                height={100}
                priority
                className="home-logo h-auto w-[min(34rem,78vw)]"
              />

              <input
                aria-label={COPY.nickname}
                className="mt-20 w-full max-w-xl rounded-3xl border border-[var(--color-brand-yellow)] bg-[var(--color-panel)] px-8 py-6 text-center text-3xl font-bold text-white outline-none placeholder:text-neutral-500"
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                placeholder={COPY.namePlaceholder}
                autoComplete="off"
              />

              <button
                type="submit"
                disabled={!canStart}
                className="mt-8 flex w-full max-w-xl items-center justify-center gap-10 rounded-3xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-8 py-6 text-4xl font-black text-black disabled:border-[var(--color-line)] disabled:bg-[var(--color-panel-muted)] disabled:text-neutral-600"
              >
                <span>{COPY.start}</span>
                <span className="font-display text-5xl leading-none">&gt;</span>
              </button>
            </form>
          </section>
        </>
      ) : null}

      {stage === "ready" ? (
        <ReadyView sensorState={readySensorState} />
      ) : null}
      {stage === "countdown" ? (
        <CenteredText key={countdownValue}>{countdownValue}</CenteredText>
      ) : null}
      {stage === "go" ? <CenteredText>GO</CenteredText> : null}

      {stage === "running" && session ? (
        <RunningView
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
          onRestart={resetChallenge}
        />
      ) : null}
      </div>
      {isIdleScreenVisible ? (
        <IdleScreen media={idleScreenMedia} onDismiss={() => setIsIdleScreenVisible(false)} />
      ) : null}
    </main>
  );
}

function MediaFill({
  className = "h-full w-full object-cover",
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
      className="idle-screen fixed inset-0 z-40 flex items-end justify-center overflow-hidden bg-black p-10"
      onPointerDown={onDismiss}
    >
      {media ? (
        <MediaFill className="absolute inset-0 h-full w-full object-cover" media={media} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          <Image
            src={LOGO_SRC}
            alt={LOGO_ALT}
            width={250}
            height={100}
            priority
            className="h-auto w-[min(34rem,72vw)]"
          />
        </div>
      )}
      <div className="absolute inset-0 bg-black/20" />
      <p className="relative z-10 rounded-3xl border border-[var(--color-brand-yellow)] bg-black px-10 py-5 text-3xl font-black text-white">
        {COPY.idleTouchPrompt}
      </p>
    </section>
  );
}

function CenteredText({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex min-h-[calc(100vh-3rem)] items-center justify-center text-center">
      <p className="font-display stage-hero text-9xl font-black leading-none tracking-normal sm:text-[12rem] md:text-[15rem] lg:text-[18rem]">
        {children}
      </p>
    </section>
  );
}

function ReadyView({ sensorState }: { sensorState: ReadySensorState }) {
  if (sensorState !== "ready") {
    return <WarmupSensorView sensorState={sensorState} />;
  }

  return (
    <section className="flex min-h-[calc(100vh-3rem)] flex-col items-center justify-center overflow-hidden text-center">
      <p className="font-display stage-hero text-9xl font-black leading-none tracking-normal sm:text-[12rem] md:text-[15rem] lg:text-[18rem]">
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
  const isDetected = sensorState === "detected";

  return (
    <section className="ready-warmup-screen flex min-h-[calc(100vh-3rem)] items-center justify-center overflow-hidden">
      <div className="ready-warmup-content grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center">
        <div className="ready-warmup-copy">
          <p className="font-display text-sm font-black uppercase tracking-[0.55em] text-[var(--color-brand-yellow)]">
            SENSOR CHECK
          </p>
          <h1 className="mt-6 max-w-4xl text-4xl font-black leading-tight text-white md:text-5xl">
            {COPY.warmupTitle}
          </h1>
          <p
            className={`ready-warmup-status mt-7 text-2xl font-black leading-snug md:text-3xl ${
              isDetected ? "ready-warmup-status--detected" : ""
            }`}
          >
            {isDetected ? COPY.sensorDetected : COPY.sensorChecking}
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
      aria-label="GOFIT SPRINT FINISH animation"
      className="finish-stage"
    >
      <div className="finish-track-bed" aria-hidden="true" />
      <div className="finish-opening-swipe" aria-hidden="true" />
      <div className="finish-opening-kicker" aria-hidden="true" />

      <div className="finish-broadcast-stinger" aria-hidden="true">
        <svg
          className="finish-speed-lines"
          viewBox="0 0 1200 700"
          preserveAspectRatio="none"
        >
          <path className="finish-speed-line finish-yellow" d="M-40 315 H520" />
          <path className="finish-speed-line finish-white" d="M1220 372 H680" />
          <path
            className="finish-speed-line finish-yellow finish-delayed"
            d="M-40 430 L490 360"
          />
          <path
            className="finish-speed-line finish-white finish-delayed"
            d="M1220 245 L710 330"
          />
          <path
            className="finish-speed-line finish-rail-top"
            d="M90 210 H1110"
          />
          <path
            className="finish-speed-line finish-rail-bottom"
            d="M90 492 H1110"
          />
        </svg>

        <div className="finish-title-assembly">
          <div className="finish-rail finish-rail-top" />
          <div className="finish-rail finish-rail-bottom" />
          <div className="finish-plate" />
          <div className="finish-accent-block finish-accent-left" />
          <div className="finish-accent-block finish-accent-right" />
        </div>

        <div className="finish-exit-swipe finish-exit-top" />
        <div className="finish-exit-swipe finish-exit-bottom" />
      </div>

      <div className="finish-lockup">
        <div className="finish-mask">
          <h1 aria-label="FINISH" className="finish-title">
            FINISH
          </h1>
        </div>
      </div>
    </section>
  );
}

function SettingsView({
  activeCategory,
  challengeScreenMedia,
  draftDistance,
  draftTime,
  draftType,
  hideMetricUntilWarning,
  idleScreenMedia,
  isChallengeMediaEnabled,
  isIdleScreenEnabled,
  onChallengeMediaChange,
  onChallengeMediaRemove,
  onChallengeMediaToggle,
  onCancelChallengeTypeChange,
  onCategoryChange,
  onClose,
  onConfirmChallengeTypeChange,
  onDraftDistanceChange,
  onDraftTimeChange,
  onDraftTypeChange,
  onHideMetricUntilWarningToggle,
  onIdleMediaChange,
  onIdleMediaRemove,
  onIdleScreenToggle,
  onSave,
  pendingChallengeType,
}: {
  activeCategory: SettingsCategory;
  challengeScreenMedia: LocalMediaState | null;
  draftDistance: string;
  draftTime: string;
  draftType: ChallengeType;
  hideMetricUntilWarning: boolean;
  idleScreenMedia: LocalMediaState | null;
  isChallengeMediaEnabled: boolean;
  isIdleScreenEnabled: boolean;
  onChallengeMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onChallengeMediaRemove: () => void;
  onChallengeMediaToggle: (value: boolean) => void;
  onCancelChallengeTypeChange: () => void;
  onCategoryChange: (category: SettingsCategory) => void;
  onClose: () => void;
  onConfirmChallengeTypeChange: () => void;
  onDraftDistanceChange: (value: string) => void;
  onDraftTimeChange: (value: string) => void;
  onDraftTypeChange: (value: ChallengeType) => void;
  onHideMetricUntilWarningToggle: (value: boolean) => void;
  onIdleMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onIdleMediaRemove: () => void;
  onIdleScreenToggle: (value: boolean) => void;
  onSave: () => void;
  pendingChallengeType: ChallengeType | null;
}) {
  return (
    <section
      className="fixed inset-0 z-30 flex items-center justify-center bg-[var(--color-bg)] px-8 py-10 text-white"
      onClick={onClose}
    >
      <div
        className="relative grid h-[min(35rem,calc(100vh-8rem))] w-full max-w-5xl grid-cols-[12rem_minmax(0,1fr)] overflow-hidden rounded-[2rem] border border-[var(--color-line)] bg-[var(--color-bg)]"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label={COPY.closeSettings}
          className="absolute right-5 top-5 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-line)] bg-[var(--color-panel)] text-2xl font-black text-white"
          onClick={onClose}
        >
          X
        </button>

        {pendingChallengeType ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg)] px-8">
            <div className="w-full max-w-xl rounded-[2rem] border border-[var(--color-brand-yellow)] bg-[var(--color-panel)] p-8 text-center">
              <p className="text-4xl font-black">{COPY.rankingReset}</p>
              <p className="mt-5 text-xl font-bold text-neutral-200">
                {COPY.rankingResetWarning}
              </p>
              <p className="mt-2 text-base font-bold text-neutral-500">
                {COPY.rankingResetDetail}
              </p>
              <div className="mt-8 grid grid-cols-2 gap-4">
                <button
                  type="button"
                  className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel-muted)] px-6 py-4 text-2xl font-black text-white"
                  onClick={onCancelChallengeTypeChange}
                >
                  {COPY.cancel}
                </button>
                <button
                  type="button"
                  className="rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-6 py-4 text-2xl font-black text-black"
                  onClick={onConfirmChallengeTypeChange}
                >
                  {COPY.change}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <aside className="flex min-h-0 flex-col border-r border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-6">
          <Image
            src={LOGO_SRC}
            alt={LOGO_ALT}
            width={250}
            height={100}
            priority
            className="mb-8 h-auto w-32"
          />

          <nav className="grid gap-3">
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
          </nav>

          <div className="mt-auto rounded-2xl border border-[var(--color-line)] bg-[var(--color-bg)] px-4 py-3 text-sm font-bold text-neutral-400">
            GOFIT SPRINT
          </div>
        </aside>

        <div className="flex min-h-0 flex-col bg-[var(--color-bg)] px-7 py-5">
          <header className="mb-4 flex shrink-0 items-center border-b border-[var(--color-line)] pb-4 pr-14">
            <div>
              <p className="font-display text-sm font-black text-[var(--color-brand-yellow)]">
                SETTINGS
              </p>
              <h1 className="mt-1 text-3xl font-black leading-none">
                {COPY.settingsTitle}
              </h1>
            </div>
          </header>

          {activeCategory === "challenge" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-4">
                <p className="mb-2 text-base font-black text-neutral-200">
                  {COPY.challengeType}
                </p>
                <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <p className="mb-2 text-base font-black text-neutral-200">
                    {COPY.distanceOptions}
                  </p>
                  <div className="grid grid-cols-5 gap-3">
                    {DISTANCE_OPTIONS.map((option) => (
                      <OptionButton
                        key={option}
                        isSelected={draftDistance === String(option)}
                        onClick={() => onDraftDistanceChange(String(option))}
                      >
                        {option}m
                      </OptionButton>
                    ))}
                  </div>
                  <input
                    aria-label={COPY.customDistance}
                    className="mt-3 w-full rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-xl font-black text-white outline-none placeholder:text-neutral-600 focus:border-[var(--color-brand-yellow)]"
                    inputMode="numeric"
                    value={draftDistance}
                    onChange={(event) =>
                      onDraftDistanceChange(event.target.value)
                    }
                    placeholder={COPY.customInput}
                  />
                </div>
              ) : (
                <div>
                  <p className="mb-2 text-base font-black text-neutral-200">
                    {COPY.timeOptions}
                  </p>
                  <div className="grid grid-cols-4 gap-3">
                    {TIME_OPTIONS.map((option) => (
                      <OptionButton
                        key={option}
                        isSelected={draftTime === String(option)}
                        onClick={() => onDraftTimeChange(String(option))}
                      >
                        {option}
                        {SECOND_SUFFIX}
                      </OptionButton>
                    ))}
                  </div>
                  <input
                    aria-label={COPY.customTime}
                    className="mt-3 w-full rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3 text-xl font-black text-white outline-none placeholder:text-neutral-600 focus:border-[var(--color-brand-yellow)]"
                    inputMode="decimal"
                    value={draftTime}
                    onChange={(event) => onDraftTimeChange(event.target.value)}
                    placeholder={COPY.customInput}
                  />
                </div>
              )}

              <button
                type="button"
                className="mt-auto w-full rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-6 py-3 text-center text-2xl font-black text-black"
                onClick={onSave}
              >
                {COPY.saveSettings}
              </button>
            </div>
          ) : activeCategory === "idle" ? (
            <SettingsMediaPanel
              isEnabled={isIdleScreenEnabled}
              media={idleScreenMedia}
              onMediaChange={onIdleMediaChange}
              onMediaRemove={onIdleMediaRemove}
              onSave={onClose}
              onToggle={onIdleScreenToggle}
              title={COPY.idleMediaSettings}
              useLabel={COPY.idleScreenUse}
            />
          ) : (
            <SettingsMediaPanel
              isEnabled={isChallengeMediaEnabled}
              media={challengeScreenMedia}
              onMediaChange={onChallengeMediaChange}
              onMediaRemove={onChallengeMediaRemove}
              onSave={onClose}
              onToggle={onChallengeMediaToggle}
              title={COPY.challengeMediaSettings}
              useLabel={COPY.challengeMediaUse}
            >
              <ToggleSetting
                checked={hideMetricUntilWarning}
                description={COPY.hideMetricUntilWarningHint}
                label={COPY.hideMetricUntilWarning}
                onChange={onHideMetricUntilWarningToggle}
              />
            </SettingsMediaPanel>
          )}
        </div>
      </div>
    </section>
  );
}

function SettingsMediaPanel({
  children,
  isEnabled,
  media,
  onMediaChange,
  onMediaRemove,
  onSave,
  onToggle,
  title,
  useLabel,
}: {
  children?: React.ReactNode;
  isEnabled: boolean;
  media: LocalMediaState | null;
  onMediaChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onMediaRemove: () => void;
  onSave: () => void;
  onToggle: (value: boolean) => void;
  title: string;
  useLabel: string;
}) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)] gap-6">
      <div className="flex min-h-0 flex-col">
        <h2 className="mb-3 text-2xl font-black">{title}</h2>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-[var(--color-line)] bg-black">
          {media ? (
            <MediaFill className="h-full w-full object-contain" media={media} />
          ) : (
            <div className="flex h-full min-h-56 flex-col items-center justify-center gap-5 bg-black text-center">
              <Image
                src={LOGO_SRC}
                alt={LOGO_ALT}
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

        <div className="mt-4 grid grid-cols-2 gap-3">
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

      <div className="flex min-h-0 flex-col rounded-3xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
        <p className="text-lg font-black text-neutral-300">{COPY.mediaFile}</p>
        <p className="mt-2 break-all text-xl font-black text-white">
          {media?.fileName ?? COPY.noMediaSelected}
        </p>
        {media ? (
          <p className="mt-2 text-base font-bold text-neutral-400">
            {formatFileSize(media.fileSize)}
            {" \u00b7 "}
            {media.fileType}
          </p>
        ) : (
          <p className="mt-2 text-base font-bold text-neutral-400">
            {COPY.localMediaHint}
          </p>
        )}

        <div className="my-4 h-px bg-[var(--color-line)]" />

        <ToggleSetting
          checked={isEnabled}
          description={COPY.localMediaHint}
          label={useLabel}
          onChange={onToggle}
        />

        {children ? (
          <>
            <div className="my-4 h-px bg-[var(--color-line)]" />
            {children}
          </>
        ) : null}

        <div className="mt-4 rounded-2xl border border-[var(--color-line)] px-4 py-3">
          <p className="text-lg font-black">{COPY.recommendedSpec}</p>
          <ul className="mt-3 grid gap-2 text-sm font-bold text-neutral-400">
            <li>{COPY.recommendedResolution}</li>
            <li>{COPY.recommendedFormat}</li>
            <li>{COPY.recommendedDuration}</li>
          </ul>
        </div>

        <button
          type="button"
          className="mt-auto w-full rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-6 py-3 text-center text-2xl font-black text-black"
          onClick={onSave}
        >
          {COPY.saveSettings}
        </button>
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
    <div className="flex items-center justify-between gap-5">
      <div>
        <p className="text-xl font-black">{label}</p>
        <p className="mt-1 text-sm font-bold text-neutral-500">
          {description}
        </p>
      </div>
      <button
        type="button"
        className={`h-9 w-16 shrink-0 rounded-full border p-1 ${
          checked
            ? "border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)]"
            : "border-[var(--color-line)] bg-[var(--color-panel-muted)]"
        }`}
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
      >
        <span
          className={`block h-7 w-7 rounded-full bg-white ${
            checked ? "translate-x-7" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

function RunningView({
  hideMetricUntilWarning,
  media,
  session,
}: {
  hideMetricUntilWarning: boolean;
  media: LocalMediaState | null;
  session: MachineSession;
}) {
  if (session.challengeType === "distance") {
    const targetDistance = session.targetDistance ?? 0;
    const remainingDistance = Math.max(0, targetDistance - session.distance);
    const isWarning = Math.ceil(remainingDistance) <= 10;

    return (
      <RunningScoreboard
        integerDigits={getIntegerDigitCount(targetDistance)}
        isWarning={isWarning}
        media={media}
        showMetric={!hideMetricUntilWarning || isWarning}
        value={formatMeters(session.distance)}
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
      className={`rounded-2xl border px-4 py-4 text-left text-base font-black ${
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
      className={`min-h-12 rounded-2xl border px-4 py-3 text-center text-lg font-black sm:text-xl ${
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
  showMetric,
  value,
}: {
  integerDigits: number;
  isWarning: boolean;
  media: LocalMediaState | null;
  showMetric: boolean;
  value: string;
}) {
  return (
    <section className="relative mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col items-center justify-center overflow-hidden text-center">
      {media ? (
        <div className="absolute inset-0 z-0 overflow-hidden rounded-[2rem]">
          <MediaFill media={media} />
          <div className="absolute inset-0 bg-black/30" />
        </div>
      ) : null}
      {showMetric ? (
        <p
          className={`relative z-10 font-score running-value text-[8rem] font-bold leading-none tracking-normal sm:text-[13rem] md:text-[17rem] lg:text-[21rem] ${
            isWarning ? "text-red-500" : "text-white"
          }`}
        >
          <StableRunningMetricText integerDigits={integerDigits} value={value} />
        </p>
      ) : null}
    </section>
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
  const rankLabel =
    rankingSnapshot?.currentRank === null || !rankingSnapshot
      ? "-"
      : `${rankingSnapshot.currentRank}${COPY.rankSuffix}`;
  const currentRank = rankingSnapshot?.currentRank ?? null;
  const isCurrentInTopRecords =
    rankingSnapshot?.topRecords.some(
      (record) => record.createdAt === rankingSnapshot.currentRecordCreatedAt,
    ) ?? false;
  const shouldShowCurrentRankRow =
    rankingSnapshot !== null && currentRank !== null && !isCurrentInTopRecords;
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

  return (
    <section className="result-arena fixed inset-0 overflow-hidden px-8 py-7 text-white">
      <div className="relative z-10 mx-auto flex h-full max-w-[96rem] flex-col">
        <header className="flex shrink-0 items-center justify-between">
          <Image
            src={LOGO_SRC}
            alt={LOGO_ALT}
            width={250}
            height={100}
            priority
            className="result-logo h-auto w-48 sm:w-60"
          />
        </header>

        <div
          className={`result-board mt-5 grid min-h-0 flex-1 items-stretch gap-8 rounded-[2rem] border border-white/15 bg-black/55 p-6 backdrop-blur-sm sm:px-8 sm:py-6 lg:px-9 lg:py-5 ${
            rankingSnapshot
              ? "lg:grid-cols-[minmax(0,1fr)_minmax(24rem,0.9fr)]"
              : "mx-auto w-full max-w-4xl grid-cols-1"
          }`}
        >
          <div className="result-score-column min-h-0 border-white/10 lg:border-r lg:pr-9">
            <div className="result-score-heading flex flex-col items-center">
              <div className="result-kicker-wrap flex items-center justify-center">
                <p className="font-display result-kicker text-3xl font-black italic text-white sm:text-4xl">
                  YOUR SCORE
                </p>
              </div>

              <span
                aria-hidden="true"
                className="result-title-underline block"
              />
            </div>

            <div className="result-score-main text-center">
              <p className="font-score result-score-glow text-[clamp(6rem,14vw,12rem)] font-black italic leading-none tracking-normal">
                <MetricText value={resultValue} unitClassName="text-[0.42em]" />
              </p>
              {rankingSnapshot ? (
                <p className="result-rank-pill mx-auto mt-5 inline-flex items-center gap-4 rounded-full border border-[var(--color-brand-yellow)] bg-black/50 px-8 py-3 text-2xl font-black text-white">
                  <span>{COPY.currentRank}</span>
                  <span className="text-4xl text-[var(--color-brand-yellow)]">
                    <MetricText value={rankLabel} />
                  </span>
                </p>
              ) : null}
            </div>

            <div className="result-metrics grid grid-cols-2 border-t border-white/15 text-left">
              <ResultMetric
                icon={<Timer aria-hidden="true" size={40} strokeWidth={1.8} />}
                label={challengeMetricLabel}
                value={challengeMetricValue}
              />
              <ResultMetric
                icon={<Flag aria-hidden="true" size={40} strokeWidth={1.8} />}
                label={recordMetricLabel}
                value={resultValue}
              />
            </div>
          </div>

          {rankingSnapshot && rankingSnapshot.topRecords.length > 0 ? (
            <aside className="result-ranking-column min-h-0">
              <div className="result-ranking-heading flex items-center justify-center gap-4">
                <Crown
                  aria-hidden="true"
                  className="result-title-icon"
                  size={36}
                  strokeWidth={1.8}
                />
                <p className="font-display text-3xl font-black italic text-white sm:text-4xl">
                  {COPY.topFiveRanking}
                </p>
              </div>
              <ResultRankingRows
                currentRank={currentRank}
                currentRecordCreatedAt={rankingSnapshot.currentRecordCreatedAt}
                records={rankingSnapshot.topRecords}
                session={session}
                showCurrentRankRow={shouldShowCurrentRankRow}
              />
            </aside>
          ) : null}
        </div>

        <footer className="result-footer mt-4 flex shrink-0 items-center justify-center gap-10">
          <p className="flex items-center gap-3 text-xl font-bold text-neutral-300">
            <Clock
              aria-hidden="true"
              className="text-neutral-300"
              size={27}
              strokeWidth={1.8}
            />
            {RESULT_AUTO_RETURN_ENABLED ? (
              <span>
                {countdown}
                {SECOND_SUFFIX}
                {" \ud6c4 \uba54\uc778 \ud654\uba74\uc73c\ub85c \ub3cc\uc544\uac11\ub2c8\ub2e4"}
              </span>
            ) : (
              <span>{"\uc644\ub8cc\ub97c \ub204\ub974\uba74 \uba54\uc778 \ud654\uba74\uc73c\ub85c \ub3cc\uc544\uac11\ub2c8\ub2e4"}</span>
            )}
          </p>
          <button
            type="button"
            className="result-complete-button rounded-2xl border border-[var(--color-brand-yellow)] bg-[var(--color-brand-yellow)] px-20 py-4 text-4xl font-black text-black"
            onClick={onRestart}
          >
            {COPY.complete}
          </button>
        </footer>
      </div>
    </section>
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
        <p className="text-base font-bold text-neutral-400">{label}</p>
        <p className="result-metric-value mt-1 truncate font-black text-white">
          <MetricText value={value} />
        </p>
      </span>
    </div>
  );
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

function ResultRankingRows({
  currentRank,
  currentRecordCreatedAt,
  records,
  session,
  showCurrentRankRow,
}: {
  currentRank: number | null;
  currentRecordCreatedAt: string | null;
  records: RankedChallengeRecord[];
  session: MachineSession;
  showCurrentRankRow: boolean;
}) {
  return (
    <>
      <ol className="result-ranking-list grid">
        {records.map((record, index) => (
          <ResultRankingRow
            key={`${record.createdAt}-${record.participant}`}
            index={index}
            isCurrentRecord={currentRecordCreatedAt === record.createdAt}
            record={record}
          />
        ))}
      </ol>

      {showCurrentRankRow && currentRank !== null ? (
        <div
          className="result-ranking-current result-ranking-row ranking-row--you"
          style={
            {
              "--ranking-row-delay": `${820 + records.length * 70}ms`,
            } as CSSProperties
          }
        >
          <span className="result-rank-number">{currentRank}</span>
          <span className="font-display min-w-0 flex-1 truncate">YOU</span>
          <span className="shrink-0">
            <MetricText value={formatRankingSessionValue(session)} />
          </span>
        </div>
      ) : null}
    </>
  );
}

function ResultRankingRow({
  index,
  isCurrentRecord,
  record,
}: {
  index: number;
  isCurrentRecord: boolean;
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
      className={`ranking-row result-ranking-row ${rankTheme} ${
        isCurrentRecord ? "ranking-row--you" : ""
      }`}
      style={
        {
          "--ranking-row-delay": `${820 + index * 70}ms`,
        } as CSSProperties
      }
    >
      <span className="result-rank-number">{record.rank}</span>
      <span className="font-display min-w-0 flex-1 truncate">
        {isCurrentRecord ? "YOU" : record.participant}
      </span>
      <span className="shrink-0">
        <MetricText value={formatRankingRecordValue(record)} />
      </span>
    </li>
  );
}
