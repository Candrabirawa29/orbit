export type AmbientSoundKind =
  | "NONE"
  | "RAIN"
  | "STORM"
  | "DRONE"
  | "NATURE"
  | "WATERFALL"
  | "OCEAN";

export interface AmbientSoundPreset {
  key: AmbientSoundKind;
  label: string;
  shortLabel: string;
  description: string;
  zenGradientClass: string;
  zenAccentHex: string;
  zenSecondaryHex: string;
}

export const AMBIENT_SOUND_PRESETS: AmbientSoundPreset[] = [
  {
    key: "NONE",
    label: "Hening (Tanpa Suara Latar)",
    shortLabel: "Hening",
    description: "Fokus murni dalam keheningan tanpa suara latar.",
    zenGradientClass: "from-zinc-950 via-zinc-950 to-zinc-900",
    zenAccentHex: "#71717a",
    zenSecondaryHex: "#3f3f46",
  },
  {
    key: "RAIN",
    label: "Hujan",
    shortLabel: "Hujan",
    description: "Rintik hujan lembut dan hangat di balik jendela.",
    zenGradientClass: "from-slate-950 via-slate-900 to-sky-950",
    zenAccentHex: "#38bdf8",
    zenSecondaryHex: "#7dd3fc",
  },
  {
    key: "STORM",
    label: "Badai",
    shortLabel: "Badai",
    description: "Hujan lebat disertai gemuruh guntur halus di kejauhan.",
    zenGradientClass: "from-slate-950 via-indigo-950 to-zinc-950",
    zenAccentHex: "#818cf8",
    zenSecondaryHex: "#60a5fa",
  },
  {
    key: "DRONE",
    label: "Harmoni",
    shortLabel: "Harmoni",
    description: "Pad nada meditatif hangat untuk menstabilkan konsentrasi.",
    zenGradientClass: "from-indigo-950 via-violet-950 to-zinc-950",
    zenAccentHex: "#a78bfa",
    zenSecondaryHex: "#c084fc",
  },
  {
    key: "NATURE",
    label: "Suara Alam",
    shortLabel: "Alam",
    description: "Semilir angin hutan dan kicau burung lembut di kejauhan.",
    zenGradientClass: "from-emerald-950 via-teal-950 to-zinc-950",
    zenAccentHex: "#34d399",
    zenSecondaryHex: "#a3e635",
  },
  {
    key: "WATERFALL",
    label: "Air Terjun",
    shortLabel: "Air Terjun",
    description: "Aliran air terjun konstan yang menutup kebisingan luar.",
    zenGradientClass: "from-teal-950 via-cyan-950 to-slate-950",
    zenAccentHex: "#2dd4bf",
    zenSecondaryHex: "#67e8f9",
  },
  {
    key: "OCEAN",
    label: "Ombak Laut",
    shortLabel: "Ombak",
    description: "Alunan ombak pantai yang datang dan surut perlahan.",
    zenGradientClass: "from-sky-950 via-cyan-950 to-slate-950",
    zenAccentHex: "#0ea5e9",
    zenSecondaryHex: "#38bdf8",
  },
];

export const AMBIENT_SOUND_PRESET_MAP: Record<AmbientSoundKind, AmbientSoundPreset> = {
  NONE: AMBIENT_SOUND_PRESETS[0],
  RAIN: AMBIENT_SOUND_PRESETS[1],
  STORM: AMBIENT_SOUND_PRESETS[2],
  DRONE: AMBIENT_SOUND_PRESETS[3],
  NATURE: AMBIENT_SOUND_PRESETS[4],
  WATERFALL: AMBIENT_SOUND_PRESETS[5],
  OCEAN: AMBIENT_SOUND_PRESETS[6],
};

export function isValidAmbientSoundKind(raw: unknown): raw is AmbientSoundKind {
  return (
    raw === "NONE" ||
    raw === "RAIN" ||
    raw === "STORM" ||
    raw === "DRONE" ||
    raw === "NATURE" ||
    raw === "WATERFALL" ||
    raw === "OCEAN"
  );
}
