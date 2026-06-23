"use client";

import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Flag,
  LayoutDashboard,
  MonitorUp,
  Pause,
  Play,
  Plus,
  RadioTower,
  RotateCcw,
  Settings,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  DISPLAY_RESOLUTION_PRESETS,
  getDefaultDisplayLayout,
  MAX_MACHINE_COUNT,
  formatDistance,
  formatSeconds,
  getChallengeLabel,
  normalizeDisplayLayout,
  normalizeDisplayResolution,
  rankRecords,
} from "../../lib/challenge";
import { useControlStore } from "../../lib/control-store";
import type {
  ChallengeConfig,
  ChallengeRecord,
  ChallengeType,
  DisplayLayout,
  DisplayResolution,
  MachineState,
  MachineStatus,
  ParticipantAssignmentMode,
} from "../../lib/types";

const TIME_PRESETS = [10, 30, 42, 60];
const DISTANCE_PRESETS = [100, 200, 300, 500, 1000];
const TOP_RANKING_COUNT = 200;

const STATUS_LABEL: Record<MachineStatus, string> = {
  idle: "대기중",
  assigned: "대기중",
  autoWaiting: "자동 대기",
  warmup: "워밍업",
  ready: "READY",
  countdown: "카운트다운",
  go: "GO",
  running: "진행중",
  finish: "FINISH",
  finishExit: "FINISH",
  rankReveal: "기록 공개",
  rankingReveal: "랭킹 공개",
  result: "결과",
  error: "오류",
};

type AdminSection = "overview" | "machines" | "challenge" | "ranking" | "display";

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "운영 현황", icon: LayoutDashboard },
  { id: "machines", label: "머신 관리", icon: Activity },
  { id: "challenge", label: "챌린지 설정", icon: Settings },
  { id: "ranking", label: "랭킹", icon: BarChart3 },
  { id: "display", label: "전광판", icon: MonitorUp },
];

function isActive(machine: MachineState) {
  return [
    "warmup",
    "ready",
    "countdown",
    "go",
    "running",
    "finish",
    "finishExit",
    "rankReveal",
    "rankingReveal",
  ].includes(machine.status);
}

function isStoppable(machine: MachineState) {
  return ["warmup", "ready", "countdown", "go", "running"].includes(
    machine.status,
  );
}

function isPositiveNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0;
}

function toPositiveInteger(value: string) {
  return Math.max(1, Math.round(Number(value)));
}

function updateConfig(
  config: ChallengeConfig,
  patch: Partial<ChallengeConfig>,
): ChallengeConfig {
  return {
    ...config,
    ...patch,
    targetTime: Math.max(1, patch.targetTime ?? config.targetTime),
    targetDistance: Math.max(1, patch.targetDistance ?? config.targetDistance),
  };
}

function StatusBadge({ status }: { status: MachineStatus }) {
  const tone = getMachineTone(status);

  return (
    <span
      className={[
        "admin-status-badge",
        `admin-status-badge--${tone}`,
      ].join(" ")}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

function MetricBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="admin-metric">
      <div className="admin-metric-label">{label}</div>
      <div className="admin-metric-value">{value}</div>
    </div>
  );
}

type MachineTone = "idle" | "ready" | "running" | "done" | "error";

function getMachineTone(status: MachineStatus): MachineTone {
  if (status === "error") {
    return "error";
  }

  if (["go", "running"].includes(status)) {
    return "running";
  }

  if (["autoWaiting", "warmup", "ready", "countdown"].includes(status)) {
    return "ready";
  }

  if (["finish", "finishExit", "rankReveal", "rankingReveal", "result"].includes(status)) {
    return "done";
  }

  return "idle";
}

function getSensorLabel(machine: MachineState) {
  if (machine.status === "error") {
    return "확인 필요";
  }

  if (!machine.sensorId) {
    return "확인 필요";
  }

  if (machine.status === "autoWaiting") {
    return "감지 대기";
  }

  if (machine.sensorReady) {
    return "수신중";
  }

  if (isActive(machine)) {
    return "감지 대기";
  }

  return "대기";
}

function getSensorTone(machine: MachineState): "ready" | "warning" | "error" | "idle" {
  if (machine.status === "error") {
    return "error";
  }

  if (!machine.sensorId) {
    return "error";
  }

  if (machine.status === "autoWaiting") {
    return "warning";
  }

  if (machine.sensorReady) {
    return "ready";
  }

  if (isActive(machine)) {
    return "warning";
  }

  return "idle";
}

function getSensorDescription(machine: MachineState) {
  if (!machine.sensorId) {
    return "고정 센서 없음";
  }

  if (machine.status === "autoWaiting") {
    return "움직임 감지 대기";
  }

  const tone = getSensorTone(machine);

  if (tone === "ready") {
    return "데이터 수신 정상";
  }

  if (tone === "warning") {
    return "진행 중 수신 대기";
  }

  if (tone === "error") {
    return "센서 확인 필요";
  }

  return "연결 대기";
}

