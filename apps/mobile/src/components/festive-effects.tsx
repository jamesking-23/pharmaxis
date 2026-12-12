import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";

/*
 * Moving decorations for the festive greeting card, matching the web banner
 * (apps/web/src/components/festive/effects.tsx): falling confetti and snow, twinkling stars and
 * sparkles, waving streamers. Native-driver animations only (transform/opacity), deterministic
 * layout, no touches, and nothing moves when the phone's "Remove animations" setting is on.
 */
export type CardEffect = "confetti" | "snow" | "stars" | "sparkles" | "streamers";

/** Deterministic pseudo-random sequence in [0, 1) (same generator as the web). */
function seq(n: number, seed: number) {
  let x = seed;
  return Array.from({ length: n }, () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  });
}

/** A 0→1 value that loops forever, starting part-way through (like a negative CSS delay). */
function useLoop(duration: number, phase: number, still: boolean) {
  const v = useRef(new Animated.Value(still ? 0.5 : phase)).current;
  useEffect(() => {
    if (still) { v.setValue(0.5); return; }
    let stopped = false;
    let anim: Animated.CompositeAnimation | null = null;
    const run = (from: number) => {
      v.setValue(from);
      anim = Animated.timing(v, { toValue: 1, duration: duration * (1 - from), easing: Easing.linear, useNativeDriver: true, isInteraction: false });
      anim.start(({ finished }) => { if (finished && !stopped) run(0); });
    };
    run(phase);
    return () => { stopped = true; anim?.stop(); };
  }, [v, duration, phase, still]);
  return v;
}

/** 0→1→0 pulse, looping. */
function usePulse(duration: number, delay: number, still: boolean) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    const anim = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(v, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]));
    const t = setTimeout(() => anim.start(), delay);
    return () => { clearTimeout(t); anim.stop(); };
  }, [v, duration, delay, still]);
  return v;
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => { if (alive) setReduce(r); });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

const FALL = 130;

function Falling({ left, w, h, radius, color, opacity, duration, phase, dx, spin, still }: { left: number; w: number; h: number; radius: number; color: string; opacity: number; duration: number; phase: number; dx: number; spin: boolean; still: boolean }) {
  const t = useLoop(duration, phase, still);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-12, FALL] });
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "540deg"] });
  if (still) return null;
  return <Animated.View style={{ position: "absolute", top: -10, left, width: w, height: h, borderRadius: radius, backgroundColor: color, opacity, transform: spin ? [{ translateX }, { translateY }, { rotate }] : [{ translateX }, { translateY }] }} />;
}

function Confetti({ width, colors, still }: { width: number; colors: string[]; still: boolean }) {
  const r = useMemo(() => seq(72, 13), []);
  return <>{Array.from({ length: 18 }, (_, i) => (
    <Falling key={i} left={r[i * 4]! * width} w={4 + r[i * 4 + 1]! * 4} h={7 + r[i * 4 + 2]! * 5} radius={1.5} color={colors[i % colors.length]!} opacity={0.8}
      duration={(6 + r[i * 4 + 3]! * 6) * 1000} phase={(r[i * 4 + 2]! * 10) / (6 + r[i * 4 + 3]! * 6) % 1} dx={(r[i * 4 + 1]! - 0.5) * 60} spin still={still} />
  ))}</>;
}

function Snow({ width, colors, still }: { width: number; colors: string[]; still: boolean }) {
  const r = useMemo(() => seq(66, 7), []);
  return <>{Array.from({ length: 22 }, (_, i) => {
    const size = 2 + r[i * 3]! * 3;
    const dur = 7 + r[i * 3 + 2]! * 7;
    return <Falling key={i} left={r[i * 3 + 1]! * width} w={size} h={size} radius={9} color={colors[i % colors.length]!} opacity={0.55 + r[i * 3 + 2]! * 0.35}
      duration={dur * 1000} phase={(r[i * 3]! * 12) / dur % 1} dx={(r[i * 3 + 1]! - 0.5) * 40} spin={false} still={still} />;
  })}</>;
}

function Twinkle({ children, left, top, duration, delay, still }: { children: React.ReactNode; left: number; top: number; duration: number; delay: number; still: boolean }) {
  const p = usePulse(duration, delay, still);
  return <Animated.View style={{ position: "absolute", left, top, opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.1] }) }] }}>{children}</Animated.View>;
}

function Stars({ width, height, colors, still }: { width: number; height: number; colors: string[]; still: boolean }) {
  const r = useMemo(() => seq(90, 5), []);
  return <>{Array.from({ length: 30 }, (_, i) => {
    const s = 1 + r[i * 3]! * 2.2;
    return <Twinkle key={i} left={r[i * 3 + 1]! * width} top={r[i * 3 + 2]! * height} duration={(2 + r[i * 3 + 1]! * 3) * 1000} delay={r[i * 3]! * 4000} still={still}>
      <View style={{ width: s, height: s, borderRadius: 4, backgroundColor: colors[i % colors.length] }} />
    </Twinkle>;
  })}</>;
}

function Sparkles({ width, height, colors, still }: { width: number; height: number; colors: string[]; still: boolean }) {
  const r = useMemo(() => seq(36, 11), []);
  return <>{Array.from({ length: 7 }, (_, i) => {
    const s = 7 + r[i * 4]! * 9;
    return <Twinkle key={i} left={(0.62 + r[i * 4 + 1]! * 0.33) * width} top={(0.1 + r[i * 4 + 2]! * 0.72) * height} duration={(2.4 + r[i * 4]! * 2) * 1000} delay={r[i * 4 + 3]! * 3000} still={still}>
      <Svg width={s} height={s} viewBox="0 0 20 20"><Path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z" fill={colors[i % colors.length]} /></Svg>
    </Twinkle>;
  })}</>;
}

function Streamer({ color, i, width, height, still }: { color: string; i: number; width: number; height: number; still: boolean }) {
  const p = usePulse(3000, i * 500, still);
  const x = (n: number) => (n / 100) * width;
  const y = (n: number) => (n / 40) * height;
  return <Animated.View style={[StyleSheet.absoluteFill, { opacity: 0.55, transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] }]}>
    <Svg width={width} height={height}><Path d={`M${x(55 + i * 11)} ${y(-2)} C ${x(50 + i * 11)} ${y(10)}, ${x(64 + i * 11)} ${y(20)}, ${x(56 + i * 11)} ${y(42)}`} fill="none" stroke={color} strokeWidth={1.4} /></Svg>
  </Animated.View>;
}

/** Fills its parent (absolute) and draws the chosen effects behind the card's content. */
export function CardEffects({ effects, colors }: { effects: CardEffect[]; colors: string[] }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const still = useReduceMotion();
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.width - width) > 1 || Math.abs(size.height - height) > 1) setSize({ width, height });
  };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="holiday-effects">
      {size ? effects.map((e) => {
        switch (e) {
          case "confetti": return <Confetti key={e} width={size.width} colors={colors} still={still} />;
          case "snow": return <Snow key={e} width={size.width} colors={colors} still={still} />;
          case "stars": return <Stars key={e} width={size.width} height={size.height} colors={colors} still={still} />;
          case "sparkles": return <Sparkles key={e} width={size.width} height={size.height} colors={colors} still={still} />;
          case "streamers": return colors.slice(0, 4).map((c, i) => <Streamer key={`${e}${i}`} color={c} i={i} width={size.width} height={size.height} still={still} />);
        }
      }) : null}
    </View>
  );
}
