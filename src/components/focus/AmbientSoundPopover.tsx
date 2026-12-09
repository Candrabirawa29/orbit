"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  AMBIENT_SOUND_PRESETS,
  AMBIENT_SOUND_PRESET_MAP,
  AmbientSoundKind,
} from "@/lib/focus/ambient-presets";
import {
  AudioLines,
  Check,
  CloudLightning,
  CloudRain,
  Droplets,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";

interface AmbientSoundPopoverProps {
  ambientKind: AmbientSoundKind;
  onSelectAmbient: (kind: AmbientSoundKind) => void;
  ambientVolume: number;
  onVolumeChange?: (volume: number) => void;
  showGuidanceToggle?: boolean;
  soundCuesEnabled?: boolean;
  onToggleSoundCues?: () => void;
  showHapticToggle?: boolean;
  hapticEnabled?: boolean;
  onToggleHaptic?: () => void;
  darkSurface?: boolean;
  buttonLabel?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  triggerClassName?: string;
}

function renderAmbientIcon(kind: AmbientSoundKind, className = "h-3.5 w-3.5 shrink-0") {
  switch (kind) {
    case "RAIN":
      return <CloudRain className={className} />;
    case "STORM":
      return <CloudLightning className={className} />;
    case "DRONE":
      return <Sparkles className={className} />;
    case "NATURE":
      return <Trees className={className} />;
    case "WATERFALL":
      return <Droplets className={className} />;
    case "OCEAN":
      return <Waves className={className} />;
    case "NONE":
    default:
      return <VolumeX className={className} />;
  }
}

export function AmbientSoundPopover({
  ambientKind,
  onSelectAmbient,
  ambientVolume,
  onVolumeChange,
  showGuidanceToggle = false,
  soundCuesEnabled = true,
  onToggleSoundCues,
  showHapticToggle = false,
  hapticEnabled = false,
  onToggleHaptic,
  darkSurface = false,
  buttonLabel,
  align = "center",
  side = "bottom",
  triggerClassName = "",
}: AmbientSoundPopoverProps) {
  const activePreset = AMBIENT_SOUND_PRESET_MAP[ambientKind] ?? AMBIENT_SOUND_PRESETS[0];
  const isAmbientActive = ambientKind !== "NONE";

  const triggerText =
    buttonLabel ??
    (isAmbientActive
      ? activePreset.shortLabel
      : showGuidanceToggle
      ? "Pengaturan Suara"
      : "Suara Latar");

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-8 text-xs gap-1.5 cursor-pointer transition-colors ${
              darkSurface
                ? "bg-zinc-900/85 border-zinc-700/80 text-zinc-100 hover:bg-zinc-800 hover:text-white"
                : isAmbientActive
                ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                : ""
            } ${triggerClassName}`}
            title="Atur suara latar menenangkan dan panduan suara"
          >
            {isAmbientActive ? (
              renderAmbientIcon(ambientKind, "h-3.5 w-3.5 shrink-0")
            ) : (
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            )}
            {triggerText ? <span>{triggerText}</span> : null}
            {isAmbientActive && (
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </Button>
        }
      />

      <PopoverContent
        align={align}
        side={side}
        positionerClassName="z-[70]"
        className="w-80 p-3 space-y-3"
      >
        <PopoverHeader className="pb-1 border-b">
          <PopoverTitle className="text-xs font-semibold flex items-center gap-1.5">
            <AudioLines className="h-3.5 w-3.5 text-primary" />
            <span>Pengaturan Suara &amp; Suasana</span>
          </PopoverTitle>
        </PopoverHeader>

        {/* Toggle khusus BreathBox: Nada Panduan + Getar */}
        {(showGuidanceToggle || showHapticToggle) && (
          <div className="space-y-1.5">
            {showGuidanceToggle && (
              <button
                type="button"
                onClick={onToggleSoundCues}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  soundCuesEnabled
                    ? "bg-primary/10 border-primary/35 text-foreground"
                    : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {soundCuesEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  Nada Panduan Transisi Napas
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    soundCuesEnabled
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {soundCuesEnabled ? "Aktif" : "Mati"}
                </span>
              </button>
            )}

            {showHapticToggle && (
              <button
                type="button"
                onClick={onToggleHaptic}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  hapticEnabled
                    ? "bg-primary/10 border-primary/35 text-foreground"
                    : "bg-muted/30 border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Smartphone className="h-3.5 w-3.5" />
                  Getar Halus Saat Ganti Fase
                </span>
                <span className="text-[10px] font-semibold">
                  {hapticEnabled ? "Aktif" : "Mati"}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Pilihan 7 Suara Latar */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-muted-foreground">
            Suara Latar Menenangkan
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {AMBIENT_SOUND_PRESETS.map((preset) => {
              const selected = ambientKind === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onSelectAmbient(preset.key)}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border text-xs text-left transition-colors cursor-pointer ${
                    preset.key === "NONE" ? "col-span-2" : ""
                  } ${
                    selected
                      ? "bg-primary/12 border-primary/50 text-foreground font-medium shadow-2xs"
                      : "bg-muted/20 border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  }`}
                  title={preset.description}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {renderAmbientIcon(preset.key)}
                    <span className="truncate">{preset.shortLabel}</span>
                  </span>
                  {selected && <Check className="h-3 w-3 text-primary shrink-0" />}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {activePreset.description}
          </p>
        </div>

        {/* Pengatur Volume Suara Latar */}
        {onVolumeChange && (
          <div className="space-y-1 pt-2 border-t">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-muted-foreground">Volume Suara Latar</span>
              <span className="font-mono font-semibold text-foreground">{ambientVolume}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={ambientVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer h-1.5"
              aria-label="Volume suara latar"
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
