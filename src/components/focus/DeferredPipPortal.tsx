"use client";

import dynamic from "next/dynamic";
import { useFocusTimer } from "./FocusTimerContext";

const PictureInPicturePortal = dynamic(
  () => import("./PictureInPicturePortal").then((m) => m.PictureInPicturePortal),
  { ssr: false }
);

/**
 * Hanya memuat bundle Document Picture-in-Picture (desktop) saat browser mendukung PiP
 * dan ada sesi fokus/istirahat aktif atau jendela PiP sedang terbuka.
 */
export function DeferredPipPortal() {
  const { isPipSupported, isPipActive, activeSession, isBreakActive } = useFocusTimer();

  if (!isPipSupported) {
    return null;
  }

  if (!isPipActive && !activeSession && !isBreakActive) {
    return null;
  }

  return <PictureInPicturePortal />;
}
