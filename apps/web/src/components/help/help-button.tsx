"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CircleHelp } from "lucide-react";
import { cn } from "@/components/ui/cn";

const HelpPanel = dynamic(() => import("./help-panel").then((m) => m.HelpPanel), { ssr: false });

const OPEN_EVENT = "px:help-open";
/** Opens the Help panel from anywhere (e.g. an account menu item). */
export const openHelpPanel = () => window.dispatchEvent(new Event(OPEN_EVENT));

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** The persistent “?” button. Opens help for the page you are on; “?” on the keyboard does the same. */
export function HelpButton({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const show = () => { setLoaded(true); setOpen(true); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e.target) && !document.querySelector("[data-tour-runner]")) { e.preventDefault(); show(); }
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(OPEN_EVENT, show); window.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <>
      <button
        type="button"
        data-tour="help-button"
        onClick={() => { setLoaded(true); setOpen(true); }}
        onMouseEnter={() => setLoaded(true)}
        aria-label="Help for this page"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Help (?)"
        className={cn("rounded-md p-2", tone === "dark" ? "text-ivory/80 hover:bg-white/10 hover:text-gold-300" : "text-ink-2 hover:bg-cloud hover:text-brand-700", className)}
      >
        <CircleHelp className="size-[1.125rem]" />
      </button>
      {loaded && <HelpPanel open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
