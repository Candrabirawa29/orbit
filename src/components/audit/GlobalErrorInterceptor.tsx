"use client";

import * as React from "react";

const REPORTED_KEYS = new Set<string>();
const MAX_REPORTED_PER_LOAD = 5;

function reportClientError(payload: {
  source: string;
  message: string;
  stack?: string;
}) {
  if (typeof window === "undefined") return;
  if (REPORTED_KEYS.size >= MAX_REPORTED_PER_LOAD) return;

  const key = `${payload.source}:${payload.message.slice(0, 120)}`;
  if (REPORTED_KEYS.has(key)) return;
  REPORTED_KEYS.add(key);

  void fetch("/api/audit/client-error", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: payload.source.slice(0, 80),
      message: payload.message.slice(0, 500),
      stack: payload.stack?.slice(0, 1000),
      url: window.location.pathname.slice(0, 240),
    }),
  }).catch(() => {});
}

export function GlobalErrorInterceptor() {
  React.useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (!event.message) return;
      reportClientError({
        source: "Client:window.error",
        message: event.message,
        stack: event.error instanceof Error ? event.error.stack : undefined,
      });
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === "string"
          ? reason
          : "Unhandled promise rejection";
      reportClientError({
        source: "Client:unhandledrejection",
        message,
        stack: reason instanceof Error ? reason.stack : undefined,
      });
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
