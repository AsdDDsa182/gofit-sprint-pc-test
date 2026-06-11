import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.gofit.sprint",
  appName: "GOFIT SPRINT",
  webDir: "native-shell",
  server: {
    url: "https://gofit-sprint.vercel.app",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
