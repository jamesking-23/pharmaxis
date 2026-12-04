"use client";
import { useEffect } from "react";

const PICKER_TYPES = new Set(["date", "time", "datetime-local", "month", "week"]);

/**
 * Opens the browser's calendar or clock when a date/time field is clicked anywhere,
 * not only on its small icon, so dates and times are tapped rather than typed.
 */
export function PickerOpener() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || !PICKER_TYPES.has(el.type) || el.readOnly || el.disabled) return;
      try {
        el.showPicker?.();
      } catch {
        // showPicker needs a user gesture and same-origin frame; typing still works.
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
