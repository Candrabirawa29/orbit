/**
 * Web Audio API synthesizer for focus & break chime notifications.
 * Works natively in all modern browsers without external asset files.
 */

import type { AmbientSoundKind } from "@/lib/focus/ambient-presets";

export type AlertIntensityLevel = "SOFT" | "NORMAL" | "STRONG";
export type BreathSoundPhase = "INHALE" | "HOLD_IN" | "EXHALE" | "HOLD_OUT";
export type { AmbientSoundKind };
export type BreathingAmbientKind = AmbientSoundKind;

const AMBIENT_GAIN_MAP: Record<Exclude<AmbientSoundKind, "NONE">, number> = {
  RAIN: 0.16,
  STORM: 0.18,
  DRONE: 0.075,
  NATURE: 0.14,
  WATERFALL: 0.17,
  OCEAN: 0.18,
};

class SoundEffects {
  private ctx: AudioContext | null = null;
  private alarmInterval: ReturnType<typeof setInterval> | null = null;
  private alarmTimeout: ReturnType<typeof setTimeout> | null = null;
  private isAlarmPlaying = false;
  private ambientGain: GainNode | null = null;
  private ambientStopCleanup: (() => void) | null = null;
  private activeAmbientKind: AmbientSoundKind = "NONE";

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Helper: Pola tiga bunyi (three-tone chime).
   */
  private playThreeTonePattern(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;

    // Normalisasi volume 0..1
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    if (vol <= 0) return;

    // Karakter nada berdasarkan intensitas:
    // SOFT: A4, C#5, E5 (harmoni lembut, nada hangat)
    // NORMAL: C5, E5, G5 (nada do-mi-sol jernih, seimbang)
    // STRONG: E5, G#5, B5 (nada tinggi tegas, lebih menonjol)
    let notes: number[];
    let baseGain: number;
    let oscType: OscillatorType;

    switch (intensity) {
      case "SOFT":
        notes = [440.0, 554.37, 659.25];
        baseGain = 0.15;
        oscType = "sine";
        break;
      case "STRONG":
        notes = [659.25, 830.61, 987.77];
        baseGain = 0.35;
        oscType = "triangle";
        break;
      case "NORMAL":
      default:
        notes = [523.25, 659.25, 783.99];
        baseGain = 0.25;
        oscType = "sine";
        break;
    }

    const effectiveGain = baseGain * vol;
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      // Attack & decay envelope
      gain.gain.setValueAtTime(0, now + idx * 0.16);
      gain.gain.linearRampToValueAtTime(effectiveGain, now + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.45);
    });
  }

  /**
   * Bunyi berulang sampai ditutup (maks 60 detik) dengan pola tiga bunyi.
   */
  startRepeatingAlarm(
    intensity: AlertIntensityLevel = "NORMAL",
    volumePercent: number = 80,
    onAutoStop?: () => void
  ) {
    if (this.isAlarmPlaying) return;
    this.isAlarmPlaying = true;

    // Bunyi pertama langsung diputar
    this.playThreeTonePattern(intensity, volumePercent);

    // Ulangi pola tiga bunyi setiap 2.4 detik
    this.alarmInterval = setInterval(() => {
      if (!this.isAlarmPlaying) return;
      this.playThreeTonePattern(intensity, volumePercent);
    }, 2400);

    // Batas waktu maksimal 60 detik untuk auto-stop
    this.alarmTimeout = setTimeout(() => {
      this.stopRepeatingAlarm();
      onAutoStop?.();
    }, 60000);
  }

  /**
   * Menghentikan bunyi alarm seketika saat ditutup.
   */
  stopRepeatingAlarm() {
    this.isAlarmPlaying = false;
    if (this.alarmInterval) {
      clearInterval(this.alarmInterval);
      this.alarmInterval = null;
    }
    if (this.alarmTimeout) {
      clearTimeout(this.alarmTimeout);
      this.alarmTimeout = null;
    }
  }

  /**
   * Memutar 1 sampel pola tiga bunyi untuk tombol "Tes bunyi".
   */
  playAlarmSample(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
    this.playThreeTonePattern(intensity, volumePercent);
  }

  get isAlarmActive(): boolean {
    return this.isAlarmPlaying;
  }

  /**
   * Chime lembut saat sesi fokus selesai (1x play)
   */
  playSessionComplete(volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;

    const notes = [392.0, 523.25, 659.25, 783.99]; // G4, C5, E5, G5
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.15);

      gain.gain.setValueAtTime(0, now + idx * 0.15);
      gain.gain.linearRampToValueAtTime(0.2 * vol, now + idx * 0.15 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.6);
    });
  }

  /**
   * Chime rileks saat waktu istirahat selesai (C5 -> E5 -> G4)
   */
  playBreakComplete(volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;

    const notes = [523.25, 659.25, 392.0];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.2);

      gain.gain.setValueAtTime(0, now + idx * 0.2);
      gain.gain.linearRampToValueAtTime(0.2 * vol, now + idx * 0.2 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.2 + 0.8);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.2);
      osc.stop(now + idx * 0.2 + 0.8);
    });
  }

  /**
   * Klik halus saat tombol timer ditekan
   */
  playClick() {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(800, now);
    osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  /**
   * Nada panduan transisi fase Box Breathing (lembut & tanpa klik keras di speaker)
   */
  playBreathPhaseCue(phase: BreathSoundPhase, volumePercent: number = 80) {
    const ctx = this.getContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    if (vol <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";

    if (phase === "INHALE") {
      // Nada naik hangat C4 -> E4
      osc.frequency.setValueAtTime(261.63, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.55);
      return;
    }

    if (phase === "EXHALE") {
      // Nada turun menenangkan E4 -> A3
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(220.0, now + 0.42);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.65);
      return;
    }

    // HOLD_IN / HOLD_OUT: sentuhan chime lembut
    const holdFreq = phase === "HOLD_IN" ? 392.0 : 293.66;
    osc.frequency.setValueAtTime(holdFreq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08 * vol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  private createFilteredNoiseSource(
    ctx: AudioContext,
    durationSec: number,
    damping: number,
    gainMultiplier: number
  ): AudioBufferSourceNode {
    const bufferSize = ctx.sampleRate * durationSec;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + damping * white) / (1 + damping);
      lastOut = output[i];
      output[i] *= gainMultiplier;
    }

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    return source;
  }

  private safeDisconnect(nodes: AudioNode[], sources: Array<{ stop: () => void }>) {
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        // Ignore already-stopped audio source
      }
    }
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // Ignore already-disconnected node
      }
    }
  }

  /**
   * Generator suara latar sintetis untuk fokus Pomodoro & meditasi Box Breathing tanpa file MP3 eksternal.
   */
  startAmbientSound(kind: AmbientSoundKind, volumePercent: number = 60) {
    if (kind === "NONE") {
      this.stopAmbientSound();
      return;
    }

    if (this.activeAmbientKind === kind && this.ambientGain) {
      this.setAmbientSoundVolume(volumePercent);
      return;
    }

    this.stopAmbientSound();
    const ctx = this.getContext();
    if (!ctx) return;

    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    const baseTarget = AMBIENT_GAIN_MAP[kind];

    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, baseTarget * vol), now + 0.6);
    masterGain.connect(ctx.destination);

    const activeNodes: AudioNode[] = [];
    const activeSources: Array<{ stop: () => void }> = [];
    const activeIntervals: Array<ReturnType<typeof setInterval>> = [];

    if (kind === "RAIN") {
      const src = this.createFilteredNoiseSource(ctx, 3, 0.035, 2.8);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(720, now);

      const shimmerFilter = ctx.createBiquadFilter();
      shimmerFilter.type = "bandpass";
      shimmerFilter.frequency.setValueAtTime(2300, now);
      shimmerFilter.Q.setValueAtTime(1.1, now);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.14, now);

      src.connect(lowpass);
      lowpass.connect(masterGain);
      src.connect(shimmerFilter);
      shimmerFilter.connect(shimmerGain);
      shimmerGain.connect(masterGain);

      src.start(now);
      activeSources.push(src);
      activeNodes.push(src, lowpass, shimmerFilter, shimmerGain);
    } else if (kind === "STORM") {
      const rainSrc = this.createFilteredNoiseSource(ctx, 4, 0.025, 3.2);
      const heavyRainFilter = ctx.createBiquadFilter();
      heavyRainFilter.type = "lowpass";
      heavyRainFilter.frequency.setValueAtTime(520, now);

      const subFilter = ctx.createBiquadFilter();
      subFilter.type = "lowpass";
      subFilter.frequency.setValueAtTime(115, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.45, now);

      rainSrc.connect(heavyRainFilter);
      heavyRainFilter.connect(masterGain);
      rainSrc.connect(subFilter);
      subFilter.connect(subGain);
      subGain.connect(masterGain);
      rainSrc.start(now);

      activeSources.push(rainSrc);
      activeNodes.push(rainSrc, heavyRainFilter, subFilter, subGain);

      // Gemuruh guntur halus berjeda acak di kejauhan
      const thunderInterval = setInterval(() => {
        if (!this.ambientGain || this.activeAmbientKind !== "STORM") return;
        const t = ctx.currentTime;
        const thunderSrc = this.createFilteredNoiseSource(ctx, 2, 0.015, 3.6);
        const thunderFilter = ctx.createBiquadFilter();
        thunderFilter.type = "lowpass";
        thunderFilter.frequency.setValueAtTime(88, t);
        thunderFilter.frequency.exponentialRampToValueAtTime(42, t + 3.2);

        const thunderGain = ctx.createGain();
        thunderGain.gain.setValueAtTime(0.0001, t);
        thunderGain.gain.linearRampToValueAtTime(0.65, t + 0.9);
        thunderGain.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);

        thunderSrc.connect(thunderFilter);
        thunderFilter.connect(thunderGain);
        thunderGain.connect(masterGain);
        thunderSrc.start(t);
        thunderSrc.stop(t + 3.8);
      }, 9500);

      activeIntervals.push(thunderInterval);
    } else if (kind === "DRONE") {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const thirdGain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const padGain = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(174.0, now);
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(261.63, now);
      osc3.type = "sine";
      osc3.frequency.setValueAtTime(329.63, now);
      thirdGain.gain.setValueAtTime(0.4, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(410, now);

      padGain.gain.setValueAtTime(0.88, now);
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.12, now);
      lfoGain.gain.setValueAtTime(0.12, now);

      osc1.connect(filter);
      osc2.connect(filter);
      osc3.connect(thirdGain);
      thirdGain.connect(filter);
      filter.connect(padGain);
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);
      padGain.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      lfo.start(now);

      activeSources.push(osc1, osc2, osc3, lfo);
      activeNodes.push(osc1, osc2, osc3, thirdGain, filter, lfo, lfoGain, padGain);
    } else if (kind === "NATURE") {
      const windSrc = this.createFilteredNoiseSource(ctx, 4, 0.04, 2.6);
      const canopyFilter = ctx.createBiquadFilter();
      canopyFilter.type = "bandpass";
      canopyFilter.frequency.setValueAtTime(460, now);
      canopyFilter.Q.setValueAtTime(1.3, now);

      const breezeLfo = ctx.createOscillator();
      const breezeLfoGain = ctx.createGain();
      breezeLfo.type = "sine";
      breezeLfo.frequency.setValueAtTime(0.09, now);
      breezeLfoGain.gain.setValueAtTime(140, now);

      breezeLfo.connect(breezeLfoGain);
      breezeLfoGain.connect(canopyFilter.frequency);
      windSrc.connect(canopyFilter);
      canopyFilter.connect(masterGain);

      windSrc.start(now);
      breezeLfo.start(now);
      activeSources.push(windSrc, breezeLfo);
      activeNodes.push(windSrc, canopyFilter, breezeLfo, breezeLfoGain);

      // Kicau burung hutan jauh yang lembut
      const birdInterval = setInterval(() => {
        if (!this.ambientGain || this.activeAmbientKind !== "NATURE") return;
        const t = ctx.currentTime;
        const chirpFreq = 1850 + Math.random() * 650;
        [0, 0.16].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(chirpFreq + idx * 180, t + offset);
          osc.frequency.exponentialRampToValueAtTime(chirpFreq * 1.18, t + offset + 0.09);

          gain.gain.setValueAtTime(0.0001, t + offset);
          gain.gain.linearRampToValueAtTime(0.055, t + offset + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.13);

          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(t + offset);
          osc.stop(t + offset + 0.14);
        });
      }, 6200);

      activeIntervals.push(birdInterval);
    } else if (kind === "WATERFALL") {
      const src = this.createFilteredNoiseSource(ctx, 3, 0.055, 2.4);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(1350, now);

      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowshelf";
      warmth.frequency.setValueAtTime(220, now);
      warmth.gain.setValueAtTime(4, now);

      src.connect(warmth);
      warmth.connect(lowpass);
      lowpass.connect(masterGain);
      src.start(now);

      activeSources.push(src);
      activeNodes.push(src, warmth, lowpass);
    } else if (kind === "OCEAN") {
      const oceanSrc = this.createFilteredNoiseSource(ctx, 5, 0.022, 3.4);

      const floorFilter = ctx.createBiquadFilter();
      floorFilter.type = "lowpass";
      floorFilter.frequency.setValueAtTime(340, now);
      const floorGain = ctx.createGain();
      floorGain.gain.setValueAtTime(0.24, now);

      const waveFilter = ctx.createBiquadFilter();
      waveFilter.type = "lowpass";
      waveFilter.frequency.setValueAtTime(560, now);

      const waveGain = ctx.createGain();
      waveGain.gain.setValueAtTime(0.5, now);

      const waveLfo = ctx.createOscillator();
      waveLfo.type = "sine";
      waveLfo.frequency.setValueAtTime(0.11, now); // ~9 detik per alunan ombak

      const ampLfoGain = ctx.createGain();
      ampLfoGain.gain.setValueAtTime(0.36, now);

      const freqLfoGain = ctx.createGain();
      freqLfoGain.gain.setValueAtTime(300, now);

      oceanSrc.connect(floorFilter);
      floorFilter.connect(floorGain);
      floorGain.connect(masterGain);

      oceanSrc.connect(waveFilter);
      waveFilter.connect(waveGain);
      waveGain.connect(masterGain);

      waveLfo.connect(ampLfoGain);
      ampLfoGain.connect(waveGain.gain);
      waveLfo.connect(freqLfoGain);
      freqLfoGain.connect(waveFilter.frequency);

      oceanSrc.start(now);
      waveLfo.start(now);

      activeSources.push(oceanSrc, waveLfo);
      activeNodes.push(
        oceanSrc,
        floorFilter,
        floorGain,
        waveFilter,
        waveGain,
        waveLfo,
        ampLfoGain,
        freqLfoGain
      );
    }

    this.ambientGain = masterGain;
    this.activeAmbientKind = kind;
    this.ambientStopCleanup = () => {
      for (const timer of activeIntervals) {
        clearInterval(timer);
      }
      this.safeDisconnect(activeNodes, activeSources);
    };
  }

  startBreathingAmbient(kind: AmbientSoundKind, volumePercent: number = 60) {
    this.startAmbientSound(kind, volumePercent);
  }

  setAmbientSoundVolume(volumePercent: number) {
    if (!this.ctx || !this.ambientGain || this.activeAmbientKind === "NONE") return;
    const vol = Math.max(0, Math.min(100, volumePercent)) / 100;
    const targetGain = AMBIENT_GAIN_MAP[this.activeAmbientKind] * vol;
    this.ambientGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), this.ctx.currentTime, 0.1);
  }

  setBreathingAmbientVolume(volumePercent: number) {
    this.setAmbientSoundVolume(volumePercent);
  }

  stopAmbientSound() {
    const cleanup = this.ambientStopCleanup;
    const gain = this.ambientGain;
    this.ambientStopCleanup = null;
    this.ambientGain = null;
    this.activeAmbientKind = "NONE";

    if (this.ctx && gain) {
      const now = this.ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      } catch {
        // Abaikan
      }
      setTimeout(() => {
        cleanup?.();
        try {
          gain.disconnect();
        } catch {
          // Abaikan
        }
      }, 170);
    } else {
      cleanup?.();
    }
  }

  stopBreathingAmbient() {
    this.stopAmbientSound();
  }
}

