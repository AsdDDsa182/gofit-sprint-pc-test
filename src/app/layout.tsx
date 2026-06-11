import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource/orbitron/latin.css";
import "pretendard/dist/web/static/pretendard.css";
import "./globals.css";
import { PWARegister } from "./pwa-register";
import { ViewportHeightController } from "./viewport-height-controller";

const developmentPwaCleanupScript = `
(function () {
  var reloadKey = "gofit-dev-sw-cleaned-v2";
  var cleanupTasks = [];

  if ("serviceWorker" in navigator) {
    cleanupTasks.push(
      navigator.serviceWorker
        .getRegistrations()
        .then(function (registrations) {
          return Promise.all(
            registrations.map(function (registration) {
              return registration.unregister();
            })
          );
        })
        .catch(function () {})
    );
  }

  if ("caches" in window) {
    cleanupTasks.push(
      window.caches
        .keys()
        .then(function (cacheNames) {
          return Promise.all(
            cacheNames
              .filter(function (cacheName) {
                return cacheName.indexOf("gofit-sprint-") === 0;
              })
              .map(function (cacheName) {
                return window.caches.delete(cacheName);
              })
          );
        })
        .catch(function () {})
    );
  }

  if (!cleanupTasks.length) {
    return;
  }

  Promise.all(cleanupTasks).then(function () {
    if (
      navigator.serviceWorker &&
      navigator.serviceWorker.controller &&
      !window.sessionStorage.getItem(reloadKey)
    ) {
      window.sessionStorage.setItem(reloadKey, "1");
      window.location.reload();
    }
  });
})();
`;

export const metadata: Metadata = {
  applicationName: "GOFIT SPRINT",
  title: "GOFIT SPRINT",
  description: "GOFIT SPRINT challenge prototype",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GOFIT SPRINT",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" style={{ backgroundColor: "#000000" }}>
      <body style={{ backgroundColor: "#000000" }}>
        {process.env.NODE_ENV !== "production" ? (
          <Script
            id="gofit-dev-pwa-cleanup"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: developmentPwaCleanupScript }}
          />
        ) : null}
        <ViewportHeightController />
        <PWARegister />
        {children}
      </body>
    </html>
  );
}
