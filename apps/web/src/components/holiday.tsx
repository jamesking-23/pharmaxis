"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Gift, PartyPopper, Snowflake, Sparkles, X } from "lucide-react";
import { HOLIDAY_PREF_KEY, holidayGreeting, holidaySeason, holidayThemeEnabled, type HolidaySeason } from "@pharmaxis/core";
import { cn } from "@/components/ui/cn";

/*
 * Holiday / Christmas / New Year theme. The choice is kept per browser in localStorage
 * ("on" / "off"; nothing saved = on during the season). The theme marks <html data-holiday="…">,
 * which drives the CSS-only touches (card accents, empty-state notes); components that add
 * festive content read the same hook. Out of season, or switched off, nothing festive renders.
 */
const CHANGE = "px-holiday-change";
const SERVER = "\u0000server";
let memory: string | null = null;

function read(): string {
  try {
    return localStorage.getItem(HOLIDAY_PREF_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === HOLIDAY_PREF_KEY || e.key === null) cb();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE, cb);
  };
}

export function setHolidayTheme(enabled: boolean) {
  try {
    localStorage.setItem(HOLIDAY_PREF_KEY, enabled ? "on" : "off");
  } catch {
    /* storage blocked: the change still applies until the page reloads */
    memory = enabled ? "on" : "off";
  }
  window.dispatchEvent(new Event(CHANGE));
}

export function useHolidayTheme(): { season: HolidaySeason | null; enabled: boolean; setEnabled: (on: boolean) => void } {
  const saved = useSyncExternalStore(subscribe, () => memory ?? read(), () => SERVER);
  if (saved === SERVER) return { season: null, enabled: false, setEnabled: setHolidayTheme };
  const now = new Date();
  const season = holidaySeason(now);
  return { season, enabled: holidayThemeEnabled(saved || null, now), setEnabled: setHolidayTheme };
}

/** Marks <html> while the theme is on; removes every trace when it is off. */
export function HolidayThemeSync() {
  const { season, enabled } = useHolidayTheme();
  useEffect(() => {
    const root = document.documentElement;
    if (enabled && season) root.dataset.holiday = season;
    else delete root.dataset.holiday;
    return () => {
      delete root.dataset.holiday;
    };
  }, [enabled, season]);
  return null;
}

/** On/off switch for the Notifications (bell) menu. Shown only during the season. */
export function HolidayToggle() {
  const { season, enabled, setEnabled } = useHolidayTheme();
  if (!season) return null;
  const label = season === "christmas" ? "Christmas theme" : "New Year theme";
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5">
      <div className="min-w-0">
        <p id="holiday-toggle-label" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Snowflake className="size-3.5 text-gold-600" aria-hidden />
          {label}
        </p>
        <p className="text-xs text-muted">{enabled ? "Festive touches are on. Switch off for the standard look." : "Switched off. Turn on for festive touches."}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="holiday-toggle-label"
        onClick={() => setEnabled(!enabled)}
        className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600", enabled ? "bg-forest-700" : "bg-line-strong")}
      >
        <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", enabled ? "translate-x-5.5" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

/** Compact seasonal greeting card for the dashboard. Renders nothing when the theme is off. */
export function HolidayBanner({ firstName }: { firstName?: string }) {
  const { season, enabled, setEnabled } = useHolidayTheme();
  if (!enabled || !season) return null;
  const { title, message } = holidayGreeting(season);
  const Icon = season === "christmas" ? Gift : PartyPopper;
  return (
    <section
      aria-label="Seasonal greeting"
      data-holiday-banner
      className="relative mb-4 flex items-center gap-3 overflow-hidden rounded-xl border border-gold-300/70 bg-gradient-to-r from-forest-900 to-forest-700 px-4 py-3 text-white shadow-card"
    >
      <Sparkles className="pointer-events-none absolute -right-2 -top-2 size-16 text-gold-300/15" aria-hidden />
      <Snowflake className="pointer-events-none absolute bottom-1 right-20 size-6 text-white/10" aria-hidden />
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold-500/20 text-gold-300 ring-1 ring-gold-300/40">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="display text-base text-gold-100">
          {title}
          {firstName ? `, ${firstName}` : ""}
        </p>
        <p className="text-sm text-white/80">{message}</p>
      </div>
      <button type="button" onClick={() => setEnabled(false)} className="relative shrink-0 rounded-md p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Turn off the holiday theme" title="Turn off the holiday theme (you can turn it back on from the notifications bell)">
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
}
