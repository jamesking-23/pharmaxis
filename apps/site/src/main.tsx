import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../design-lab/src/engines/engines.css";
import "../../design-lab/src/parts.css";
import { StageProvider, scrollToId } from "../../design-lab/src/runtime";
import { EmeraldGold } from "../../design-lab/src/concepts/c08";
import "./site.css";

/**
 * The public PharmAxis website: concept 08 (Emerald & Gold) rendered as a normal page.
 * Concepts are written for the design lab's preview frame; here the "stage" is the window
 * itself (scroller = null) and floating elements render into a fixed overlay.
 */
function Site() {
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (location.hash.length <= 1) return;
    const go = () => scrollToId(null, location.hash);
    requestAnimationFrame(go);
    void document.fonts?.ready.then(() => requestAnimationFrame(go)); // fonts can shift layout
  }, []);
  return (
    <>
      <div className="stage-root site-root">
        <StageProvider value={{ scroller: null, overlay, still: false, width: 0 }}>
          <EmeraldGold />
        </StageProvider>
      </div>
      <div className="site-overlay" ref={setOverlay} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Site />);
