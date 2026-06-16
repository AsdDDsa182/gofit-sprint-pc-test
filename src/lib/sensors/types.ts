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

export type RunnDistanceSource = "ftms" | "rsc" | "speed";

export type RunnSensorSample = {
  speedKph: number;
  speedMps: number;
  rawSpeedKph: number | null;
  rawSpeedMps: number | null;
  inclineGrade: number | null;
  cadence: number | null;
  totalDistanceMeters: number | null;
  ftmsTotalDistanceMeters: number | null;
  rscTotalDistanceMeters: number | null;
  totalDistanceSource: Exclude<RunnDistanceSource, "speed"> | null;
  speedUpdated: boolean;
  totalDistanceUpdated: boolean;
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
};

export type RunnSensorProvider = {
  scan: () => Promise<void>;
  connect: (options?: RunnSensorConnectOptions) => Promise<void>;
  disconnect: () => void;
  getSnapshot: () => RunnSensorSnapshot;
  subscribe: (listener: RunnSensorListener) => () => void;
};
