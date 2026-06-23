export type RunnSensorStatus =
  | "idle"
  | "scanning"
  | "connecting"
  | "connected"
  | "receiving"
  | "ready"
  | "error";

export type RunnSensorDevice = {
  deviceId: string;
  name: string | null;
  rssi: number | null;
};

export type RunnSensorSample = {
  speedKph: number;
  speedMps: number;
  rawSpeedKph: number | null;
  rawSpeedMps: number | null;
  speedSource: "ftms" | "rsc" | null;
  distanceSource: "ftms" | "rsc" | null;
  totalDistanceMeters: number | null;
  distanceSequence: number;
  distanceTimestamp: number | null;
  inclineGrade: number | null;
  cadence: number | null;
  speedUpdated: boolean;
  speedSequence: number;
  speedTimestamp: number | null;
  timestamp: number;
  deviceId: string | null;
};

export type RunnSensorSnapshot = {
  status: RunnSensorStatus;
  sample: RunnSensorSample | null;
  discoveredDevices: RunnSensorDevice[];
  connectedDevice: RunnSensorDevice | null;
  errorMessage: string | null;
};

export type RunnSensorListener = (snapshot: RunnSensorSnapshot) => void;

export type RunnSensorConnectOptions = {
  deviceId?: string | null;
  deviceName?: string | null;
  allowPrompt?: boolean;
};

export type RunnSensorProvider = {
  scan: () => Promise<void>;
  connect: (options?: RunnSensorConnectOptions) => Promise<void>;
  disconnect: () => void;
  getSnapshot: () => RunnSensorSnapshot;
  subscribe: (listener: RunnSensorListener) => () => void;
};
