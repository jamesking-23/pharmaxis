import { useState } from "react";
import type { ConceptMeta } from "../concepts/types";
import { StageProvider } from "../runtime";

/**
 * Renders a concept at a real viewport size (width × height in CSS px), scaled to fit.
 * The scroll area is a CSS container named `site`, so concepts' container queries see
 * the device width. `still` freezes motion for gallery thumbnails.
 */
export function Stage({ concept, width, height, scale = 1, still = false, label }: { concept: ConceptMeta; width: number; height: number; scale?: number; still?: boolean; label?: string }) {
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const C = concept.Component;
  return (
    <div className="stage-frame" style={{ width: width * scale, height: height * scale }}>
      <div
        className={`stage-root ${still ? "is-still" : ""}`}
        style={{ width, height, transform: `scale(${scale})`, "--vh": `${height}px`, background: concept.bg } as React.CSSProperties}
        aria-label={label}
        inert={still || undefined}
      >
        <div className="stage-scroll" ref={setScroller} tabIndex={still ? -1 : 0} aria-label={still ? undefined : `${concept.name} website preview`}>
          {(scroller || still) && (
            <StageProvider value={{ scroller, overlay, still, width }}>
              <C />
            </StageProvider>
          )}
        </div>
        <div className="stage-overlay" ref={setOverlay} />
      </div>
    </div>
  );
}

export const DEVICES = {
  desktop: { label: "Desktop", w: 1440, h: 900 },
  laptop: { label: "Laptop", w: 1280, h: 800 },
  tablet: { label: "Tablet", w: 820, h: 1180 },
  mobile: { label: "Mobile", w: 390, h: 844 },
} as const;
export type DeviceKey = keyof typeof DEVICES;
