import { Capacitor } from "@capacitor/core";
import { createCapacitorRunnSensorProvider } from "./capacitor-runn-provider";
import { createMockRunnSensorProvider } from "./mock-runn-provider";
import type { RunnSensorProvider } from "./types";

export function createDefaultRunnSensorProvider(): RunnSensorProvider {
  if (Capacitor.isNativePlatform()) {
    return createCapacitorRunnSensorProvider();
  }

  return createMockRunnSensorProvider();
}
