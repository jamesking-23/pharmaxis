"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Gift, PartyPopper, Snowflake, Sparkles, X, Eye, RotateCcw, ChevronDown } from "lucide-react";
import { FESTIVE_SET, HOLIDAY_PHASES, HOLIDAY_PREF_KEY, holidayGreeting, holidayPhaseLabel, holidaySeason, holidayThemeEnabled, type HolidaySeason } from "@pharmaxis/core";
import { cn } from "@/components/ui/cn";
import { FESTIVE_CHOICE, FESTIVE_SAMPLES, sampleById, type FestiveSample } from "./festive/samples";
import { FestiveEffects } from "./festive/effects";
import { ArtSvg } from "./festive/art";
import { FireworksLayer, playFireworks } from "./festive/fireworks";

/*
 * Festive theme (Christmas → pre-New Year → New Year, schedule in packages/core/src/holiday.ts).
 * - The user's on/off choice is kept per browser in localStorage ("on"/"off"; nothing saved = on).
 * - Preview mode (?festive-preview=1, kept for the browser tab) shows any of the 10 sample
 *   designs in any phase, on the real pages, without changing anyone's setting.
 * - While on, <html data-holiday="phase" data-festive-sample="n"> drives the CSS-only touches
 *   (card accents, empty-state notes). Off, or outside the festive window, nothing festive renders.
 */
const CHANGE = "px-holiday-change";
const SERVER = "\u0000server";
const PREVIEW_KEY = "px.festivePreview";
let memory: string | null = null;

function safeGet(store: "local" | "session", key: string): string {
  try {
    return (store === "local" ? localStorage : sessionStorage).getItem(key) ?? "";
  } catch {
    return "";
  }
}
function safeSet(store: "local" | "session", key: string, value: string | null) {
  try {
    const s = store === "local" ? localStorage : sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    if (store === "local") memory = value;
  }
  window.dispatchEvent(new Event(CHANGE));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === HOLIDAY_PREF_KEY || e.key === null) cb();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE, cb);
  // Re-check every minute so the phase changes at midnight without a reload.
  const t = window.setInterval(cb, 60_000);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE, cb);
    window.clearInterval(t);
  };
}

export function setHolidayTheme(enabled: boolean) {
  safeSet("local", HOLIDAY_PREF_KEY, enabled ? "on" : "off");
}

type Preview = { phase: HolidaySeason; sample: number };
function parsePreview(raw: string): Preview | null {
  try {
    const v = JSON.parse(raw) as Preview;
    return HOLIDAY_PHASES.includes(v.phase) && FESTIVE_SAMPLES.some((s) => s.id === v.sample) ? v : null;
  } catch {
    return null;
  }
}
export function setFestivePreview(p: Preview | null) {
  safeSet("session", PREVIEW_KEY, p ? JSON.stringify(p) : null);
}

export interface FestiveState {
  /** Phase shown now (preview phase in preview mode). */
  season: HolidaySeason | null;
  /** Phase of the real calendar, which decides whether the toggle shows. */
  realSeason: HolidaySeason | null;
  enabled: boolean;
  sample: FestiveSample;
  preview: Preview | null;
  setEnabled: (on: boolean) => void;
}

export function useHolidayTheme(): FestiveState {
  const snap = useSyncExternalStore(
    subscribe,
    () => `${memory ?? safeGet("local", HOLIDAY_PREF_KEY)}|${safeGet("session", PREVIEW_KEY)}|${Math.floor(Date.now() / 60_000)}`,
    () => SERVER,
  );
  if (snap === SERVER) return { season: null, realSeason: null, enabled: false, sample: sampleById(1), preview: null, setEnabled: setHolidayTheme };
  const [saved, previewRaw] = snap.split("|");
  const now = new Date();
  const realSeason = holidaySeason(now);
  const preview = previewRaw ? parsePreview(previewRaw) : null;
  if (preview) return { season: preview.phase, realSeason, enabled: true, sample: sampleById(preview.sample), preview, setEnabled: setHolidayTheme };
  return { season: realSeason, realSeason, enabled: holidayThemeEnabled(saved || null, now), sample: sampleById(realSeason ? FESTIVE_CHOICE[realSeason] : 1), preview: null, setEnabled: setHolidayTheme };
}

const today = () => new Date().toDateString();