export const soundEffects = new SoundEffects();

export function startRepeatingAlarm(
  intensity: AlertIntensityLevel = "NORMAL",
  volumePercent: number = 80,
  onAutoStop?: () => void
) {
  soundEffects.startRepeatingAlarm(intensity, volumePercent, onAutoStop);
}

export function stopRepeatingAlarm() {
  soundEffects.stopRepeatingAlarm();
}

export function playAlarmSample(intensity: AlertIntensityLevel = "NORMAL", volumePercent: number = 80) {
  soundEffects.playAlarmSample(intensity, volumePercent);
}

export function playBreathPhaseCue(phase: BreathSoundPhase, volumePercent: number = 80) {
  soundEffects.playBreathPhaseCue(phase, volumePercent);
}

export function startAmbientSound(kind: AmbientSoundKind, volumePercent: number = 60) {
  soundEffects.startAmbientSound(kind, volumePercent);
}

export function stopAmbientSound() {
  soundEffects.stopAmbientSound();
}

export function setAmbientSoundVolume(volumePercent: number) {
  soundEffects.setAmbientSoundVolume(volumePercent);
}

export function startBreathingAmbient(kind: BreathingAmbientKind, volumePercent: number = 60) {
  soundEffects.startAmbientSound(kind, volumePercent);
}

export function stopBreathingAmbient() {
  soundEffects.stopAmbientSound();
}

export function setBreathingAmbientVolume(volumePercent: number) {
  soundEffects.setAmbientSoundVolume(volumePercent);
}
