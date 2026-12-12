"use client";
import { useEffect, useRef, useState } from "react";

/** Ask the page to play fireworks (the New Year phase calls this when the platform opens). */
export const FIREWORKS_EVENT = "px-fireworks";
export function playFireworks(colors: string[]) {
  window.dispatchEvent(new CustomEvent(FIREWORKS_EVENT, { detail: { colors } }));
}

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Rocket = { x: number; y: number; vy: number; targetY: number; color: string };

/**
 * Full-screen canvas that plays a short (≈5 s) fireworks show, then removes itself.
 * It never takes clicks (pointer-events: none) and is skipped for reduced motion.
 */
export function FireworksLayer() {
  const [show, setShow] = useState<{ id: number; colors: string[] } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onPlay = (e: Event) => {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      const colors = (e as CustomEvent<{ colors: string[] }>).detail?.colors ?? ["#ffffff"];
      setShow({ id: Date.now(), colors });
    };
    window.addEventListener(FIREWORKS_EVENT, onPlay);
    return () => window.removeEventListener(FIREWORKS_EVENT, onPlay);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!show || !el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      el.width = window.innerWidth * dpr;
      el.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    const W = () => window.innerWidth;
    const H = () => window.innerHeight;
    const rockets: Rocket[] = [];
    const parts: Particle[] = [];
    const pick = () => show.colors[Math.floor(Math.random() * show.colors.length)]!;
    const start = performance.now();
    const DURATION = 5200;
    const LAUNCH_UNTIL = 3600;
    let nextLaunch = 0;
    let raf = 0;
    const burst = (x: number, y: number, color: string) => {
      const n = 46 + Math.floor(Math.random() * 24);
      const ring = Math.random() < 0.35;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
        const speed = ring ? 3.4 : 1 + Math.random() * 3.2;
        parts.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: 60 + Math.random() * 35, color: Math.random() < 0.18 ? "#ffffff" : color, size: 1.4 + Math.random() * 1.4 });
      }
    };
    const frame = (t: number) => {
      const elapsed = t - start;
      if (elapsed < LAUNCH_UNTIL && elapsed >= nextLaunch) {
        const x = W() * (0.15 + Math.random() * 0.7);
        rockets.push({ x, y: H(), vy: -(H() / 70) - Math.random() * 3, targetY: H() * (0.12 + Math.random() * 0.33), color: pick() });
        nextLaunch = elapsed + 260 + Math.random() * 380;
      }
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, W(), H());
      ctx.globalCompositeOperation = "source-over";
      ctx.shadowBlur = 8;
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]!;
        r.y += r.vy;
        r.vy *= 0.985;
        ctx.fillStyle = r.color;
        ctx.shadowColor = r.color;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2, 0, Math.PI * 2);
        ctx.fill();
        if (r.y <= r.targetY || r.vy > -1.5) {
          burst(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]!;
        p.life++;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.045;
        p.x += p.vx;
        p.y += p.vy;
        const alpha = Math.max(0, 1 - p.life / p.max);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (p.life >= p.max) parts.splice(i, 1);
      }
      if (elapsed < DURATION || parts.length || rockets.length) raf = requestAnimationFrame(frame);
      else setShow(null);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [show]);

  if (!show) return null;
  return (
    <>
      {/* A soft, short dim so the bursts read on light pages; never blocks clicks. */}
      <div aria-hidden className="fx-scrim pointer-events-none fixed inset-0 z-[59]" />
      <canvas key={show.id} ref={canvas} data-fireworks aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />
    </>
  );
}
