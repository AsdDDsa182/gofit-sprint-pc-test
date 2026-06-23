import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.gofit.sprint",
  appName: "GOFIT SPRINT",
  webDir: "out",
  android: {
    allowMixedContent: false,
  },
};

export default config;