function formatUpdatedTime(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatSensorReceivedTime(machine: MachineState) {
  return machine.lastSensorReceivedAt
    ? formatUpdatedTime(machine.lastSensorReceivedAt)
    : "수신 없음";
}

function getMachineRecordUpdatedAt(machine: MachineState) {
  return machine.lastRecordUpdatedAt ?? null;
}

function formatRecordUpdatedTime(value: string | null | undefined) {
  return value ? formatUpdatedTime(value) : "기록 없음";
}

function getChallengeTypeLabel(challengeType: ChallengeType) {
  return challengeType === "time" ? "시간 챌린지" : "거리 챌린지";
}

function getChallengeTypeShortLabel(challengeType: ChallengeType) {
  return challengeType === "time" ? "시간" : "거리";
}

function getRankingTargetLabel(config: ChallengeConfig) {
  return config.challengeType === "time"
    ? `${config.targetTime}s`
    : `${config.targetDistance}m`;
}

function getRankingScore(record: ChallengeRecord) {
  return record.challengeType === "time"
    ? formatDistance(record.distance)
    : formatSeconds(record.elapsedTime);
}

function getMachineProgress(machine: MachineState, config: ChallengeConfig) {
  if (config.challengeType === "time") {
    const elapsed = Math.max(0, config.targetTime - machine.remainingTime);

    return Math.min(100, Math.max(0, (elapsed / config.targetTime) * 100));
  }

  return Math.min(
    100,
    Math.max(0, (machine.distance / config.targetDistance) * 100),
  );
}

function getMachineMainValue(machine: MachineState, config: ChallengeConfig) {
  return config.challengeType === "time"
    ? formatSeconds(machine.remainingTime)
    : formatDistance(machine.distance);
}

type MachineUsageStats = {
  uses: number;
  distance: number;
  elapsedTime: number;
  latestAt: string | null;
};

function createEmptyMachineUsageStats(): MachineUsageStats {
  return {
    uses: 0,
    distance: 0,
    elapsedTime: 0,
    latestAt: null,
  };
}

function buildMachineUsageStats(records: ChallengeRecord[]) {
  const stats = new Map<number, MachineUsageStats>();

  records.forEach((record) => {
    const current = stats.get(record.machineId) ?? createEmptyMachineUsageStats();

    stats.set(record.machineId, {
      uses: current.uses + 1,
      distance: current.distance + record.distance,
      elapsedTime: current.elapsedTime + record.elapsedTime,
      latestAt:
        !current.latestAt || record.createdAt > current.latestAt
          ? record.createdAt
          : current.latestAt,
    });
  });

  return stats;
}

function getMachineBluetoothName(machine: MachineState) {
  return machine.sensorName ?? machine.sensorId ?? "등록된 블루투스 없음";
}

function getMachineSensorName(machine: MachineState) {
  return machine.sensorName ?? machine.sensorId ?? "고정 센서 없음";
}

function getParticipantAssignmentModeLabel(mode: ParticipantAssignmentMode) {
  return mode === "auto" ? "자동 운영" : "수동 운영";
}

function formatAutoParticipantPreview(value: number) {
  return `참가자 ${String(Math.max(1, Math.round(value))).padStart(3, "0")}`;
}

function OverviewStat({
  label,
  value,
  caption,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  caption: string;
  tone: "green" | "blue" | "yellow" | "red" | "neutral";
  icon: typeof Activity;
}) {
  return (
    <div className={["admin-overview-stat", `admin-overview-stat--${tone}`].join(" ")}>
      <div className="admin-overview-stat-icon">
        <Icon size="1.1em" strokeWidth={2.15} />
      </div>
      <div className="admin-overview-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{caption}</small>
      </div>
    </div>
  );
}

function MachineControlStat({
  label,
  value,
  caption,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  caption: string;
  tone: "green" | "blue" | "yellow" | "red" | "neutral";
  icon: typeof Activity;
}) {
  return (
    <div className={["admin-machine-stat", `admin-machine-stat--${tone}`].join(" ")}>
      <div className="admin-machine-stat-icon">
        <Icon size="1.05em" strokeWidth={2.15} />
      </div>
      <div className="admin-machine-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{caption}</small>
      </div>
    </div>
  );
}

function NavButton({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: typeof LayoutDashboard;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={["admin-nav-button", active ? "is-active" : ""].join(" ")}
      aria-pressed={active}
      onClick={onClick}
    >
      <Icon size="1.05em" strokeWidth={2.1} />
      <span>{label}</span>
    </button>
  );
}

function ChallengeControls({
  config,
  onChange,
  title,
  className,
}: {
  config: ChallengeConfig;
  onChange: (nextConfig: ChallengeConfig) => void;
  title?: string;
  className?: string;
}) {
  const [customTimeInput, setCustomTimeInput] = useState(
    String(config.targetTime),
  );
  const [customDistanceInput, setCustomDistanceInput] = useState(
    String(config.targetDistance),
  );

  useEffect(() => {
    setCustomTimeInput(String(config.targetTime));
  }, [config.targetTime]);

  useEffect(() => {
    setCustomDistanceInput(String(config.targetDistance));
  }, [config.targetDistance]);

  const isTimeChallenge = config.challengeType === "time";
  const targetLabel = isTimeChallenge
    ? `${config.targetTime}s`
    : `${config.targetDistance}m`;
  const basisLabel = isTimeChallenge ? "제한 시간" : "목표 거리";

  const commitTime = () => {
    if (!isPositiveNumber(customTimeInput)) {
      setCustomTimeInput(String(config.targetTime));
      return;
    }

    onChange(
      updateConfig(config, {
        challengeType: "time",
        targetTime: toPositiveInteger(customTimeInput),
      }),
    );
  };

  const commitDistance = () => {
    if (!isPositiveNumber(customDistanceInput)) {
      setCustomDistanceInput(String(config.targetDistance));
      return;
    }

    onChange(
      updateConfig(config, {
        challengeType: "distance",
        targetDistance: toPositiveInteger(customDistanceInput),
      }),
    );
  };

  return (
    <section className={["admin-card", className ?? ""].join(" ")}>
      {title ? (
        <div className="admin-section-heading">
          <h2>{title}</h2>
          <span>{getChallengeLabel(config)}</span>
        </div>
      ) : null}

      <div className="admin-challenge-layout">
        <div className="admin-challenge-block admin-challenge-type-block">
          <div className="admin-option-label">챌린지 종류</div>
          <div className="admin-segmented admin-challenge-type-toggle">
            {[
              ["time", "시간 챌린지"],
              ["distance", "거리 챌린지"],
            ].map(([type, label]) => (
              <button
                key={type}
                type="button"
                aria-pressed={config.challengeType === type}
                onClick={() =>
                  onChange(
                    updateConfig(config, {
                      challengeType: type as "time" | "distance",
                    }),
                  )
                }
                className={config.challengeType === type ? "is-selected" : ""}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="admin-challenge-block">
          {config.challengeType === "time" ? (
            <div className="admin-challenge-options">
              <div className="admin-option-label">목표 시간</div>
              <div className="admin-preset-grid">
                {TIME_PRESETS.map((seconds) => (
                  <button
                    key={seconds}
                    type="button"
                    aria-pressed={config.targetTime === seconds}
                    onClick={() =>
                      onChange(
                        updateConfig(config, {
                          challengeType: "time",
                          targetTime: seconds,
                        }),
                      )
                    }
                    className={
                      config.targetTime === seconds ? "is-selected" : ""
                    }
                  >
                    {seconds}s
                  </button>
                ))}
              </div>
              <div className="admin-inline-input">
                <input
                  value={customTimeInput}
                  onChange={(event) => setCustomTimeInput(event.target.value)}
                  onBlur={commitTime}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.currentTarget.blur();
                      commitTime();
                    }
                  }}
                  inputMode="numeric"
                  aria-label="시간 직접 입력"
                  placeholder="직접 입력"
                />
                <button type="button" onClick={commitTime}>
                  적용
                </button>
              </div>
            </div>
          ) : (
            <div className="admin-challenge-options">
              <div className="admin-option-label">목표 거리</div>
              <div className="admin-preset-grid">
                {DISTANCE_PRESETS.map((meters) => (
                  <button
                    key={meters}
                    type="button"
                    aria-pressed={config.targetDistance === meters}
                    onClick={() =>
                      onChange(
                        updateConfig(config, {
                          challengeType: "distance",
                          targetDistance: meters,
                        }),
                      )
                    }
                    className={
                      config.targetDistance === meters ? "is-selected" : ""
                    }
                  >
                    {meters}m
                  </button>
                ))}
              </div>
              <div className="admin-inline-input">
                <input
                  value={customDistanceInput}
                  onChange={(event) =>
                    setCustomDistanceInput(event.target.value)
                  }
                  onBlur={commitDistance}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.currentTarget.blur();
                      commitDistance();
                    }
                  }}
                  inputMode="numeric"
                  aria-label="거리 직접 입력"
                  placeholder="직접 입력"
                />
                <button type="button" onClick={commitDistance}>
                  적용
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="admin-challenge-summary">
          <div>
            <span>현재 적용</span>
            <strong>{getChallengeLabel(config)}</strong>
          </div>
          <div>
            <span>측정 기준</span>
            <strong>{basisLabel}</strong>
          </div>
          <div>
            <span>목표값</span>
            <strong>{targetLabel}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}

function SelectionHeaderCheckbox({
  checked,
  indeterminate,
  disabled,
  onChange,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <label className="admin-machine-select-all">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        ref={(node) => {
          if (node) {
            node.indeterminate = indeterminate;
          }
        }}
        aria-label="선택 가능한 머신 전체 선택"
        className="admin-machine-checkbox"
      />
    </label>
  );
}

function MachineRow({
  machine,
  challengeConfig,
  participantAssignmentMode,
  recordUpdatedAt,
  rank,
  selected,
  onSelect,
  onToggleSelected,
  onAssign,
  onStart,
  onStop,
  onReset,
}: {
  machine: MachineState;
  challengeConfig: ChallengeConfig;
  participantAssignmentMode: ParticipantAssignmentMode;
  recordUpdatedAt: string | null;
  rank?: number;
  selected: boolean;
  onSelect: () => void;
  onToggleSelected: () => void;
  onAssign: (participant: string) => void;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
}) {
  const progress = getMachineProgress(machine, challengeConfig);
  const sensorTone = getSensorTone(machine);
  const isAutoAssignment = participantAssignmentMode === "auto";
  const canStart =
    !isAutoAssignment &&
    !isActive(machine) &&
    !!machine.participant?.trim() &&
    !!machine.sensorId?.trim();
  const canSelect = !isActive(machine);
  const canStop = isStoppable(machine);
  const startLabel = isAutoAssignment ? "자동 대기" : "시작";

  return (
    <div className="admin-machine-row">
      <div className="admin-machine-cell admin-machine-cell--check">
        <input
          type="checkbox"
          checked={machine.raceSelected}
          disabled={!canSelect}
          onChange={onToggleSelected}
          aria-label={`M${machine.machineId} 머신 선택`}
          className="admin-machine-checkbox"
        />
      </div>

      <div className="admin-machine-cell admin-machine-cell--machine">
        <button
          type="button"
          className="admin-machine-select"
          aria-pressed={selected}
          onClick={onSelect}
        >
          <span className={["admin-machine-dot", `admin-machine-dot--${getMachineTone(machine.status)}`].join(" ")} />
          <span>
            <strong>M{machine.machineId}</strong>
            <small>상세 보기</small>
          </span>
        </button>
      </div>

      <div className="admin-machine-cell admin-machine-cell--participant">
        <input
          value={machine.participant ?? ""}
          onChange={(event) => onAssign(event.target.value)}
          disabled={isAutoAssignment}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur();
            }
          }}
          placeholder={isAutoAssignment ? "자동 운영 대기" : "참가자 이름"}
          aria-label={`M${machine.machineId} 참가자 이름`}
          className="admin-machine-name-input"
        />
      </div>

      <div className="admin-machine-cell admin-machine-cell--status">
        <StatusBadge status={machine.status} />
      </div>

      <div className={["admin-machine-cell", "admin-machine-sensor", `admin-machine-sensor--${sensorTone}`].join(" ")}>
        <RadioTower size="1em" strokeWidth={2.1} />
        <span>{getSensorLabel(machine)}</span>
        <small>{getSensorDescription(machine)}</small>
      </div>

      <div className="admin-machine-actions">
        <button
          type="button"
          onClick={onStart}
          disabled={!canStart}
          className="admin-primary-action"
          aria-label={`M${machine.machineId} ${startLabel}`}
        >
          <Play size="1em" fill="currentColor" />
          {startLabel}
        </button>
        <button
          type="button"
          onClick={onStop}
          disabled={!canStop}
          className="admin-danger-action admin-force-stop-action"
          aria-label={`M${machine.machineId} 강제 종료`}
        >
          <Pause size="1em" />
          강제 종료
        </button>
        <button
          type="button"
          onClick={onReset}
          aria-label={`M${machine.machineId} 초기화`}
        >
          <RotateCcw size="1em" />
          리셋
        </button>
      </div>

      <div className="admin-machine-cell admin-machine-cell--metric">
        <strong>{machine.speed.toFixed(1)}</strong>
        <small>km/h</small>
      </div>

      <div className="admin-machine-cell admin-machine-cell--progress">
        <strong>{getMachineMainValue(machine, challengeConfig)}</strong>
        <div className="admin-machine-progress" aria-label={`M${machine.machineId} 진행률`}>
          <span style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      </div>

      <div className="admin-machine-cell admin-machine-cell--updated">
        <strong>{formatRecordUpdatedTime(recordUpdatedAt)}</strong>
        <small>{rank ? `${rank}위` : "랭킹 없음"}</small>
      </div>
    </div>
  );
}

