import type { NextConfig } from "next";

const isOfflineExport = process.env.GOFIT_OFFLINE_EXPORT === "1";

const nextConfig: NextConfig = isOfflineExport
  ? {
      output: "export",
      trailingSlash: true,
      images: {
        unoptimized: true,
      },
    }
  : {
      async headers() {
        return [
          {
            source: "/",
            headers: [
              {
                key: "Cache-Control",
                value: "no-store, no-cache, must-revalidate, proxy-revalidate",
              },
            ],
          },
          {
            source: "/sw.js",
            headers: [
              {
                key: "Cache-Control",
                value: "no-store, no-cache, must-revalidate, proxy-revalidate",
              },
            ],
          },
          {
            source: "/manifest.webmanifest",
            headers: [
              {
                key: "Cache-Control",
                value: "no-cache",
              },
            ],
          },
        ];
      },
    };

export default nextConfig;
