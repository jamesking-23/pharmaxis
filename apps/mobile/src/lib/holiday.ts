import { useSyncExternalStore } from "react";
import { HOLIDAY_PREF_KEY, holidaySeason, holidayThemeEnabled, type HolidaySeason } from "@pharmaxis/core";
import { cacheGet, cachePut } from "./cache";

/**
 * Holiday / Christmas / New Year theme preference for this device. Kept in the local
 * cache under "pref:" (sign-out leaves it alone). Nothing saved = on during the season.
 */
const KEY = `pref:${HOLIDAY_PREF_KEY}`;
let saved: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

void cacheGet<string>(KEY)
  .then((row) => {
    if (row && saved === null) {
      saved = row.value;
      emit();
    }
  })
  .catch(() => {});

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function setHolidayTheme(on: boolean) {
  saved = on ? "on" : "off";
  emit();
  void cachePut(KEY, saved).catch(() => {});
}

export function useHolidayTheme(): { season: HolidaySeason | null; enabled: boolean; setEnabled: (on: boolean) => void } {
  const value = useSyncExternalStore(subscribe, () => saved);
  const now = new Date();
  return { season: holidaySeason(now), enabled: holidayThemeEnabled(value, now), setEnabled: setHolidayTheme };
}