/** Marks <html>, plays New Year fireworks once per day when the platform opens, hosts preview. */
export function HolidayThemeSync() {
  const { season, enabled, sample, preview } = useHolidayTheme();

  // ?festive-preview=1 (optionally &phase=…&sample=…) turns preview mode on for this tab.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has("festive-preview")) return;
    if (q.get("festive-preview") === "0") return setFestivePreview(null);
    const phase = (HOLIDAY_PHASES as string[]).includes(q.get("phase") ?? "") ? (q.get("phase") as HolidaySeason) : (holidaySeason() ?? "christmas");
    const n = Number(q.get("sample"));
    setFestivePreview({ phase, sample: FESTIVE_SAMPLES.some((s) => s.id === n) ? n : FESTIVE_CHOICE[phase] });
  }, []);

  const on = enabled && !!season;
  useEffect(() => {
    const root = document.documentElement;
    if (on) {
      root.dataset.holiday = season!;
      root.dataset.festiveSample = String(sample.id);
      root.style.setProperty("--festive-accent", sample.accent);
    } else {
      delete root.dataset.holiday;
      delete root.dataset.festiveSample;
      root.style.removeProperty("--festive-accent");
    }
    return () => {
      delete root.dataset.holiday;
      delete root.dataset.festiveSample;
      root.style.removeProperty("--festive-accent");
    };
  }, [on, season, sample.id, sample.accent]);

  // Fireworks: once per day on opening the platform in the New Year phase; in preview,
  // whenever the New Year phase or the sample changes.
  const previewKey = preview ? `${preview.phase}:${preview.sample}` : "";
  useEffect(() => {
    if (!on || season !== "newyear") return;
    if (!preview) {
      if (safeGet("session", "px.fireworksShown") === today()) return;
      try {
        sessionStorage.setItem("px.fireworksShown", today());
      } catch {
        /* still play once for this page */
      }
    }
    const t = window.setTimeout(() => playFireworks(sample.fireworks), 600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, season, previewKey]);

  return (
    <>
      <FireworksLayer />
      {preview && <PreviewBar preview={preview} />}
    </>
  );
}