function MachineRegistryRow({
  machine,
  selected,
  usage,
  onSelect,
  onToggleSelected,
}: {
  machine: MachineState;
  selected: boolean;
  usage: MachineUsageStats;
  onSelect: () => void;
  onToggleSelected: () => void;
}) {
  const sensorTone = getSensorTone(machine);
  const canSelect = !isActive(machine);
  const recordUpdatedAt = getMachineRecordUpdatedAt(machine);

  return (
    <div
      className={[
        "admin-machine-row",
        "admin-registry-row",
        selected ? "is-selected" : "",
      ].join(" ")}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <div className="admin-machine-cell admin-machine-cell--check">
        <input
          type="checkbox"
          checked={machine.raceSelected}
          disabled={!canSelect}
          onClick={(event) => event.stopPropagation()}
          onChange={onToggleSelected}
          aria-label={`M${machine.machineId} 삭제 선택`}
          className="admin-machine-checkbox"
        />
      </div>

      <div className="admin-machine-cell admin-machine-cell--machine">
        <button
          type="button"
          className="admin-machine-select"
          aria-pressed={selected}
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
          }}
        >
          <span className={["admin-machine-dot", `admin-machine-dot--${getMachineTone(machine.status)}`].join(" ")} />
          <span>
            <strong>M{machine.machineId}</strong>
            <small>{STATUS_LABEL[machine.status]}</small>
          </span>
        </button>
      </div>

      <div className="admin-machine-cell admin-registry-cell">
        <strong>{getMachineBluetoothName(machine)}</strong>
        <small>블루투스 이름</small>
      </div>

      <div className="admin-machine-cell admin-registry-cell">
        <strong>{getMachineSensorName(machine)}</strong>
        <small>고정 센서</small>
      </div>

      <div className={["admin-machine-cell", "admin-machine-sensor", `admin-machine-sensor--${sensorTone}`].join(" ")}>
        <RadioTower size="1em" strokeWidth={2.1} />
        <span>{getSensorLabel(machine)}</span>
        <small>{getSensorDescription(machine)}</small>
      </div>

      <div className="admin-machine-cell admin-machine-cell--metric">
        <strong>{usage.uses}</strong>
        <small>회</small>
      </div>

      <div className="admin-machine-cell admin-machine-cell--updated">
        <strong>{formatRecordUpdatedTime(recordUpdatedAt)}</strong>
        <small>수신 {formatSensorReceivedTime(machine)}</small>
      </div>
    </div>
  );
}

function MachineRegistryDetailPanel({
  machine,
  usage,
  onRegisterSensor,
  onReconnectSensor,
  isReconnectingSensor,
  reconnectSensorError,
}: {
  machine: MachineState | undefined;
  usage: MachineUsageStats;
  onRegisterSensor: (machineId: number) => void;
  onReconnectSensor: (machineId: number) => void;
  isReconnectingSensor: boolean;
  reconnectSensorError: string | null;
}) {
  if (!machine) {
    return (
      <aside className="admin-card admin-machine-detail">
        <div className="admin-section-heading">
          <h2>머신 정보</h2>
          <span>선택 없음</span>
        </div>
        <p className="admin-help">머신을 선택하면 블루투스, 센서, 이용 정보를 확인할 수 있습니다.</p>
      </aside>
    );
  }

  const sensorTone = getSensorTone(machine);
  const recordUpdatedAt = getMachineRecordUpdatedAt(machine);

  return (
    <aside className="admin-card admin-machine-detail">
      <div className="admin-section-heading">
        <h2>M{machine.machineId} 정보</h2>
        <span>{usage.uses}회 이용</span>
      </div>
      <button
        type="button"
        className="admin-machine-sensor-register"
        onClick={() => onRegisterSensor(machine.machineId)}
        disabled={isActive(machine)}
      >
        <RadioTower size="1em" strokeWidth={2.1} />
        {machine.sensorId ? "고정 센서 변경" : "고정 센서 등록"}
      </button>

      <div className="admin-machine-detail-identity">
        <span className={["admin-machine-dot", `admin-machine-dot--${getMachineTone(machine.status)}`].join(" ")} />
        <div>
          <strong>MACHINE {machine.machineId}</strong>
          <small>{getMachineBluetoothName(machine)}</small>
        </div>
      </div>

      <div className="admin-machine-detail-grid">
        <MetricBlock label="블루투스 이름" value={getMachineBluetoothName(machine)} />
        <MetricBlock label="고정 센서" value={getMachineSensorName(machine)} />
        <MetricBlock label="총 이용수" value={`${usage.uses}회`} />
        <MetricBlock
          label="최근 기록"
          value={formatRecordUpdatedTime(recordUpdatedAt)}
        />
        <MetricBlock label="최근 수신" value={formatSensorReceivedTime(machine)} />
      </div>

      <div className={["admin-machine-detail-sensor", `admin-machine-detail-sensor--${sensorTone}`].join(" ")}>
        <div>
          <RadioTower size="1.05em" strokeWidth={2.1} />
          <strong>센서 상태</strong>
        </div>
        <span>{getSensorLabel(machine)}</span>
        <small>{getSensorDescription(machine)}</small>
        <button
          type="button"
          className="admin-machine-detail-sensor-reconnect"
          onClick={() => onReconnectSensor(machine.machineId)}
          disabled={!machine.sensorId || isActive(machine) || isReconnectingSensor}
        >
          <RotateCcw size="1em" strokeWidth={2.1} />
          {isReconnectingSensor ? "재연결 중..." : "고정 센서 재연결"}
        </button>
        {reconnectSensorError ? (
          <small className="admin-machine-detail-sensor-error">
            {reconnectSensorError}
          </small>
        ) : null}
      </div>

    </aside>
  );
}

type PendingChallengeChange = {
  nextConfig: ChallengeConfig;
  resetTypes: ChallengeType[];
};

type PendingMachineAction = {
  type: "forceStop" | "reset";
} & (
  | {
      scope: "single";
      machineId: number;
    }
  | {
      scope: "selected";
      machineIds: number[];
    }
);

