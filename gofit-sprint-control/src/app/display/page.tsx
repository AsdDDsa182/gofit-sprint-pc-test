"use client";

import { CSSProperties, memo, useEffect, useMemo, useRef, useState } from "react";
import { Clock, Crown, SportShoe } from "lucide-react";
import {
  formatDistance,
  formatSeconds,
  getChallengeLabel,
  normalizeDisplayLayout,
  rankRecords,
} from "../../lib/challenge";
import { useControlStore } from "../../lib/control-store";
import {
  ChallengeConfig,
  MachineState,
  MachineStatus,
  RankedRecord,
} from "../../lib/types";

const STATUS_LABEL: Record<MachineStatus, string> = {
  idle: "대기중",
  assigned: "대기중",
  autoWaiting: "AUTO",
  warmup: "워밍업",
  ready: "READY",
  countdown: "COUNT",
  go: "GO",
  running: "RUNNING",
  finish: "FINISH",
  finishExit: "FINISH",
  rankReveal: "RANK",
  rankingReveal: "RANKING",
  result: "RESULT",
  error: "ERROR",
};

const APP_STAGE_STATUSES = new Set<MachineStatus>([
  "warmup",
  "ready",
  "countdown",
  "go",
  "running",
  "finish",
  "finishExit",
  "rankReveal",
  "rankingReveal",
  "result",
]);

const RESULT_RETURN_SECONDS = 10;

function getStageText(machine: MachineState) {
  if (machine.status === "countdown") {
    return machine.countdownValue ? String(machine.countdownValue) : "3";
  }

  if (machine.status === "ready") {
    return "READY";
  }

  if (machine.status === "go") {
    return "GO";
  }

  if (machine.status === "finish") {
    return "FINISH";
  }

  return null;
}

function getRunningValue(machine: MachineState, config: ChallengeConfig) {
  if (config.challengeType === "time") {
    return Math.max(0, machine.remainingTime).toFixed(1);
  }

  return formatDistance(machine.distance);
}

function getRunningIntegerDigits(config: ChallengeConfig) {
  const targetValue =
    config.challengeType === "time" ? config.targetTime : config.targetDistance;

  return Math.max(
    config.challengeType === "time" ? 2 : 1,
    String(Math.max(0, Math.ceil(targetValue))).length,
  );
}

function getRunningProgress(machine: MachineState, config: ChallengeConfig) {
  if (config.challengeType === "time") {
    return config.targetTime > 0 ? machine.elapsedTime / config.targetTime : 0;
  }

  return config.targetDistance > 0
    ? machine.distance / config.targetDistance
    : 0;
}

function getFinalValue(machine: MachineState, config: ChallengeConfig) {
  if (config.challengeType === "time") {
    return formatDistance(machine.result?.distance ?? machine.distance);
  }

  return formatSeconds(machine.result?.elapsedTime ?? machine.elapsedTime);
}

function isWarningValue(machine: MachineState, config: ChallengeConfig) {
  if (machine.status !== "running") {
    return false;
  }

  if (config.challengeType === "time") {
    return machine.remainingTime <= 10;
  }

  return config.targetDistance - machine.distance <= 10;
}

function useResultReturnCountdown(machine: MachineState) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (machine.status !== "result") {
      return;
    }

    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);

    return () => window.clearInterval(timer);
  }, [machine.status, machine.updatedAt]);

  if (machine.status !== "result") {
    return RESULT_RETURN_SECONDS;
  }

  const updatedAt = Date.parse(machine.updatedAt);

  if (!Number.isFinite(updatedAt)) {
    return RESULT_RETURN_SECONDS;
  }

  const elapsedSeconds = Math.floor((now - updatedAt) / 1000);

  return Math.max(0, RESULT_RETURN_SECONDS - elapsedSeconds);
}

function MachineTile({
  machine,
  rank,
  rankedRecords,
}: {
  machine: MachineState;
  rank?: number;
  rankedRecords: RankedRecord[];
}) {
  const isAppStage = APP_STAGE_STATUSES.has(machine.status);

  return (
    <article
      className={[
        "display-machine-tile",
        isAppStage ? "display-machine-tile--app" : "display-machine-tile--idle",
      ].join(" ")}
    >
      {isAppStage ? (
        <section className="display-app-stage">
          <MachineBody
            machine={machine}
            rank={rank}
            rankedRecords={rankedRecords}
          />
        </section>
      ) : (
        <>
          <MachineHeader machine={machine} />
          <section className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
            <MachineBody
              machine={machine}
              rank={rank}
              rankedRecords={rankedRecords}
            />
          </section>
        </>
      )}
    </article>
  );
}

