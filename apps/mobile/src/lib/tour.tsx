import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, View, BackHandler } from "react-native";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { helpTour, type HelpTour } from "@pharmaxis/core/help-center";
import { colors, radius } from "./theme";
import { tap } from "./feedback";
import { Icon } from "@/components/icons";

/**
 * Android guided tours. A guide explains the real screen step by step; it never presses a
 * button or changes data. While it is open, the screen underneath is shown but cannot be
 * tapped (the same rule as on the web), so nothing happens by accident.
 */
interface TourCtx { active: HelpTour | null; start: (id: string) => void; stop: () => void }
const Ctx = createContext<TourCtx>({ active: null, start: () => undefined, stop: () => undefined });
export const useTour = () => useContext(Ctx);

const clean = (p: string) => p.replace(/\/\(tabs\)/, "").replace(/\/+$/, "") || "/";

export function TourProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<HelpTour | null>(null);
  const [step, setStep] = useState(0);
  const pathname = usePathname();
  const start = useCallback((id: string) => {
    const t = helpTour(id);
    if (!t || t.platform !== "android") return;
    setStep(0);
    setActive(t);
    const first = t.steps[0]?.screen ?? t.route;
    if (clean(pathname) !== first) router.push(first as never);
  }, [pathname]);
  const stop = useCallback(() => setActive(null), []);
  const value = useMemo(() => ({ active, start, stop }), [active, start, stop]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {active ? <TourOverlay tour={active} step={step} setStep={setStep} onClose={stop} pathname={pathname} /> : null}
    </Ctx.Provider>
  );
}

function TourOverlay({ tour, step, setStep, onClose, pathname }: { tour: HelpTour; step: number; setStep: (n: number) => void; onClose: () => void; pathname: string }) {
  const insets = useSafeAreaInsets();
  const s = tour.steps[step]!;
  const last = step === tour.steps.length - 1;
  const here = !s.screen || clean(pathname) === s.screen;
  const go = (n: number) => {
    tap();
    const next = tour.steps[n];
    if (!next) return;
    setStep(n);
    if (next.screen && clean(pathname) !== next.screen) router.push(next.screen as never);
  };
  // The hardware back button closes the guide first.
  useBack(onClose);
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, elevation: 50 }} testID="tour-overlay">
      <Pressable accessibilityLabel="The guide is open. The screen behind it cannot be used until you close the guide." onPress={() => undefined} style={{ flex: 1, backgroundColor: "rgba(12,63,45,0.28)" }} />
      <View accessibilityViewIsModal accessibilityLiveRegion="polite"
        style={{ position: "absolute", left: 12, right: 12, bottom: Math.max(insets.bottom, 12) + 8, backgroundColor: colors.white, borderRadius: radius.card, padding: 18, gap: 10,
          borderWidth: 1, borderColor: colors.accentSoft, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, justifyContent: "center" }}>
            <Text style={{ color: colors.onAccentSoft, fontSize: 11, fontWeight: "800" }}>STEP {step + 1} OF {tour.steps.length}</Text>
          </View>
          <Text numberOfLines={1} style={{ flex: 1, color: colors.muted, fontSize: 12 }}>{tour.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close the guide" hitSlop={10} onPress={() => { tap(); onClose(); }} testID="tour-close"
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 }}>
            <Icon name="x" color={colors.fg} size={18} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={{ color: colors.fg, fontSize: 18, fontWeight: "700" }}>{s.title}</Text>
        <Text style={{ color: colors.fg, fontSize: 15, lineHeight: 22 }}>{s.body}</Text>
        {!here ? <Text style={{ color: colors.warning, fontSize: 13 }}>This step is about another screen. Tap Next or Back to continue, or close the guide.</Text> : null}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <Pressable accessibilityRole="button" onPress={() => { tap(); onClose(); }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 6 }} testID="tour-skip">
            <Text style={{ color: colors.muted, fontWeight: "600" }}>Skip</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          {step > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => go(step - 1)} testID="tour-back"
              style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.outline, justifyContent: "center" }}>
              <Text style={{ color: colors.fg, fontWeight: "600" }}>Back</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => (last ? (tap(), onClose()) : go(step + 1))} testID="tour-next"
            style={{ minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: colors.accent, justifyContent: "center" }}>
            <Text style={{ color: colors.onAccent, fontWeight: "700" }}>{last ? "Done" : "Next"}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function useBack(onClose: () => void) {
  const ref = useRef(onClose);
  useEffect(() => { ref.current = onClose; }, [onClose]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { ref.current(); return true; });
    return () => sub.remove();
  }, []);
}