/** Festive theme on/off for the Notifications (bell) menu. Hidden outside the festive window. */
export function HolidayToggle() {
  const { realSeason, preview } = useHolidayTheme();
  const saved = useSyncExternalStore(subscribe, () => memory ?? safeGet("local", HOLIDAY_PREF_KEY), () => SERVER);
  if (!realSeason || saved === SERVER) return null;
  const enabled = holidayThemeEnabled(saved || null);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5">
      <div className="min-w-0">
        <p id="holiday-toggle-label" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Snowflake className="size-3.5 text-gold-600" aria-hidden />
          Festive theme
        </p>
        <p className="text-xs text-muted">
          {preview ? "Preview mode is showing. This switch is your own setting." : enabled ? `${holidayPhaseLabel(realSeason)} touches are on. Switch off for the standard look.` : "Switched off. Turn on for festive touches."}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="holiday-toggle-label"
        onClick={() => setHolidayTheme(!enabled)}
        className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600", enabled ? "bg-forest-700" : "bg-line-strong")}
      >
        <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", enabled ? "translate-x-5.5" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

const PHASE_ICON = { christmas: Gift, prenewyear: Sparkles, newyear: PartyPopper } as const;

/** Compact seasonal greeting card for the dashboard. Renders nothing when the theme is off. */
export function HolidayBanner({ firstName }: { firstName?: string }) {
  const { season, enabled, sample, preview, setEnabled } = useHolidayTheme();
  if (!enabled || !season) return null;
  const { title, message } = holidayGreeting(season);
  const Icon = PHASE_ICON[season];
  // The illustrated scene belongs to the chosen design for each phase (other samples are preview-only).
  const scene = sample.id === FESTIVE_CHOICE[season];
  return (
    <section
      key={`${sample.id}-${season}`}
      aria-label="Seasonal greeting"
      data-holiday-banner
      data-sample={sample.id}
      className={cn("fx-banner-in relative mb-4 flex min-h-[4.5rem] items-center gap-3 overflow-hidden rounded-xl px-4 py-3 shadow-card", sample.effects[season].some((e) => e === "garland" || e === "lights") && "pt-8")}
      style={{ background: sample.background, border: `1px solid ${sample.border}`, borderLeft: sample.id === 8 ? `3px solid ${sample.accent}` : undefined }}
    >
      <FestiveEffects effects={sample.effects[season]} colors={sample.palette[season]} />
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full" style={{ background: sample.iconBg, color: sample.iconColor, boxShadow: `inset 0 0 0 1px ${sample.border}` }}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      {scene && <ArtSvg name={FESTIVE_SET[season].scene} className="pointer-events-none absolute bottom-0 right-10 h-14 w-[6.5rem] sm:right-12 sm:h-16 sm:w-[7.5rem]" />}
      <div className={cn("relative min-w-0 flex-1", scene && "pr-24 sm:pr-32")}>
        <p className={cn("text-base leading-tight", sample.titleFont === "display" ? "display" : "font-semibold")} style={{ color: sample.titleColor }}>
          {title}
          {firstName ? `, ${firstName}` : ""}
        </p>
        <p className="mt-0.5 text-sm" style={{ color: sample.textColor }}>{message}</p>
      </div>
      {!preview && (
        <button type="button" onClick={() => setEnabled(false)} className={cn("relative shrink-0 rounded-md p-1.5", sample.dark ? "text-white/70 hover:bg-white/10 hover:text-white" : "text-ink-2/70 hover:bg-black/5 hover:text-ink")} aria-label="Turn off the festive theme" title="Turn off the festive theme (you can turn it back on from the notifications bell)">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </section>
  );
}

const PHASE_BUTTONS: { phase: HolidaySeason; label: string }[] = [
  { phase: "christmas", label: "Xmas" },
  { phase: "prenewyear", label: "Pre-New Year" },
  { phase: "newyear", label: "New Year Fireworks" },
];

/** Floating switcher for comparing the 10 designs in each phase on the real pages. */
function PreviewBar({ preview }: { preview: Preview }) {
  const [collapsed, setCollapsed] = useState(false);
  const sample = sampleById(preview.sample);
  const bar = useRef<HTMLDivElement>(null);
  const set = (p: Partial<Preview>) => setFestivePreview({ ...preview, ...p });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      if (e.key === "ArrowRight" && e.altKey) set({ sample: (preview.sample % 10) + 1 });
      if (e.key === "ArrowLeft" && e.altKey) set({ sample: ((preview.sample + 8) % 10) + 1 });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div ref={bar} role="region" aria-label="Festive design preview" className="no-print fixed inset-x-2 bottom-2 z-[55] mx-auto max-w-3xl rounded-2xl border border-line bg-white/95 p-2.5 text-ink shadow-pop backdrop-blur sm:inset-x-4 sm:bottom-4">
      <div className="flex items-center gap-2">
        <Eye className="size-4 shrink-0 text-gold-700" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="font-semibold">Festive preview</span>
          <span className="text-muted"> · Sample {sample.id}: {sample.name} · {holidayPhaseLabel(preview.phase)}</span>
        </p>
        {preview.phase === "newyear" && (
          <button type="button" onClick={() => playFireworks(sample.fireworks)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-cloud">
            <RotateCcw className="size-3.5" aria-hidden /> Replay fireworks
          </button>
        )}
        <button type="button" onClick={() => setCollapsed((c) => !c)} className="rounded-md p-1 text-ink-2 hover:bg-cloud" aria-expanded={!collapsed} aria-label={collapsed ? "Show preview controls" : "Hide preview controls"}>
          <ChevronDown className={cn("size-4 transition-transform", collapsed && "rotate-180")} aria-hidden />
        </button>
        <button type="button" onClick={() => setFestivePreview(null)} className="rounded-md px-2 py-1 text-xs font-semibold text-ink-2 hover:bg-cloud">Exit preview</button>
      </div>
      {!collapsed && (
        <div className="mt-2 space-y-2">
          <div role="group" aria-label="Phase" className="flex flex-wrap gap-1">
            {PHASE_BUTTONS.map((b) => (
              <button key={b.phase} type="button" aria-pressed={preview.phase === b.phase} onClick={() => set({ phase: b.phase })} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", preview.phase === b.phase ? "border-forest-700 bg-forest-700 text-white" : "border-line-strong text-ink-2 hover:bg-cloud")}>
                {b.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Sample" className="flex flex-wrap gap-1">
            {FESTIVE_SAMPLES.map((s) => (
              <button key={s.id} type="button" aria-pressed={preview.sample === s.id} title={`${s.name}: ${s.idea}`} aria-label={`Sample ${s.id}: ${s.name}`} onClick={() => set({ sample: s.id })} className={cn("flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold tabular", preview.sample === s.id ? "border-gold-600 bg-gold-50 text-gold-800 ring-1 ring-gold-500" : "border-line-strong text-ink-2 hover:bg-cloud")}>
                <span className="size-2.5 rounded-full" style={{ background: s.accent }} aria-hidden />
                {s.id}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{sample.idea} Only you see this preview; nobody&apos;s setting changes. Tip: Alt + ← / → steps through samples.</p>
        </div>
      )}
    </div>
  );
}