function MachineHeader({ machine }: { machine: MachineState }) {
  return (
    <header className="flex shrink-0 items-start justify-between gap-[clamp(0.5rem,1dvh,1rem)]">
      <div className="min-w-0">
        <div className="font-display text-[var(--display-kicker)] font-black text-[var(--color-yellow)]">
          MACHINE {machine.machineId}
        </div>
        <div className="mt-[0.45em] truncate text-[var(--display-name)] font-black leading-tight">
          {machine.participant ||
            (machine.status === "autoWaiting"
              ? "자동 시작 대기"
              : "참가자 배정 대기")}
        </div>
      </div>
      <div className="rounded-full border border-white/18 px-[1em] py-[0.45em] text-[var(--display-small)] font-black text-white/72">
        {STATUS_LABEL[machine.status]}
      </div>
    </header>
  );
}

function MachineBody({
  machine,
  rank,
  rankedRecords,
}: {
  machine: MachineState;
  rank?: number;
  rankedRecords: RankedRecord[];
}) {
  const config = machine.challengeConfig;
  const stageText = getStageText(machine);

  if (machine.status === "warmup") {
    return <WarmupView machine={machine} />;
  }

  if (machine.status === "ready") {
    return <ReadyStageView />;
  }

  if (machine.status === "finish" || machine.status === "finishExit") {
    return <DisplayFinishView isExiting={machine.status === "finishExit"} />;
  }

  if (stageText) {
    return <StageView machine={machine} stageText={stageText} />;
  }

  if (machine.status === "running") {
    return <RunningView machine={machine} config={config} />;
  }

  if (machine.status === "rankReveal") {
    return (
      <RankRevealView
        machine={machine}
        config={config}
        isNewRecord={rank === 1}
      />
    );
  }

  if (machine.status === "rankingReveal" || machine.status === "result") {
    return (
      <MachineRankingBoard
        machine={machine}
        rank={rank}
        rankedRecords={rankedRecords}
      />
    );
  }

  return <IdleView />;
}

