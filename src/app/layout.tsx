import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource/orbitron/latin.css";
import "pretendard/dist/web/static/pretendard.css";
import "./globals.css";
import { PWARegister } from "./pwa-register";
import { ViewportDebug } from "./viewport-debug";

const viewportDebugScript = `
(function () {
  var storageKey = "gofit.viewportDebug";
  var params = new URLSearchParams(window.location.search);
  var debugRequested = params.get("debugViewport") === "1";
  var debugDisabled = params.get("debugViewport") === "0";
  var enabled = false;

  try {
    if (debugDisabled) {
      window.localStorage.removeItem(storageKey);
    }

    if (debugRequested && params.get("persistViewportDebug") === "1") {
      window.localStorage.setItem(storageKey, "1");
    }

    enabled =
      !debugDisabled &&
      (debugRequested || window.localStorage.getItem(storageKey) === "1");
  } catch (error) {
    enabled = debugRequested && !debugDisabled;
  }

  window.__gofitViewportDebug = {
    enabled: enabled,
    samples: [],
    snap: function () {}
  };

  if (!enabled) {
    return;
  }

  function ensureSafeProbe() {
    var probe = document.getElementById("__gofit_safe_area_probe");

    if (probe) {
      return probe;
    }

    probe = document.createElement("div");
    probe.id = "__gofit_safe_area_probe";
    probe.setAttribute("aria-hidden", "true");
    probe.style.position = "fixed";
    probe.style.inset = "0";
    probe.style.width = "0";
    probe.style.height = "0";
    probe.style.pointerEvents = "none";
    probe.style.visibility = "hidden";
    probe.style.paddingTop = "env(safe-area-inset-top, 0px)";
    probe.style.paddingRight = "env(safe-area-inset-right, 0px)";
    probe.style.paddingBottom = "env(safe-area-inset-bottom, 0px)";
    probe.style.paddingLeft = "env(safe-area-inset-left, 0px)";
    document.documentElement.appendChild(probe);
    return probe;
  }

  function getDisplayMode() {
    if (window.matchMedia("(display-mode: fullscreen)").matches) {
      return "fullscreen";
    }

    if (window.matchMedia("(display-mode: standalone)").matches) {
      return "standalone";
    }

    if (window.matchMedia("(display-mode: minimal-ui)").matches) {
      return "minimal-ui";
    }

    return "browser";
  }

  function rectToString(element) {
    if (!element) {
      return null;
    }

    var rect = element.getBoundingClientRect();
    return [
      Math.round(rect.x),
      Math.round(rect.y),
      Math.round(rect.width),
      Math.round(rect.height)
    ].join(",");
  }

  function snap(tag) {
    var safeProbe = ensureSafeProbe();
    var safeStyle = window.getComputedStyle(safeProbe);
    var htmlStyle = window.getComputedStyle(document.documentElement);
    var bodyStyle = document.body ? window.getComputedStyle(document.body) : null;
    var appRoot = document.querySelector(".app-root");
    var appRootStyle = appRoot ? window.getComputedStyle(appRoot) : null;

    window.__gofitViewportDebug.samples.push({
      tag: tag,
      time: Math.round(window.performance.now()),
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      outerWidth: window.outerWidth,
      outerHeight: window.outerHeight,
      clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight,
      visualWidth: window.visualViewport ? Math.round(window.visualViewport.width) : null,
      visualHeight: window.visualViewport ? Math.round(window.visualViewport.height) : null,
      visualOffsetTop: window.visualViewport ? Math.round(window.visualViewport.offsetTop) : null,
      visualOffsetLeft: window.visualViewport ? Math.round(window.visualViewport.offsetLeft) : null,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      devicePixelRatio: window.devicePixelRatio,
      displayMode: getDisplayMode(),
      safeTop: safeStyle.paddingTop,
      safeRight: safeStyle.paddingRight,
      safeBottom: safeStyle.paddingBottom,
      safeLeft: safeStyle.paddingLeft,
      htmlBackground: htmlStyle.backgroundColor,
      bodyBackground: bodyStyle ? bodyStyle.backgroundColor : null,
      appRootRect: rectToString(appRoot),
      appRootBackground: appRootStyle ? appRootStyle.backgroundColor : null,
      serviceWorkerController:
        "serviceWorker" in navigator ? Boolean(navigator.serviceWorker.controller) : null
    });

    if (window.__gofitViewportDebug.samples.length > 80) {
      window.__gofitViewportDebug.samples.shift();
    }
  }

  window.__gofitViewportDebug.snap = snap;
  snap("beforeInteractive");

  window.addEventListener("DOMContentLoaded", function () {
    snap("domContentLoaded");
  });
  window.addEventListener("load", function () {
    snap("load");
  });
  window.addEventListener("resize", function () {
    snap("window-resize");
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", function () {
      snap("visualViewport-resize");
    });
    window.visualViewport.addEventListener("scroll", function () {
      snap("visualViewport-scroll");
    });
  }

  window.requestAnimationFrame(function () {
    snap("raf-1");
    window.requestAnimationFrame(function () {
      snap("raf-2");
    });
  });

  [50, 100, 250, 500, 1000, 2000, 3000].forEach(function (delay) {
    window.setTimeout(function () {
      snap(delay + "ms");
    }, delay);
  });
})();
`;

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
    <html lang="ko">
      <body>
        <script
          id="gofit-viewport-debug"
          dangerouslySetInnerHTML={{ __html: viewportDebugScript }}
        />
        {process.env.NODE_ENV !== "production" ? (
          <Script
            id="gofit-dev-pwa-cleanup"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: developmentPwaCleanupScript }}
          />
        ) : null}
        <PWARegister />
        {children}
        <ViewportDebug />
      </body>
    </html>
  );
}
