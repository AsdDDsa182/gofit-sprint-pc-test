"use client";

import { useLayoutEffect } from "react";

const APP_HEIGHT_VARIABLE = "--app-height";
const SETTLE_DELAYS = [50, 250, 750, 1500];

function readViewportHeight() {
  const visualViewportHeight = window.visualViewport?.height;
  const measuredHeight =
    typeof visualViewportHeight === "number" && visualViewportHeight > 0
      ? visualViewportHeight
      : window.innerHeight;

  return Math.max(1, Math.round(measuredHeight));
}

function applyViewportHeight() {
  document.documentElement.style.setProperty(
    APP_HEIGHT_VARIABLE,
    `${readViewportHeight()}px`,
  );
}

export function ViewportHeightController() {
  useLayoutEffect(() => {
    let animationFrame = 0;
    const settleTimers: number[] = [];

    const scheduleApply = () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }

      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        applyViewportHeight();
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleApply();
      }
    };

    applyViewportHeight();
    SETTLE_DELAYS.forEach((delay) => {
      settleTimers.push(window.setTimeout(applyViewportHeight, delay));
    });

    window.addEventListener("resize", scheduleApply, { passive: true });
    window.addEventListener("orientationchange", scheduleApply);
    window.addEventListener("pageshow", scheduleApply);
    window.addEventListener("focus", scheduleApply);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.visualViewport?.addEventListener("resize", scheduleApply, {
      passive: true,
    });
    window.visualViewport?.addEventListener("scroll", scheduleApply, {
      passive: true,
    });

    return () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }

      settleTimers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("resize", scheduleApply);
      window.removeEventListener("orientationchange", scheduleApply);
      window.removeEventListener("pageshow", scheduleApply);
      window.removeEventListener("focus", scheduleApply);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.visualViewport?.removeEventListener("resize", scheduleApply);
      window.visualViewport?.removeEventListener("scroll", scheduleApply);
    };
  }, []);

  return null;
}
