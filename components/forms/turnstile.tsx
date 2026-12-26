"use client";

import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Record<string, unknown>) => string;
      remove: (widgetId: string) => void;
    };
  }
}

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript() {
  if (window.turnstile) return Promise.resolve();
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error("Turnstile script could not be loaded"));
    };
    document.head.appendChild(script);
  });
  return turnstileScriptPromise;
}

export function TurnstileWidget({ onToken }: { onToken: (token: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const tokenCallback = useRef(onToken);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    tokenCallback.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let active = true;
    let widgetId: string | undefined;
    void loadTurnstileScript().then(() => {
      if (!active || !container.current) return;
      if (!window.turnstile) throw new Error("Turnstile API did not initialise");
      widgetId = window.turnstile.render(container.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        callback: (token: string) => tokenCallback.current(token),
        "expired-callback": () => tokenCallback.current(""),
        "error-callback": () => {
          if (active) setLoadError(true);
          return false;
        },
      });
    }).catch(() => {
      if (active) setLoadError(true);
    });

    return () => {
      active = false;
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, []);

  return (
    <div>
      <div ref={container} role="group" aria-label="Submission verification" />
      {loadError ? <p className="mt-2 text-sm font-bold text-danger" role="alert">Verification could not load. Refresh the page and try again.</p> : null}
    </div>
  );
}