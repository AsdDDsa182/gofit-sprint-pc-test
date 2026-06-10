"use client";

import { useEffect } from "react";

const CACHE_PREFIX = "gofit-sprint-";
const SW_UPDATE_RELOAD_KEY = "gofit-sprint-sw-updated-v3";

function canRegisterServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return false;
  }

  return (
    window.isSecureContext ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  );
}

function cleanupDevelopmentPwaCache() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((registration) => registration.unregister()),
        ),
      )
      .catch(() => undefined);
  }

  if ("caches" in window) {
    window.caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName.startsWith(CACHE_PREFIX))
            .map((cacheName) => window.caches.delete(cacheName)),
        ),
      )
      .catch(() => undefined);
  }
}

export function PWARegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      cleanupDevelopmentPwaCache();
      return;
    }

    if (!canRegisterServiceWorker()) {
      return;
    }

    const reloadOnceForServiceWorkerUpdate = () => {
      if (window.sessionStorage.getItem(SW_UPDATE_RELOAD_KEY)) {
        return;
      }

      window.sessionStorage.setItem(SW_UPDATE_RELOAD_KEY, "1");
      window.location.reload();
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "GOFIT_SW_UPDATED") {
        reloadOnceForServiceWorkerUpdate();
      }
    };

    navigator.serviceWorker.addEventListener(
      "message",
      handleServiceWorkerMessage,
    );

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => registration.update())
        .catch(() => undefined);
    };

    if (document.readyState === "complete") {
      register();
      return () =>
        navigator.serviceWorker.removeEventListener(
          "message",
          handleServiceWorkerMessage,
        );
    }

    window.addEventListener("load", register, { once: true });

    return () => {
      window.removeEventListener("load", register);
      navigator.serviceWorker.removeEventListener(
        "message",
        handleServiceWorkerMessage,
      );
    };
  }, []);

  return null;
}
