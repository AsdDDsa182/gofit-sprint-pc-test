"use client";

import { useEffect, useMemo, useState } from "react";

type ViewportDebugSample = {
  tag: string;
  time: number;
  innerWidth: number;
  innerHeight: number;
  outerWidth: number;
  outerHeight: number;
  clientWidth: number;
  clientHeight: number;
  visualWidth: number | null;
  visualHeight: number | null;
  visualOffsetTop: number | null;
  visualOffsetLeft: number | null;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  displayMode: string;
  safeTop: string;
  safeRight: string;
  safeBottom: string;
  safeLeft: string;
  htmlBackground: string;
  bodyBackground: string;
  appRootRect: string | null;
  appRootBackground: string | null;
  serviceWorkerController: boolean | null;
};

type ViewportDebugState = {
  enabled: boolean;
  samples: ViewportDebugSample[];
  snap?: (tag: string) => void;
};

declare global {
  interface Window {
    __gofitViewportDebug?: ViewportDebugState;
  }
}

const DEBUG_STORAGE_KEY = "gofit.viewportDebug";

function shouldEnableViewportDebug() {
  const params = new URLSearchParams(window.location.search);

  if (params.get("debugViewport") === "0") {
    window.localStorage.removeItem(DEBUG_STORAGE_KEY);
    return false;
  }

  if (params.get("debugViewport") === "1") {
    if (params.get("persistViewportDebug") === "1") {
      window.localStorage.setItem(DEBUG_STORAGE_KEY, "1");
    }

    return true;
  }

  return window.localStorage.getItem(DEBUG_STORAGE_KEY) === "1";
}

function getDebugState() {
  return window.__gofitViewportDebug ?? { enabled: false, samples: [] };
}

export function ViewportDebug() {
  const [enabled, setEnabled] = useState(false);
  const [samples, setSamples] = useState<ViewportDebugSample[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let nextEnabled = false;

    try {
      nextEnabled = shouldEnableViewportDebug();
    } catch {
      nextEnabled = false;
    }

    setEnabled(nextEnabled);

    if (!nextEnabled) {
      return undefined;
    }

    window.__gofitViewportDebug?.snap?.("debug-panel-mounted");

    const update = () => {
      const state = getDebugState();
      setSamples([...state.samples]);
    };

    update();

    const interval = window.setInterval(update, 250);

    return () => window.clearInterval(interval);
  }, []);

  const latest = samples.at(-1);

  const reportText = useMemo(
    () =>
      JSON.stringify(
        {
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
          url: typeof location !== "undefined" ? location.href : "",
          generatedAt: new Date().toISOString(),
          samples,
        },
        null,
        2,
      ),
    [samples],
  );

  if (!enabled) {
    return null;
  }

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  const disableDebug = () => {
    window.localStorage.removeItem(DEBUG_STORAGE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.set("debugViewport", "0");
    url.searchParams.delete("persistViewportDebug");
    window.location.href = url.toString();
  };

  return (
    <section className="viewport-debug-panel">
      <div className="viewport-debug-header">
        <strong>VIEWPORT DEBUG</strong>
        <div className="viewport-debug-actions">
          <button type="button" onClick={copyReport}>
            {copied ? "복사됨" : "복사"}
          </button>
          <button type="button" onClick={disableDebug}>
            끄기
          </button>
        </div>
      </div>

      <div className="viewport-debug-grid">
        <span>samples</span>
        <b>{samples.length}</b>
        <span>mode</span>
        <b>{latest?.displayMode ?? "-"}</b>
        <span>inner</span>
        <b>
          {latest ? `${latest.innerWidth} x ${latest.innerHeight}` : "-"}
        </b>
        <span>visual</span>
        <b>
          {latest
            ? `${latest.visualWidth ?? "-"} x ${latest.visualHeight ?? "-"}`
            : "-"}
        </b>
        <span>client</span>
        <b>
          {latest ? `${latest.clientWidth} x ${latest.clientHeight}` : "-"}
        </b>
        <span>safe top</span>
        <b>{latest?.safeTop ?? "-"}</b>
        <span>app rect</span>
        <b>{latest?.appRootRect ?? "-"}</b>
        <span>sw</span>
        <b>{latest?.serviceWorkerController === null ? "-" : latest?.serviceWorkerController ? "controlled" : "none"}</b>
      </div>

      <details>
        <summary>최근 샘플</summary>
        <pre>{JSON.stringify(samples.slice(-8), null, 2)}</pre>
      </details>
    </section>
  );
}