function IdleView() {
  return (
    <div className="display-idle-view display-stage-enter">
      <div className="display-idle-title font-display">WAITING</div>
      <div className="display-idle-subtitle">대기중</div>
    </div>
  );
}
function WarmupView({ machine }: { machine: MachineState }) {
  return (
    <div className="display-warmup-card display-stage-enter">
      <div className="display-warmup-kicker font-display font-black uppercase text-[var(--color-yellow)]">
        SENSOR CHECK
      </div>
      <div className="display-warmup-icon" aria-hidden="true">
        <SportShoe size={156} strokeWidth={1.35} />
      </div>
      <div className="display-warmup-copy min-w-0">
        <div className="display-warmup-title font-black leading-tight text-white">
          워밍업을 시작해주세요!
        </div>
        <div
          className={[
            "display-warmup-status",
            machine.sensorReady ? "display-warmup-status--detected" : "",
          ].join(" ")}
        >
          {machine.sensorReady ? "센서 감지완료" : "센서 감지중"}
        </div>
        <div
          className={[
            "display-warmup-dots mt-[0.8em]",
            machine.sensorReady ? "display-warmup-dots--detected" : "",
          ].join(" ")}
        >
          <span className="display-warmup-dot" />
          <span className="display-warmup-dot" />
          <span className="display-warmup-dot" />
        </div>
      </div>
    </div>
  );
}
function ReadyStageView() {
  return (
    <div className="display-ready-stage display-stage-enter">
      <div className="display-ready-title font-display">READY</div>
      <div className="display-ready-arrow-flow" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <span
            key={index}
            className="display-ready-arrow"
            style={
              {
                "--display-ready-arrow-index": index,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

function DisplayFinishView({ isExiting = false }: { isExiting?: boolean }) {
  return (
    <section
      aria-label="GOFIT SPRINT FINISH"
      className={[
        "display-finish-stage",
        isExiting ? "display-finish-stage--exit" : "",
      ].join(" ")}
    >
      <div className="display-finish-lockup">
        <h1 aria-label="FINISH" className="display-finish-title">
          FINISH
        </h1>
      </div>
    </section>
  );
}

function StageView({
  machine,
  stageText,
}: {
  machine: MachineState;
  stageText: string;
}) {
  const isCountdown = machine.status === "countdown";
  const isWideStageText = stageText.length > 2;

  return (
    <div
      key={`${machine.status}-${machine.countdownValue ?? stageText}`}
      className="display-stage-screen display-stage-enter"
    >
      {isCountdown ? (
        <div className="display-countdown">
          <svg
            aria-hidden="true"
            className="display-countdown-ring"
            viewBox="0 0 100 100"
          >
            <g transform="rotate(-90 50 50)">
              <circle
                className="display-countdown-progress"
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
          <div
            className={[
              "display-countdown-number font-display",
              stageText === "1" ? "display-countdown-number--one" : "",
            ].join(" ")}
          >
            {stageText}
          </div>
        </div>
      ) : (
        <div
          className={[
            "display-stage-value font-display",
            isWideStageText ? "display-stage-value--wide" : "",
          ].join(" ")}
        >
          {stageText}
        </div>
      )}
    </div>
  );
}

function RunningView({
  machine,
  config,
}: {
  machine: MachineState;
  config: ChallengeConfig;
}) {
  const isWarning = isWarningValue(machine, config);
  const progress = Math.min(1, Math.max(0, getRunningProgress(machine, config)));

  return (
    <div className="display-running-stage display-stage-enter">
      <div className="display-running-shell">
        <p
          className={[
            "display-running-value font-display",
            isWarning ? "display-running-value--warning" : "",
          ].join(" ")}
        >
          <StableDisplayRunningMetricText
            integerDigits={getRunningIntegerDigits(config)}
            value={getRunningValue(machine, config)}
          />
        </p>
      </div>
      <DisplayRunningProgressBar isWarning={isWarning} progress={progress} />
    </div>
  );
}

function DisplayRunningProgressBar({
  isWarning,
  progress,
}: {
  isWarning: boolean;
  progress: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={[
        "display-running-progress",
        isWarning ? "display-running-progress--warning" : "",
      ].join(" ")}
    >
      <span className="display-running-progress-track">
        <span
          className="display-running-progress-fill"
          style={{ "--display-running-progress": progress } as CSSProperties}
        />
      </span>
    </div>
  );
}

function StableDisplayRunningMetricText({
  integerDigits,
  value,
}: {
  integerDigits: number;
  value: string;
}) {
  const match = value.match(/^(\d+)(?:\.(\d+))?(.*)$/);

  if (!match) {
    return <span>{value}</span>;
  }

  const [, integerPart, decimalPart, unit] = match;
  const safeIntegerDigits = Math.max(integerDigits, integerPart.length);
  const reservedMetricWidth =
    safeIntegerDigits * 0.72 +
    (decimalPart ? 0.28 + decimalPart.length * 0.72 : 0) +
    (unit ? 0.62 : 0);

  return (
    <span
      aria-label={value}
      className="display-running-metric"
      style={
        {
          "--display-running-metric-units": reservedMetricWidth,
          "--display-running-metric-width": `${reservedMetricWidth}em`,
        } as CSSProperties
      }
    >
      <span aria-hidden="true" className="display-running-metric-content">
        {integerPart.split("").map((character, index) => (
          <span key={`integer-${index}`} className="display-running-digit-slot">
            {character}
          </span>
        ))}
        {decimalPart ? (
          <>
            <span className="display-running-decimal-slot">.</span>
            {decimalPart.split("").map((character, index) => (
              <span
                key={`decimal-${index}`}
                className="display-running-digit-slot"
              >
                {character}
              </span>
            ))}
          </>
        ) : null}
        {unit ? <span className="display-running-unit">{unit}</span> : null}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}

function RankRevealView({
  machine,
  config,
  isNewRecord,
}: {
  machine: MachineState;
  config: ChallengeConfig;
  isNewRecord: boolean;
}) {
  return (
    <div className="display-record-reveal" aria-label="최종 기록">
      <div className="display-record-reveal-label">최종 기록</div>
      <div className="display-record-reveal-value font-display">
        {getFinalValue(machine, config)}
      </div>
      {isNewRecord ? (
        <div className="display-record-new-badge font-display">NEW RECORD</div>
      ) : null}
    </div>
  );
}

function MachineRankingBoard({
  machine,
  rank,
  rankedRecords,
}: {
  machine: MachineState;
  rank?: number;
  rankedRecords: RankedRecord[];
}) {
  const config = machine.challengeConfig;
  const slots = Array.from(
    { length: 5 },
    (_, index) => rankedRecords[index] ?? null,
  );
  const finalValue = getFinalValue(machine, config);
  const returnSeconds = useResultReturnCountdown(machine);
  const isNewRecord = rank === 1;

  return (
    <div className="display-machine-scoreboard display-stage-enter">
      <header className="display-machine-scoreboard-heading">
        <Crown aria-hidden="true" />
        <span className="font-display">TOP 5 RANKING</span>
      </header>

      <ol className="display-machine-ranking-list" aria-label="TOP 5 RANKING">
        {slots.map((record, index) => (
          <MachineRankingRow
            key={record?.id ?? `empty-${index + 1}`}
            rank={index + 1}
            record={record}
            config={config}
            isNewRecord={isNewRecord && index === 0}
          />
        ))}
      </ol>

      <div className="display-machine-ranking-separator" aria-hidden="true" />

      <div className="display-machine-you-row">
        <span className="display-machine-you-label font-display">YOU</span>
        <span className="display-machine-you-rank font-black">
          <span>{rank ? `${rank}위` : "-"}</span>
          {isNewRecord ? (
            <span className="display-machine-new-record-badge font-display">
              NEW RECORD
            </span>
          ) : null}
        </span>
        <span className="font-display font-black text-[var(--color-yellow)]">
          {finalValue}
        </span>
      </div>

      <div className="display-machine-return-message">
        <Clock aria-hidden="true" />
        <span>{returnSeconds}초 후 대기화면으로 돌아갑니다</span>
      </div>
    </div>
  );
}

function MachineRankingRow({
  rank,
  record,
  config,
  isNewRecord,
}: {
  rank: number;
  record: RankedRecord | null;
  config: ChallengeConfig;
  isNewRecord?: boolean;
}) {
  const value = record
    ? config.challengeType === "time"
      ? formatDistance(record.distance)
      : formatSeconds(record.elapsedTime)
    : "-";

  return (
    <li
      className={[
        "display-machine-rank-row",
        record ? "" : "display-machine-rank-row--empty",
        rank === 1 ? "display-machine-rank-row--gold" : "",
        rank === 2 ? "display-machine-rank-row--silver" : "",
        rank === 3 ? "display-machine-rank-row--bronze" : "",
      ].join(" ")}
    >
      <span className="display-machine-rank-number font-display">{rank}</span>
      <span className="display-machine-rank-name min-w-0">
        <span className="min-w-0 truncate font-black">
          {record?.participant ?? "-"}
        </span>
        {isNewRecord ? (
          <span className="display-machine-new-record-badge font-display">
            NEW RECORD
          </span>
        ) : null}
      </span>
      <span className="font-display font-black">{value}</span>
    </li>
  );
}

type RankingPanelProps = {
  challengeConfig: ChallengeConfig;
  highlightMachineIds: Set<number>;
  rankedRecords: RankedRecord[];
};

const RankingPanel = memo(function RankingPanel({
  challengeConfig,
  highlightMachineIds,
  rankedRecords,
}: RankingPanelProps) {
  const slots = Array.from({ length: 10 }, (_, index) => {
    return rankedRecords[index] ?? null;
  });

  return (
    <aside className="display-ranking-panel">
      <header className="shrink-0 border-b border-white/12 pb-[clamp(0.55rem,1.1dvh,1rem)]">
        <div className="font-display text-[var(--display-kicker)] font-black text-[var(--color-yellow)]">
          CURRENT
        </div>
        <div className="font-display text-[var(--display-title)] font-black italic leading-none">
          RANKING
        </div>
        <div className="mt-[0.7em] truncate text-[var(--display-small)] font-black text-white/48">
          {getChallengeLabel(challengeConfig)}
        </div>
      </header>

      <div className="mt-[clamp(0.55rem,1.1dvh,1rem)] flex min-h-0 flex-1 flex-col gap-[clamp(0.25rem,0.75dvh,0.65rem)]">
        {slots.map((record, index) => {
          const rank = index + 1;
          const isPodium = rank <= 3;
          const isHighlighted =
            !!record && highlightMachineIds.has(record.machineId);

          return (
            <div
              key={record?.id ?? `empty-${rank}`}
              className={[
                "grid min-h-0 flex-1 grid-cols-[4.1rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-[0.8rem]",
                isHighlighted
                  ? "display-ranking-row-highlight border-[var(--color-yellow)] bg-[rgba(255,212,0,0.14)]"
                  : record
                    ? "border-white/12 bg-black/62"
                    : "border-white/8 bg-white/[0.04] text-white/24",
              ].join(" ")}
            >
              <div
                className={[
                  "font-display text-[var(--display-rank)] font-black",
                  record && (isPodium || isHighlighted)
                    ? "text-[var(--color-yellow)]"
                    : "text-white/55",
                ].join(" ")}
              >
                {rank}
              </div>
              <div className="min-w-0 truncate text-[var(--display-small)] font-black">
                {record?.participant ?? "-"}
              </div>
              <div className="font-display text-[var(--display-small)] font-black text-white">
                {record
                  ? challengeConfig.challengeType === "time"
                    ? formatDistance(record.distance)
                    : formatSeconds(record.elapsedTime)
                  : "-"}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
});

export default function DisplayPage() {
  const { state, currentRanks, rankedRecords } = useControlStore();
  const machinesRef = useRef(state.machines);
  machinesRef.current = state.machines;

  useEffect(() => {
    const handleAdminShortcut = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.key.toLowerCase() === "a"
      ) {
        event.preventDefault();
        window.location.assign("/admin");
      }
    };

    window.addEventListener("keydown", handleAdminShortcut);

    return () => {
      window.removeEventListener("keydown", handleAdminShortcut);
    };
  }, []);

  const displayHeight = state.displayResolution.height;
  const displayLayout = normalizeDisplayLayout(
    state.displayLayout,
    state.displayResolution,
  );
  const machineSlotWidth = displayLayout.machineSlotWidth;
  const rankingPanelWidth = displayLayout.rankingPanelWidth;
  const machineCountForLayout = Math.max(1, state.machineCount);
  const machineStripWidth = machineSlotWidth * machineCountForLayout;
  const requiredCanvasWidth =
    machineStripWidth + rankingPanelWidth;
  const canvasWidth = Math.max(
    state.displayResolution.width,
    requiredCanvasWidth,
  );
  const canvasStyle = {
    "--machine-count": String(machineCountForLayout),
    "--display-width": `${canvasWidth}px`,
    "--display-height": `${displayHeight}px`,
    "--machine-slot-width": `${machineSlotWidth}px`,
    "--machine-strip-width": `${machineStripWidth}px`,
    "--ranking-panel-width": `${rankingPanelWidth}px`,
  } as CSSProperties;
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

    return machinesRef.current.map((machine) => ({
        machineId: machine.machineId,
        challengeConfig: machine.challengeConfig,
      }));
  }, [machineRankingKey]);
  const highlightMachineKey = useMemo(
    () =>
      state.machines
        .filter(
          (machine) =>
            machine.status === "rankReveal" ||
            machine.status === "rankingReveal",
        )
        .map((machine) => machine.machineId)
        .join("|"),
    [state.machines],
  );
  const highlightMachineIds = useMemo(
    () =>
      new Set(
        highlightMachineKey
          ? highlightMachineKey.split("|").map((machineId) => Number(machineId))
          : [],
      ),
    [highlightMachineKey],
  );

  const machineRankings = useMemo(() => {
    return new Map(
      machineRankingSnapshot.map((machine) => [
        machine.machineId,
        rankRecords(state.records, machine.challengeConfig),
      ]),
    );
  }, [machineRankingSnapshot, state.records]);

  return (
    <main className="display-shell">
      <section className="display-canvas" style={canvasStyle}>
        <div className="display-machines">
          {state.machines.map((machine) => (
            <MachineTile
              key={machine.machineId}
              machine={machine}
              rank={currentRanks.get(machine.machineId)}
              rankedRecords={machineRankings.get(machine.machineId) ?? []}
            />
          ))}
        </div>
        <RankingPanel
          challengeConfig={state.challengeConfig}
          highlightMachineIds={highlightMachineIds}
          rankedRecords={rankedRecords}
        />
      </section>
    </main>
  );
}