export default function AdminPage() {
  const {
    state,
    rankedRecords,
    currentRanks,
    setMachineCount,
    setChallengeConfig,
    clearRankingByChallengeType,
    setDisplayResolution,
    setDisplayLayout,
    setParticipantAssignmentMode,
    assignParticipant,
    toggleRaceSelection,
    setRaceSelection,
    removeMachines,
    registerMachineSensor,
    reconnectMachineSensor,
    clearMachineSensor,
    startMachine,
    stopMachine,
    resetMachine,
    startSelected,
    stopSelected,
    resetSelected,
    resetOperationData,
  } = useControlStore();

  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [selectedMachineId, setSelectedMachineId] = useState(1);
  const [activeRankingType, setActiveRankingType] =
    useState<ChallengeType>(state.challengeConfig.challengeType);
  const [pendingChallengeChange, setPendingChallengeChange] =
    useState<PendingChallengeChange | null>(null);
  const [pendingRankingReset, setPendingRankingReset] =
    useState<ChallengeType | null>(null);
  const [pendingMachineAction, setPendingMachineAction] =
    useState<PendingMachineAction | null>(null);
  const [pendingParticipantMode, setPendingParticipantMode] =
    useState<ParticipantAssignmentMode | null>(null);
  const [pendingFullReset, setPendingFullReset] = useState(false);
  const [sensorRegistrationMachineId, setSensorRegistrationMachineId] =
    useState<number | null>(null);
  const [isRegisteringSensor, setIsRegisteringSensor] = useState(false);
  const [sensorRegistrationError, setSensorRegistrationError] = useState<
    string | null
  >(null);
  const [reconnectingSensorMachineId, setReconnectingSensorMachineId] =
    useState<number | null>(null);
  const [sensorReconnectError, setSensorReconnectError] = useState<{
    machineId: number;
    message: string;
  } | null>(null);
  const [displayWidthInput, setDisplayWidthInput] = useState(
    String(state.displayResolution.width),
  );
  const [displayHeightInput, setDisplayHeightInput] = useState(
    String(state.displayResolution.height),
  );
  const [machineSlotWidthInput, setMachineSlotWidthInput] = useState(
    String(state.displayLayout.machineSlotWidth),
  );
  const [rankingPanelWidthInput, setRankingPanelWidthInput] = useState(
    String(state.displayLayout.rankingPanelWidth),
  );

  const rankingConfigByType = useMemo<Record<ChallengeType, ChallengeConfig>>(
    () => ({
      time: {
        ...state.challengeConfig,
        challengeType: "time",
      },
      distance: {
        ...state.challengeConfig,
        challengeType: "distance",
      },
    }),
    [state.challengeConfig],
  );
  const rankedRecordsByType = useMemo(
    () => ({
      time: rankRecords(state.records, rankingConfigByType.time),
      distance: rankRecords(state.records, rankingConfigByType.distance),
    }),
    [rankingConfigByType, state.records],
  );
  const activeRankingConfig = rankingConfigByType[activeRankingType];
  const activeRankingRecords = rankedRecordsByType[activeRankingType];
  const top200 = Array.from(
    { length: TOP_RANKING_COUNT },
    (_, index) => activeRankingRecords[index] ?? null,
  );
  const activeCount = state.machines.filter(isActive).length;
  const assignedCount = state.machines.filter((machine) =>
    machine.participant?.trim(),
  ).length;
  const selectedStartableCount =
    state.participantAssignmentMode === "auto"
      ? 0
      : state.machines.filter(
          (machine) =>
            machine.raceSelected &&
            !isActive(machine) &&
            machine.sensorId?.trim() &&
            machine.participant?.trim(),
        ).length;
  const selectedCount = state.machines.filter(
    (machine) => machine.raceSelected,
  ).length;
  const selectableMachines = state.machines.filter((machine) => !isActive(machine));
  const selectedSelectableCount = selectableMachines.filter(
    (machine) => machine.raceSelected,
  ).length;
  const allSelectableSelected =
    selectableMachines.length > 0 &&
    selectedSelectableCount === selectableMachines.length;
  const hasPartialSelection =
    selectedSelectableCount > 0 && !allSelectableSelected;
  const selectedMachineIds = state.machines
    .filter((machine) => machine.raceSelected)
    .map((machine) => machine.machineId);
  const selectedStoppableIds = state.machines
    .filter((machine) => machine.raceSelected && isStoppable(machine))
    .map((machine) => machine.machineId);
  const canDeleteSelected =
    activeCount === 0 &&
    selectedMachineIds.length > 0 &&
    state.machines
      .filter((machine) => machine.raceSelected)
      .every((machine) => !isActive(machine));
  const runningCount = state.machines.filter((machine) =>
    ["go", "running"].includes(machine.status),
  ).length;
  const completedCount = state.machines.filter(
    (machine) => machine.result || getMachineTone(machine.status) === "done",
  ).length;
  const sensorAttentionCount = state.machines.filter(
    (machine) =>
      machine.status === "error" || (isActive(machine) && !machine.sensorReady),
  ).length;
  const sensorReadyCount = state.machines.filter(
    (machine) => machine.sensorReady,
  ).length;
  const waitingCount = state.machines.filter(
    (machine) =>
      machine.status === "idle" ||
      machine.status === "assigned" ||
      machine.status === "autoWaiting",
  ).length;
  const selectedMachine =
    state.machines.find((machine) => machine.machineId === selectedMachineId) ??
    state.machines[0];
  const sensorRegistrationMachine = sensorRegistrationMachineId
    ? state.machines.find(
        (machine) => machine.machineId === sensorRegistrationMachineId,
      )
    : undefined;
  const usageStatsByMachine = buildMachineUsageStats(state.records);
  const selectedMachineUsage = selectedMachine
    ? usageStatsByMachine.get(selectedMachine.machineId) ??
      createEmptyMachineUsageStats()
    : createEmptyMachineUsageStats();
  const selectedStartCaption =
    state.participantAssignmentMode === "auto"
      ? "센서 감지 시 자동 시작"
      : selectedStartableCount > 0
      ? `${selectedStartableCount}대 시작 가능`
      : "선택된 머신 없음";
  const pendingActionMachine = pendingMachineAction?.scope === "single"
    ? state.machines.find(
        (machine) => machine.machineId === pendingMachineAction.machineId,
      )
    : undefined;
  const pendingMachineActionTitle =
    pendingMachineAction?.type === "forceStop" ? "강제 종료" : "리셋";
  const pendingMachineActionTargetLabel =
    pendingMachineAction?.scope === "selected"
      ? `선택 ${pendingMachineAction.machineIds.length}대`
      : pendingMachineAction
      ? `M${pendingMachineAction.machineId}`
      : "";
  const normalizedDisplayLayout = normalizeDisplayLayout(
    state.displayLayout,
    state.displayResolution,
  );
  const displayLayoutMachinePresets = useMemo(
    () => [
      {
        label: "기본",
        value: getDefaultDisplayLayout(state.displayResolution).machineSlotWidth,
      },
      {
        label: "넓게",
        value: normalizeDisplayLayout(
          { machineSlotWidth: state.displayResolution.height * 0.7 },
          state.displayResolution,
        ).machineSlotWidth,
      },
      {
        label: "확장",
        value: normalizeDisplayLayout(
          { machineSlotWidth: state.displayResolution.height * 0.85 },
          state.displayResolution,
        ).machineSlotWidth,
      },
    ],
    [state.displayResolution],
  );
  const displayLayoutRankingPresets = useMemo(
    () => [
      {
        label: "기본",
        value: getDefaultDisplayLayout(state.displayResolution).rankingPanelWidth,
      },
      {
        label: "넓게",
        value: normalizeDisplayLayout(
          { rankingPanelWidth: state.displayResolution.height * 0.48 },
          state.displayResolution,
        ).rankingPanelWidth,
      },
      {
        label: "확장",
        value: normalizeDisplayLayout(
          { rankingPanelWidth: state.displayResolution.height * 0.62 },
          state.displayResolution,
        ).rankingPanelWidth,
      },
    ],
    [state.displayResolution],
  );
  const displayMachineStripWidth =
    normalizedDisplayLayout.machineSlotWidth * state.machineCount;
  const displayRequiredCanvasWidth =
    displayMachineStripWidth + normalizedDisplayLayout.rankingPanelWidth;
  const displayCanvasWidth = Math.max(
    state.displayResolution.width,
    displayRequiredCanvasWidth,
  );
  const displayCanvasHeight = state.displayResolution.height;
  const displayUnusedWidth = Math.max(
    0,
    displayCanvasWidth - displayRequiredCanvasWidth,
  );

  const getRankingResetTypesForConfigChange = (
    nextConfig: ChallengeConfig,
  ): ChallengeType[] => {
    const resetTypes: ChallengeType[] = [];

    if (state.challengeConfig.targetTime !== nextConfig.targetTime) {
      resetTypes.push("time");
    }

    if (state.challengeConfig.targetDistance !== nextConfig.targetDistance) {
      resetTypes.push("distance");
    }

    return resetTypes;
  };

  const requestChallengeConfigChange = (nextConfig: ChallengeConfig) => {
    const resetTypes = getRankingResetTypesForConfigChange(nextConfig);

    if (resetTypes.length === 0) {
      setChallengeConfig(nextConfig);
      return;
    }

    setPendingChallengeChange({ nextConfig, resetTypes });
  };

  const confirmChallengeConfigChange = () => {
    if (!pendingChallengeChange) {
      return;
    }

    pendingChallengeChange.resetTypes.forEach((challengeType) => {
      clearRankingByChallengeType(challengeType);
    });
    setChallengeConfig(pendingChallengeChange.nextConfig);
    setActiveRankingType(pendingChallengeChange.nextConfig.challengeType);
    setPendingChallengeChange(null);
  };

  const confirmRankingReset = () => {
    if (!pendingRankingReset) {
      return;
    }

    clearRankingByChallengeType(pendingRankingReset);
    setPendingRankingReset(null);
  };

  const requestParticipantModeChange = (mode: ParticipantAssignmentMode) => {
    if (mode === state.participantAssignmentMode) {
      return;
    }

    setPendingParticipantMode(mode);
  };

  const confirmParticipantModeChange = () => {
    if (!pendingParticipantMode) {
      return;
    }

    setParticipantAssignmentMode(pendingParticipantMode);
    setPendingParticipantMode(null);
  };

  const confirmFullReset = () => {
    resetOperationData();
    setPendingFullReset(false);
    setSelectedMachineId(1);
  };

  const openSensorRegistration = (machineId: number) => {
    setSensorRegistrationMachineId(machineId);
    setSensorRegistrationError(null);
    setSensorReconnectError(null);
    setIsRegisteringSensor(false);
  };

  const closeSensorRegistration = () => {
    if (isRegisteringSensor) {
      return;
    }

    setSensorRegistrationMachineId(null);
    setSensorRegistrationError(null);
  };

  const confirmSensorRegistration = async () => {
    if (!sensorRegistrationMachineId) {
      return;
    }

    setIsRegisteringSensor(true);
    setSensorRegistrationError(null);

    try {
      await registerMachineSensor(sensorRegistrationMachineId);
      setSensorRegistrationMachineId(null);
    } catch (error) {
      setSensorRegistrationError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setIsRegisteringSensor(false);
    }
  };

  const confirmSensorClear = () => {
    if (!sensorRegistrationMachineId) {
      return;
    }

    clearMachineSensor(sensorRegistrationMachineId);
    setSensorRegistrationMachineId(null);
    setSensorRegistrationError(null);
    setSensorReconnectError(null);
  };

  const reconnectSensor = async (machineId: number) => {
    setReconnectingSensorMachineId(machineId);
    setSensorReconnectError(null);

    try {
      await reconnectMachineSensor(machineId);
    } catch (error) {
      setSensorReconnectError({
        machineId,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setReconnectingSensorMachineId(null);
    }
  };

  const confirmMachineAction = () => {
    if (!pendingMachineAction) {
      return;
    }

    if (pendingMachineAction.type === "forceStop") {
      if (pendingMachineAction.scope === "selected") {
        stopSelected();
      } else {
        stopMachine(pendingMachineAction.machineId);
      }
    } else {
      if (pendingMachineAction.scope === "selected") {
        resetSelected();
      } else {
        resetMachine(pendingMachineAction.machineId);
      }
    }

    setPendingMachineAction(null);
  };

  const toggleAllRaceSelection = () => {
    setRaceSelection(
      selectableMachines.map((machine) => machine.machineId),
      !allSelectableSelected,
    );
  };
  const addMachine = () => {
    const nextCount = Math.min(MAX_MACHINE_COUNT, state.machineCount + 1);

    setMachineCount(nextCount);
    setSelectedMachineId(nextCount);
    setActiveSection("machines");
  };

  const deleteSelectedMachines = () => {
    if (!canDeleteSelected) {
      return;
    }

    const nextCount = state.machineCount - selectedMachineIds.length;

    removeMachines(selectedMachineIds);
    setSelectedMachineId(
      nextCount > 0 ? Math.max(1, Math.min(selectedMachineId, nextCount)) : 1,
    );
  };

  const commitDisplayResolution = () => {
    const width = Number(displayWidthInput);
    const height = Number(displayHeightInput);
    const next = normalizeDisplayResolution({ width, height });

    setDisplayResolution(next);
    setDisplayWidthInput(String(next.width));
    setDisplayHeightInput(String(next.height));
  };

  const selectDisplayResolution = (resolution: DisplayResolution) => {
    const next = normalizeDisplayResolution(resolution);

    setDisplayResolution(next);
    setDisplayWidthInput(String(next.width));
    setDisplayHeightInput(String(next.height));
  };

  const commitDisplayLayout = (layout?: Partial<DisplayLayout>) => {
    const next = normalizeDisplayLayout(
      {
        machineSlotWidth: Number(machineSlotWidthInput),
        rankingPanelWidth: Number(rankingPanelWidthInput),
        ...layout,
      },
      state.displayResolution,
    );

    setDisplayLayout(next);
    setMachineSlotWidthInput(String(next.machineSlotWidth));
    setRankingPanelWidthInput(String(next.rankingPanelWidth));
  };

  const resetDisplayLayout = () => {
    commitDisplayLayout(getDefaultDisplayLayout(state.displayResolution));
  };

  const openDisplayScreen = () => {
    const desktopApi = (
      window as Window & {
        gofitDesktop?: { openDisplay: () => Promise<void> };
      }
    ).gofitDesktop;

    if (desktopApi) {
      void desktopApi.openDisplay();
      return;
    }

    window.open("/display", "gofit-display");
  };

  useEffect(() => {
    if (state.machines.some((machine) => machine.machineId === selectedMachineId)) {
      return;
    }

    setSelectedMachineId(state.machines[0]?.machineId ?? 1);
  }, [selectedMachineId, state.machines]);

  useEffect(() => {
    setDisplayWidthInput(String(state.displayResolution.width));
    setDisplayHeightInput(String(state.displayResolution.height));
  }, [state.displayResolution.height, state.displayResolution.width]);

  useEffect(() => {
    setMachineSlotWidthInput(String(state.displayLayout.machineSlotWidth));
    setRankingPanelWidthInput(String(state.displayLayout.rankingPanelWidth));
  }, [
    state.displayLayout.machineSlotWidth,
    state.displayLayout.rankingPanelWidth,
  ]);

  return (
    <main className="admin-shell">
      <div className="admin-dashboard">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-brand">
            <div className="admin-logo">
              GOFIT <span>SPRINT</span>
            </div>
            <div className="admin-subtitle">CONTROL CENTER</div>
          </div>

          <nav className="admin-nav" aria-label="관리자 메뉴">
            {NAV_ITEMS.map((item) => (
              <NavButton
                key={item.id}
                label={item.label}
                icon={item.icon}
                active={activeSection === item.id}
                onClick={() => setActiveSection(item.id)}
              />
            ))}
          </nav>
        </aside>

        <section className="admin-content">
          <header className="admin-content-header">
            <button
              type="button"
              onClick={openDisplayScreen}
              className="admin-open-display"
              title="PC 프로그램 단축키: Ctrl + Alt + D"
            >
              <MonitorUp size="1.1em" strokeWidth={2.2} />
              전광판 화면 열기
            </button>
          </header>

          <div
            className={[
              "admin-dashboard-grid",
              `admin-dashboard-grid--${activeSection}`,
            ].join(" ")}
          >
            {activeSection === "overview" ? (
              <>
                <section className="admin-overview-hero">
                  <div className="admin-overview-title">
                    <span>CONTROL STATUS</span>
                    <h1>운영 현황</h1>
                    <p>
                      현재 챌린지, 머신 진행, 센서 수신 상태를 한 화면에서 확인합니다.
                    </p>
                  </div>
                  <div className="admin-overview-hero-status">
                    <RadioTower size="1.05em" strokeWidth={2.2} />
                    <span>LIVE CONTROL</span>
                  </div>
                </section>

                <section className="admin-overview-stats">
                  <OverviewStat
                    label="진행 중"
                    value={`${runningCount}대`}
                    caption={`${activeCount}대가 운영 흐름 안에 있음`}
                    tone="green"
                    icon={Activity}
                  />
                  <OverviewStat
                    label="대기 머신"
                    value={`${waitingCount}대`}
                    caption={`${assignedCount}명 배정 완료`}
                    tone="blue"
                    icon={Users}
                  />
                  <OverviewStat
                    label="완료"
                    value={`${completedCount}대`}
                    caption={`현재 랭킹 ${rankedRecords.length}건`}
                    tone="neutral"
                    icon={CheckCircle2}
                  />
                  <OverviewStat
                    label="센서 확인"
                    value={`${sensorAttentionCount}대`}
                    caption={sensorAttentionCount > 0 ? "확인 필요" : "특이사항 없음"}
                    tone={sensorAttentionCount > 0 ? "red" : "yellow"}
                    icon={AlertTriangle}
                  />
                </section>

                <section className="admin-card admin-overview-operation-strip">
                  <div className="admin-section-heading">
                    <h2>운영 설정</h2>
                    <span className="admin-live-pill">LIVE</span>
                  </div>
                  <div className="admin-overview-setting-list">
                    <div>
                      <span>챌린지</span>
                      <strong>{getChallengeLabel(state.challengeConfig)}</strong>
                    </div>
                    <div>
                      <span>출력 해상도</span>
                      <strong>{state.displayResolution.label}</strong>
                    </div>
                    <div>
                      <span>시작 준비</span>
                      <strong>{selectedStartCaption}</strong>
                    </div>
                  </div>
                </section>

                <section className="admin-card admin-overview-machines admin-machine-panel admin-machine-panel--operations">
                  <div className="admin-section-heading">
                    <h2 className="admin-machine-heading">
                      <Activity size="1.05em" />
                      머신별 운영 현황
                    </h2>
                    <div className="admin-overview-machine-tools">
                      <div className="admin-machine-heading-badges">
                        <span>{state.machineCount}대</span>
                        <span>선택 {selectedCount}대</span>
                      </div>
                      <button
                        type="button"
                        onClick={startSelected}
                        disabled={selectedStartableCount === 0}
                        className="admin-primary-action"
                      >
                        <Play size="1em" fill="currentColor" />
                        {state.participantAssignmentMode === "auto"
                          ? "자동 운영 중"
                          : "선택 시작"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingMachineAction({
                            type: "forceStop",
                            scope: "selected",
                            machineIds: selectedStoppableIds,
                          })
                        }
                        disabled={selectedStoppableIds.length === 0}
                        className="admin-danger-action"
                      >
                        <Pause size="1em" />
                        선택 강제 종료
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingMachineAction({
                            type: "reset",
                            scope: "selected",
                            machineIds: selectedMachineIds,
                          })
                        }
                        disabled={selectedMachineIds.length === 0}
                        className="admin-secondary-action"
                      >
                        <RotateCcw size="1em" />
                        선택 리셋
                      </button>
                    </div>
                  </div>

                  <div className="admin-machine-table-scroll">
                    <div className="admin-machine-table">
                      <div className="admin-machine-table-header">
                        <SelectionHeaderCheckbox
                          checked={allSelectableSelected}
                          indeterminate={hasPartialSelection}
                          disabled={selectableMachines.length === 0}
                          onChange={toggleAllRaceSelection}
                        />
                        <span>머신</span>
                        <span>참가자</span>
                        <span>상태</span>
                        <span>센서</span>
                        <span>제어</span>
                        <span>속도</span>
                        <span>설정 챌린지</span>
                        <span>갱신</span>
                      </div>

                      <div className="admin-machine-list">
                        {state.machines.length === 0 ? (
                          <div className="admin-machine-empty">
                            등록된 머신이 없습니다
                          </div>
                        ) : (
                          state.machines.map((machine) => (
                            <MachineRow
                              key={machine.machineId}
                              machine={machine}
                              challengeConfig={state.challengeConfig}
                              participantAssignmentMode={
                                state.participantAssignmentMode
                              }
                              recordUpdatedAt={getMachineRecordUpdatedAt(machine)}
                              rank={currentRanks.get(machine.machineId)}
                              selected={
                                machine.machineId === selectedMachine?.machineId
                              }
                              onSelect={() =>
                                setSelectedMachineId(machine.machineId)
                              }
                              onToggleSelected={() =>
                                toggleRaceSelection(machine.machineId)
                              }
                              onAssign={(participant) =>
                                assignParticipant(machine.machineId, participant)
                              }
                              onStart={() => startMachine(machine.machineId)}
                              onStop={() =>
                                setPendingMachineAction({
                                  type: "forceStop",
                                  scope: "single",
                                  machineId: machine.machineId,
                                })
                              }
                              onReset={() =>
                                setPendingMachineAction({
                                  type: "reset",
                                  scope: "single",
                                  machineId: machine.machineId,
                                })
                              }
                            />
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              </>
            ) : null}

            {activeSection === "challenge" ? (
              <ChallengeControls
                title="챌린지 설정"
                className="admin-challenge-card"
                config={state.challengeConfig}
                onChange={requestChallengeConfigChange}
              />
            ) : null}

            {activeSection === "machines" ? (
              <>
                <section className="admin-card admin-machine-command">
                  <div className="admin-section-heading">
                    <h1>머신 관리</h1>
                  </div>
                  <div className="admin-machine-command-actions">
                    <button
                      type="button"
                      onClick={addMachine}
                      disabled={state.machineCount >= MAX_MACHINE_COUNT}
                    >
                      <Plus size="1em" />
                      머신 추가
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelectedMachines}
                      disabled={!canDeleteSelected}
                      className="admin-danger-action"
                    >
                      <Trash2 size="1em" />
                      선택 삭제
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingFullReset(true)}
                      className="admin-danger-action"
                    >
                      <AlertTriangle size="1em" />
                      전체 초기화
                    </button>
                  </div>
                </section>

                <section className="admin-card admin-participant-assignment">
                  <div className="admin-section-heading admin-participant-assignment-heading">
                    <h2>운영 방식</h2>
                    <span className="admin-live-pill">
                      {getParticipantAssignmentModeLabel(
                        state.participantAssignmentMode,
                      )}
                    </span>
                  </div>
                  <div className="admin-participant-assignment-layout">
                    <div className="admin-segmented admin-participant-mode-toggle">
                      {(["manual", "auto"] as ParticipantAssignmentMode[]).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            className={
                              state.participantAssignmentMode === mode
                                ? "is-selected"
                                : ""
                            }
                            aria-pressed={
                              state.participantAssignmentMode === mode
                            }
                            onClick={() => requestParticipantModeChange(mode)}
                          >
                            {getParticipantAssignmentModeLabel(mode)}
                          </button>
                        ),
                      )}
                    </div>
                    <div className="admin-participant-assignment-summary">
                      <div>
                        <span>현재 방식</span>
                        <strong>
                          {getParticipantAssignmentModeLabel(
                            state.participantAssignmentMode,
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>다음 번호</span>
                        <strong>
                          {formatAutoParticipantPreview(
                            state.nextParticipantNumber,
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>시작 기준</span>
                        <strong>
                          {state.participantAssignmentMode === "auto"
                            ? "센서 감지"
                            : "운영자 시작"}
                        </strong>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="admin-machine-stats">
                  <MachineControlStat
                    label="등록 머신"
                    value={`${state.machineCount}대`}
                    caption={`최대 ${MAX_MACHINE_COUNT}대까지 구성`}
                    tone="neutral"
                    icon={Activity}
                  />
                  <MachineControlStat
                    label="총 이용수"
                    value={`${state.records.length}회`}
                    caption="전체 완료 기록"
                    tone="green"
                    icon={Users}
                  />
                  <MachineControlStat
                    label="센서 수신"
                    value={`${sensorReadyCount}대`}
                    caption="현재 데이터 수신 기준"
                    tone="blue"
                    icon={RadioTower}
                  />
                  <MachineControlStat
                    label="확인 필요"
                    value={`${sensorAttentionCount}대`}
                    caption={sensorAttentionCount > 0 ? `${sensorAttentionCount}대 확인 필요` : "센서 특이사항 없음"}
                    tone={sensorAttentionCount > 0 ? "red" : "yellow"}
                    icon={AlertTriangle}
                  />
                </section>

                <section className="admin-card admin-machine-panel admin-registry-panel">
                  <div className="admin-section-heading">
                    <h2 className="admin-machine-heading">
                      <Activity size="1.05em" />
                      머신 목록
                    </h2>
                    <div className="admin-machine-heading-badges">
                      <span>{state.machineCount}대</span>
                      <span>선택 {selectedCount}대</span>
                    </div>
                  </div>

                  <div className="admin-machine-table-scroll">
                    <div className="admin-machine-table">
                      <div className="admin-machine-table-header">
                        <SelectionHeaderCheckbox
                          checked={allSelectableSelected}
                          indeterminate={hasPartialSelection}
                          disabled={selectableMachines.length === 0}
                          onChange={toggleAllRaceSelection}
                        />
                        <span>머신</span>
                        <span>블루투스 이름</span>
                        <span>고정 센서</span>
                        <span>센서</span>
                        <span>총 이용수</span>
                        <span>최근 기록</span>
                      </div>

                      <div className="admin-machine-list">
                        {state.machines.length === 0 ? (
                          <div className="admin-machine-empty">
                            등록된 머신이 없습니다
                          </div>
                        ) : (
                          state.machines.map((machine) => (
                            <MachineRegistryRow
                              key={machine.machineId}
                              machine={machine}
                              usage={
                                usageStatsByMachine.get(machine.machineId) ??
                                createEmptyMachineUsageStats()
                              }
                              selected={machine.machineId === selectedMachine?.machineId}
                              onSelect={() => setSelectedMachineId(machine.machineId)}
                              onToggleSelected={() =>
                                toggleRaceSelection(machine.machineId)
                              }
                            />
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                <MachineRegistryDetailPanel
                  machine={selectedMachine}
                  usage={selectedMachineUsage}
                  onRegisterSensor={openSensorRegistration}
                  onReconnectSensor={reconnectSensor}
                  isReconnectingSensor={
                    selectedMachine?.machineId === reconnectingSensorMachineId
                  }
                  reconnectSensorError={
                    selectedMachine &&
                    sensorReconnectError?.machineId === selectedMachine.machineId
                      ? sensorReconnectError.message
                      : null
                  }
                />
              </>
            ) : null}

            {activeSection === "ranking" ? (
              <section className="admin-card admin-ranking-panel admin-ranking-panel--full">
                <div className="admin-ranking-toolbar">
                  <div>
                    <h1 className="admin-ranking-title">
                      <Flag size="1.05em" />
                      랭킹
                    </h1>
                    <p>
                      {getChallengeTypeLabel(activeRankingType)} ·{" "}
                      {getRankingTargetLabel(activeRankingConfig)}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="admin-danger-action admin-ranking-reset"
                    onClick={() => setPendingRankingReset(activeRankingType)}
                    disabled={activeRankingRecords.length === 0}
                  >
                    <Trash2 size="1em" />
                    {getChallengeTypeShortLabel(activeRankingType)} 랭킹 초기화
                  </button>
                </div>

                <div className="admin-ranking-tabs">
                  {(["time", "distance"] as ChallengeType[]).map(
                    (challengeType) => (
                      <button
                        key={challengeType}
                        type="button"
                        aria-pressed={activeRankingType === challengeType}
                        className={
                          activeRankingType === challengeType
                            ? "is-selected"
                            : ""
                        }
                        onClick={() => setActiveRankingType(challengeType)}
                      >
                        <span>{getChallengeTypeLabel(challengeType)}</span>
                        <strong>
                          {rankedRecordsByType[challengeType].length}건
                        </strong>
                      </button>
                    ),
                  )}
                </div>

                <div className="admin-ranking-list admin-scroll">
                  <div className="admin-ranking-table-header">
                    <span>순위</span>
                    <span>참가자</span>
                    <span>기록</span>
                    <span>기준</span>
                    <span>머신</span>
                    <span>일시</span>
                  </div>

                  {activeRankingRecords.length === 0 ? (
                    <div className="admin-ranking-empty">
                      등록된 랭킹이 없습니다
                    </div>
                  ) : (
                    top200
                      .filter((record): record is NonNullable<typeof record> =>
                        Boolean(record),
                      )
                      .map((record) => (
                        <div key={record.id} className="admin-ranking-row">
                          <div className="admin-ranking-rank">{record.rank}</div>
                          <div className="admin-ranking-name">
                            {record.participant}
                          </div>
                          <div className="admin-ranking-score">
                            {getRankingScore(record)}
                          </div>
                          <div className="admin-ranking-basis">
                            {record.challengeType === "time"
                              ? `${record.targetTime}s`
                              : `${record.targetDistance}m`}
                          </div>
                          <div className="admin-ranking-machine">
                            M{record.machineId}
                          </div>
                          <div className="admin-ranking-time">
                            {formatUpdatedTime(record.createdAt)}
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </section>
            ) : null}

            {activeSection === "display" ? (
              <>
                <section className="admin-card admin-resolution-card">
                  <div className="admin-section-heading">
                    <h1>출력 해상도</h1>
                    <span>{state.displayResolution.label}</span>
                  </div>
                  <div className="admin-preset-grid">
                    {DISPLAY_RESOLUTION_PRESETS.map((resolution) => (
                      <button
                        key={resolution.label}
                        type="button"
                        onClick={() => selectDisplayResolution(resolution)}
                        className={
                          state.displayResolution.width === resolution.width &&
                          state.displayResolution.height === resolution.height
                            ? "is-selected"
                            : ""
                        }
                        aria-pressed={
                          state.displayResolution.width === resolution.width &&
                          state.displayResolution.height === resolution.height
                        }
                      >
                        {resolution.label}
                      </button>
                    ))}
                  </div>
                  <div className="admin-resolution-inputs">
                    <input
                      value={displayWidthInput}
                      onChange={(event) =>
                        setDisplayWidthInput(event.target.value)
                      }
                      onBlur={commitDisplayResolution}
                      inputMode="numeric"
                      aria-label="출력 가로 해상도"
                    />
                    <input
                      value={displayHeightInput}
                      onChange={(event) =>
                        setDisplayHeightInput(event.target.value)
                      }
                      onBlur={commitDisplayResolution}
                      inputMode="numeric"
                      aria-label="출력 세로 해상도"
                    />
                    <button type="button" onClick={commitDisplayResolution}>
                      적용
                    </button>
                  </div>
                </section>

                <section className="admin-card admin-display-layout-card">
                  <div className="admin-section-heading">
                    <h2>전광판 레이아웃</h2>
                    <span>
                      {displayCanvasWidth} x {displayCanvasHeight}
                    </span>
                  </div>
                  <div className="admin-display-layout-grid">
                    <div className="admin-display-layout-control">
                      <div className="admin-option-label">머신 1대 화면 폭</div>
                      <div className="admin-preset-grid admin-preset-grid--compact">
                        {displayLayoutMachinePresets.map((preset) => (
                          <button
                            key={`machine-${preset.label}-${preset.value}`}
                            type="button"
                            onClick={() =>
                              commitDisplayLayout({
                                machineSlotWidth: preset.value,
                              })
                            }
                            className={
                              normalizedDisplayLayout.machineSlotWidth ===
                              preset.value
                                ? "is-selected"
                                : ""
                            }
                            aria-pressed={
                              normalizedDisplayLayout.machineSlotWidth ===
                              preset.value
                            }
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div className="admin-resolution-inputs admin-resolution-inputs--single">
                        <input
                          value={machineSlotWidthInput}
                          onChange={(event) =>
                            setMachineSlotWidthInput(event.target.value)
                          }
                          onBlur={() => commitDisplayLayout()}
                          inputMode="numeric"
                          aria-label="머신 1대 화면 폭"
                        />
                        <button type="button" onClick={() => commitDisplayLayout()}>
                          적용
                        </button>
                      </div>
                      <div className="admin-layout-caption">
                        {normalizedDisplayLayout.machineSlotWidth} x{" "}
                        {displayCanvasHeight}
                      </div>
                    </div>

                    <div className="admin-display-layout-control">
                      <div className="admin-option-label">랭킹창 폭</div>
                      <div className="admin-preset-grid admin-preset-grid--compact">
                        {displayLayoutRankingPresets.map((preset) => (
                          <button
                            key={`ranking-${preset.label}-${preset.value}`}
                            type="button"
                            onClick={() =>
                              commitDisplayLayout({
                                rankingPanelWidth: preset.value,
                              })
                            }
                            className={
                              normalizedDisplayLayout.rankingPanelWidth ===
                              preset.value
                                ? "is-selected"
                                : ""
                            }
                            aria-pressed={
                              normalizedDisplayLayout.rankingPanelWidth ===
                              preset.value
                            }
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div className="admin-resolution-inputs admin-resolution-inputs--single">
                        <input
                          value={rankingPanelWidthInput}
                          onChange={(event) =>
                            setRankingPanelWidthInput(event.target.value)
                          }
                          onBlur={() => commitDisplayLayout()}
                          inputMode="numeric"
                          aria-label="랭킹창 폭"
                        />
                        <button type="button" onClick={() => commitDisplayLayout()}>
                          적용
                        </button>
                      </div>
                      <div className="admin-layout-caption">
                        {normalizedDisplayLayout.rankingPanelWidth} x{" "}
                        {displayCanvasHeight}
                      </div>
                    </div>

                    <div className="admin-display-layout-readout">
                      <div>
                        <span>머신 영역</span>
                        <strong>
                          {displayMachineStripWidth} x {displayCanvasHeight}
                        </strong>
                      </div>
                      <div>
                        <span>랭킹 영역</span>
                        <strong>
                          {normalizedDisplayLayout.rankingPanelWidth} x{" "}
                          {displayCanvasHeight}
                        </strong>
                      </div>
                      <div>
                        <span>최종 캔버스</span>
                        <strong>
                          {displayCanvasWidth} x {displayCanvasHeight}
                        </strong>
                      </div>
                      <div>
                        <span>여유 가로</span>
                        <strong>{displayUnusedWidth}px</strong>
                      </div>
                      <button type="button" onClick={resetDisplayLayout}>
                        기본값 복원
                      </button>
                    </div>
                  </div>
                </section>

                <section className="admin-card admin-display-card">
                  <div className="admin-section-heading">
                    <h2>전광판 출력</h2>
                    <span>{state.machineCount}대</span>
                  </div>
                  <p className="admin-help">
                    전광판은 별도 창에서 열립니다. 머신 수가 늘어나면 LED
                    캔버스가 가로로 확장되는 구조를 유지합니다.
                  </p>
                  <button
                    type="button"
                    onClick={openDisplayScreen}
                    className="admin-open-display admin-open-display--panel"
                    title="PC 프로그램 단축키: Ctrl + Alt + D"
                  >
                    <MonitorUp size="1.1em" strokeWidth={2.2} />
                    전광판 화면 열기
                  </button>
                </section>
              </>
            ) : null}
          </div>
        </section>
      </div>

      {pendingChallengeChange ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="challenge-reset-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="challenge-reset-dialog-title">챌린지 설정 변경</h2>
              <span>
                {pendingChallengeChange.resetTypes
                  .map(getChallengeTypeShortLabel)
                  .join(" / ")}
              </span>
            </div>
            <p>
              챌린지 목표값이 변경되면 해당 챌린지 랭킹이 초기화됩니다.
              계속 진행할까요?
            </p>
            <div className="admin-modal-summary">
              <span>변경 후 설정</span>
              <strong>{getChallengeLabel(pendingChallengeChange.nextConfig)}</strong>
            </div>
            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setPendingChallengeChange(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="admin-danger-action"
                onClick={confirmChallengeConfigChange}
              >
                변경 및 초기화
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {pendingMachineAction ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="machine-action-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="machine-action-dialog-title">
                {pendingMachineActionTargetLabel} {pendingMachineActionTitle}
              </h2>
              <span>
                {pendingActionMachine
                  ? STATUS_LABEL[pendingActionMachine.status]
                  : pendingMachineAction.scope === "selected"
                  ? `${pendingMachineAction.machineIds.length}대 선택`
                  : "대기중"}
              </span>
            </div>
            <p>
              {pendingMachineAction.type === "forceStop"
                ? "강제 종료하면 현재 기록은 랭킹에 반영되지 않습니다. 계속 진행할까요?"
                : "선택한 머신 화면과 진행 상태를 초기화합니다. 랭킹에는 반영되지 않습니다. 계속 진행할까요?"}
            </p>
            <div className="admin-modal-summary">
              <span>대상 머신</span>
              <strong>
                {pendingMachineAction.scope === "selected"
                  ? pendingMachineAction.machineIds
                      .map((machineId) => `M${machineId}`)
                      .join(", ")
                  : `MACHINE ${pendingMachineAction.machineId}`}
                {pendingMachineAction.scope === "single" &&
                pendingActionMachine?.participant
                  ? ` · ${pendingActionMachine.participant}`
                  : ""}
              </strong>
            </div>
            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setPendingMachineAction(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="admin-danger-action"
                onClick={confirmMachineAction}
              >
                {pendingMachineActionTitle}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {sensorRegistrationMachine ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal admin-sensor-register-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sensor-register-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="sensor-register-dialog-title">
                M{sensorRegistrationMachine.machineId} 고정 센서 등록
              </h2>
              <span>
                {sensorRegistrationMachine.sensorId ? "등록됨" : "미등록"}
              </span>
            </div>
            <p>
              브라우저 블루투스 선택창에서 이 머신에 고정할 러닝 센서를
              선택합니다. 등록 후 이 머신은 저장된 센서 기준으로만 연결됩니다.
            </p>
            <div className="admin-modal-summary admin-sensor-register-summary">
              <span>현재 고정 센서</span>
              <strong>{getMachineSensorName(sensorRegistrationMachine)}</strong>
              <small>
                {sensorRegistrationMachine.sensorRegisteredAt
                  ? `등록 ${formatUpdatedTime(
                      sensorRegistrationMachine.sensorRegisteredAt,
                    )}`
                  : "등록된 센서가 없습니다."}
              </small>
            </div>
            {sensorRegistrationError ? (
              <p className="admin-modal-error">{sensorRegistrationError}</p>
            ) : null}
            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={closeSensorRegistration}
                disabled={isRegisteringSensor}
              >
                닫기
              </button>
              {sensorRegistrationMachine.sensorId ? (
                <button
                  type="button"
                  className="admin-danger-action"
                  onClick={confirmSensorClear}
                  disabled={isRegisteringSensor || isActive(sensorRegistrationMachine)}
                >
                  고정 해제
                </button>
              ) : null}
              <button
                type="button"
                className="admin-primary-action"
                onClick={confirmSensorRegistration}
                disabled={isRegisteringSensor || isActive(sensorRegistrationMachine)}
              >
                <RadioTower size="1em" strokeWidth={2.1} />
                {isRegisteringSensor
                  ? "센서 검색 중..."
                  : sensorRegistrationMachine.sensorId
                  ? "다른 센서로 변경"
                  : "러닝 센서 검색"}
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {pendingParticipantMode ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="participant-mode-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="participant-mode-dialog-title">운영 방식 변경</h2>
              <span>
                {getParticipantAssignmentModeLabel(pendingParticipantMode)}
              </span>
            </div>
            <p>
              운영 방식이 변경되면 기존 랭킹과 현재 참가자 배정이 초기화됩니다.
              자동 참가자 번호도 001부터 다시 시작합니다.
              계속 진행할까요?
            </p>
            <div className="admin-modal-summary">
              <span>변경 후 운영</span>
              <strong>
                {getParticipantAssignmentModeLabel(pendingParticipantMode)}
              </strong>
            </div>
            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setPendingParticipantMode(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="admin-danger-action"
                onClick={confirmParticipantModeChange}
              >
                변경 및 초기화
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {pendingFullReset ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="full-reset-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="full-reset-dialog-title">전체 초기화</h2>
              <span>위험 작업</span>
            </div>
            <p>
              운영 데이터를 초기화합니다. 시간/거리 랭킹, 자동 참가자 번호,
              현재 머신 참가자 이름, 머신 진행 상태, 센서/타이머 상태가
              초기화됩니다. 운영 방식은 유지됩니다.
            </p>
            <div className="admin-modal-summary">
              <span>초기화 후 다음 번호</span>
              <strong>{formatAutoParticipantPreview(1)}</strong>
            </div>
            <div className="admin-modal-actions">
              <button type="button" onClick={() => setPendingFullReset(false)}>
                취소
              </button>
              <button
                type="button"
                className="admin-danger-action"
                onClick={confirmFullReset}
              >
                전체 초기화
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {pendingRankingReset ? (
        <div className="admin-modal-backdrop" role="presentation">
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ranking-reset-dialog-title"
          >
            <div className="admin-modal-heading">
              <h2 id="ranking-reset-dialog-title">랭킹 초기화</h2>
              <span>{getChallengeTypeLabel(pendingRankingReset)}</span>
            </div>
            <p>
              현재 선택한 {getChallengeTypeLabel(pendingRankingReset)} 랭킹
              기록을 삭제합니다. 계속 진행할까요?
            </p>
            <div className="admin-modal-actions">
              <button type="button" onClick={() => setPendingRankingReset(null)}>
                취소
              </button>
              <button
                type="button"
                className="admin-danger-action"
                onClick={confirmRankingReset}
              >
                초기화
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
