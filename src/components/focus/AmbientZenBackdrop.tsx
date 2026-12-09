"use client";

import * as React from "react";
import { AMBIENT_SOUND_PRESET_MAP, AmbientSoundKind } from "@/lib/focus/ambient-presets";

interface AmbientZenBackdropProps {
  ambientKind: AmbientSoundKind;
}

interface DropParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  alpha: number;
  size: number;
  phase: number;
}

export function AmbientZenBackdrop({ ambientKind }: AmbientZenBackdropProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const preset = AMBIENT_SOUND_PRESET_MAP[ambientKind] ?? AMBIENT_SOUND_PRESET_MAP.NONE;

  React.useEffect(() => {
    if (ambientKind === "NONE") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const count =
      ambientKind === "STORM"
        ? 150
        : ambientKind === "RAIN"
        ? 110
        : ambientKind === "WATERFALL"
        ? 135
        : ambientKind === "NATURE"
        ? 45
        : ambientKind === "DRONE"
        ? 36
        : 28;

    const particles: DropParticle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx:
        ambientKind === "STORM"
          ? -2.2 - Math.random() * 1.4
          : ambientKind === "RAIN"
          ? -0.9 - Math.random() * 0.6
          : (Math.random() - 0.5) * 0.45,
      vy:
        ambientKind === "STORM"
          ? 12 + Math.random() * 6
          : ambientKind === "RAIN"
          ? 8 + Math.random() * 4.5
          : ambientKind === "WATERFALL"
          ? 4.2 + Math.random() * 4.2
          : (Math.random() - 0.5) * 0.35,
      len:
        ambientKind === "WATERFALL"
          ? 24 + Math.random() * 34
          : 12 + Math.random() * 18,
      alpha: 0.2 + Math.random() * 0.55,
      size: 1.5 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
    }));

    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      ctx.clearRect(0, 0, width, height);

      if (ambientKind === "RAIN" || ambientKind === "STORM") {
        // Kilatan cahaya guntur lembut di balik awan atas saat mode Badai
        if (ambientKind === "STORM") {
          const cycle = t % 9.5;
          if (cycle > 7.6 && cycle < 8.4) {
            const flashStrength = Math.sin(((cycle - 7.6) / 0.8) * Math.PI) * 0.18;
            const flashGrad = ctx.createRadialGradient(
              width * 0.65,
              height * 0.14,
              10,
              width * 0.65,
              height * 0.14,
              width * 0.7
            );
            flashGrad.addColorStop(0, `rgba(191, 219, 254, ${flashStrength})`);
            flashGrad.addColorStop(1, "rgba(191, 219, 254, 0)");
            ctx.fillStyle = flashGrad;
            ctx.fillRect(0, 0, width, height);
          }
        }

        ctx.lineCap = "round";
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 30) {
            p.y = -25;
            p.x = Math.random() * (width + 160);
          }
          if (p.x < -80) {
            p.x = width + 40;
          }

          ctx.strokeStyle =
            ambientKind === "STORM"
              ? `rgba(165, 180, 252, ${p.alpha * 0.65})`
              : `rgba(125, 211, 252, ${p.alpha * 0.6})`;
          ctx.lineWidth = ambientKind === "STORM" ? 1.4 : 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.4, p.y + p.len);
          ctx.stroke();
        }
      } else if (ambientKind === "OCEAN") {
        // 4 lapisan ombak laut berirama tenang memenuhi layar bawah hingga tengah
        const waveConfigs = [
          { baseY: 0.56, amp: 18, freq: 0.0055, speed: 0.45, color: "rgba(56, 189, 248, 0.24)" },
          { baseY: 0.65, amp: 24, freq: 0.0042, speed: 0.62, color: "rgba(14, 165, 233, 0.30)" },
          { baseY: 0.75, amp: 28, freq: 0.0035, speed: 0.85, color: "rgba(45, 212, 191, 0.26)" },
          { baseY: 0.86, amp: 20, freq: 0.0048, speed: 1.05, color: "rgba(125, 211, 252, 0.32)" },
        ];

        // Kilau bulan lembut di horizon
        const moonGlow = ctx.createRadialGradient(
          width * 0.5,
          height * 0.28,
          8,
          width * 0.5,
          height * 0.28,
          Math.max(width, height) * 0.42
        );
        moonGlow.addColorStop(0, "rgba(186, 230, 253, 0.22)");
        moonGlow.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = moonGlow;
        ctx.fillRect(0, 0, width, height);

        for (const w of waveConfigs) {
          ctx.beginPath();
          const base = height * w.baseY;
          ctx.moveTo(0, height);
          for (let x = 0; x <= width; x += 18) {
            const y =
              base +
              Math.sin(x * w.freq + t * w.speed) * w.amp +
              Math.cos(x * w.freq * 0.5 - t * w.speed * 0.7) * (w.amp * 0.45);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fillStyle = w.color;
          ctx.fill();
        }
      } else if (ambientKind === "WATERFALL") {
        // Tirai air terjun vertikal + partikel kabut di bagian bawah
        for (const p of particles) {
          p.y += p.vy;
          if (p.y > height + 40) {
            p.y = -40;
            p.x = Math.random() * width;
          }
          const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.len * 2.2);
          grad.addColorStop(0, "rgba(153, 246, 228, 0)");
          grad.addColorStop(0.5, `rgba(153, 246, 228, ${p.alpha * 0.35})`);
          grad.addColorStop(1, "rgba(153, 246, 228, 0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = p.size * 1.4;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x, p.y + p.len * 2.2);
          ctx.stroke();
        }

        const mistGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
        mistGrad.addColorStop(0, "rgba(94, 234, 212, 0)");
        mistGrad.addColorStop(1, "rgba(204, 251, 241, 0.25)");
        ctx.fillStyle = mistGrad;
        ctx.fillRect(0, height * 0.68, width, height * 0.32);
      } else if (ambientKind === "NATURE") {
        // Siluet dedaunan/perbukitan hutan bawah + kunang-kunang hangat mengambang
        ctx.fillStyle = "rgba(6, 78, 59, 0.48)";
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 28) {
          const sway = Math.sin(x * 0.008 + t * 0.35) * 14;
          ctx.lineTo(x, height * 0.8 + sway);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();

        for (const p of particles) {
          p.x += Math.sin(t * 0.5 + p.phase) * 0.4;
          p.y += Math.cos(t * 0.45 + p.phase) * 0.35;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;

          const glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + p.phase));
          ctx.fillStyle = `rgba(190, 242, 100, ${p.alpha * glow * 0.85})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.15, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ambientKind === "DRONE") {
        // Lingkaran aura harmonis yang mengembang-mengempis pelan + debu bintang
        const cx = width * 0.5;
        const cy = height * 0.5;
        const maxR = Math.min(width, height) * 0.55;
        [0, 1.8, 3.6].forEach((offset, idx) => {
          const pulse = 0.68 + 0.32 * Math.sin(t * 0.45 + offset);
          const r = maxR * (0.48 + idx * 0.22) * pulse;
          ctx.strokeStyle = `rgba(167, 139, 250, ${0.18 - idx * 0.04})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        });

        for (const p of particles) {
          p.y -= 0.18;
          if (p.y < -10) p.y = height + 10;
          ctx.fillStyle = `rgba(216, 180, 254, ${p.alpha * 0.55})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [ambientKind]);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none overflow-hidden bg-gradient-to-b transition-colors duration-700 ${preset.zenGradientClass}`}
    >
      {ambientKind !== "NONE" && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full opacity-50 transition-opacity duration-700"
        />
      )}

      {/* Radial scrim menjaga kotak napas di tengah tetap kontras dan nyaman di mata */}
      <div
        className="absolute inset-0"
        style={{
          background:
            ambientKind === "NONE"
              ? "rgba(9, 9, 11, 0.94)"
              : "radial-gradient(circle at center, rgba(9, 9, 11, 0.70) 0%, rgba(9, 9, 11, 0.46) 58%, rgba(9, 9, 11, 0.34) 100%)",
        }}
      />
    </div>
  );
}
