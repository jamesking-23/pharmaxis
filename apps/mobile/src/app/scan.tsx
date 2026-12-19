import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Keyboard, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { ScanGuard } from "@/lib/scan-guard";
import { failure, preloadBeep, scanBeep, success, warning } from "@/lib/feedback";
import { Modal } from "@/components/keyboard-modal";
import { colors } from "@/lib/theme";
import { Button, s } from "@/components/ui";
import { Input, LabelText } from "@/components/info";

const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "itf14", "qr", "datamatrix"] as const;
// expo-camera zoom is a fraction (0–1) of the device's maximum zoom ratio, which differs per phone.
const ZOOM_STEPS = [0, 0.08, 0.16, 0.3];
// A little zoom by default lets users hold the phone further away, inside the lens's focus range.
const DEFAULT_ZOOM_INDEX = 1;
const HELP_AFTER_MS = 8000;

type Status =
  | { kind: "scanning" }
  | { kind: "looking-up"; code: string }
  | { kind: "not-found"; code: string }
  | { kind: "error"; code: string; message: string };

async function findProduct(orgId: string, code: string): Promise<{ id: string; unitId: string | null } | null> {
  const byBarcode = await supabase.from("product_barcodes").select("product_id, unit_id").eq("org_id", orgId).eq("barcode", code).maybeSingle();
  if (byBarcode.error) throw byBarcode.error;
  if (byBarcode.data) return { id: byBarcode.data.product_id, unitId: byBarcode.data.unit_id };
  // Manual entry may be a SKU rather than a barcode.
  const bySku = await supabase.from("products").select("id").eq("org_id", orgId).ilike("sku", code).maybeSingle();
  if (bySku.error) throw bySku.error;
  return bySku.data ? { id: bySku.data.id, unitId: null } : null;
}

export default function Scan() {
  const { org, canAnywhere } = useSession();
  const { mode, returnTo, productId } = useLocalSearchParams<{ mode?: string; returnTo?: string; productId?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [ready, setReady] = useState(false);
  const [mountError, setMountError] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [status, setStatus] = useState<Status>({ kind: "scanning" });
  const [detected, setDetected] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState("");
  // Set when a result navigates away: the camera is released first, then the screen changes.
  // Navigating while the camera is still streaming frames can freeze Android ("app isn't responding").
  const [leaving, setLeaving] = useState(false);
  const guard = useMemo(() => new ScanGuard(), []);
  const helpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { width } = useWindowDimensions();
  const frameW = Math.min(width - 64, 320);
  const frameH = Math.round(frameW * 0.62);

  const armHelp = useCallback(() => {
    if (helpTimer.current) clearTimeout(helpTimer.current);
    setShowHelp(false);
    helpTimer.current = setTimeout(() => setShowHelp(true), HELP_AFTER_MS);
  }, []);

  // Only one camera preview may be active: mount it only while this tab is focused.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setLeaving(false);
      preloadBeep();
      guard.reset();
      setStatus({ kind: "scanning" });
      setDetected(false);
      armHelp();
      return () => {
        setFocused(false);
        setReady(false);
        setTorch(false);
        if (helpTimer.current) clearTimeout(helpTimer.current);
      };
    }, [guard, armHelp]),
  );

  // Scanning line: a single native-driven animation, cheap enough not to disturb the camera.
  const line = useRef(new Animated.Value(0)).current;
  const scanning = status.kind === "scanning" && ready;
  useEffect(() => {
    if (!scanning) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(line, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(line, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scanning, line]);

  const leave = useCallback((go: () => void) => {
    setLeaving(true);
    setTorch(false);
    setTimeout(go, 120);
  }, []);

  const lookup = useCallback(
    async (code: string) => {
      if (!org) return;
      guard.paused = true;
      if (helpTimer.current) clearTimeout(helpTimer.current);
      setShowHelp(false);
      setStatus({ kind: "looking-up", code });
      if (mode === "capture") {
        // Filling a barcode field (Add product): hand the code straight back.
        success();
        if (returnTo === "edit" && productId) leave(() => router.dismissTo({ pathname: "/product/edit", params: { id: productId, barcode: code, scanId: String(Date.now()) } }));
        else leave(() => router.dismissTo({ pathname: "/product/new", params: { barcode: code } }));
        return;
      }
      try {
        const product = await findProduct(org.id, code);
        if (product) {
          success();
          // Return to the existing screen (or replace this one) instead of stacking new screens on top of the camera.
          if (mode === "pos") leave(() => router.dismissTo({ pathname: "/(tabs)/pos", params: { barcode: code, unitId: product.unitId ?? "", scanId: String(Date.now()) } }));
          else leave(() => router.replace(`/product/${product.id}`));
        } else {
          warning();
          setStatus({ kind: "not-found", code });
        }
      } catch {
        failure();
        setStatus({ kind: "error", code, message: "Couldn't look this up — check your internet connection and try again." });
      }
    },
    [org, guard, mode, returnTo, productId, leave],
  );

  const onBarcode = useCallback(
    (r: BarcodeScanningResult) => {
      const code = guard.offer(r.data, r.type);
      if (!code) return;
      scanBeep();
      setDetected(true);
      void lookup(code);
    },
    [guard, lookup],
  );

  const scanAgain = () => {
    guard.reset();
    setDetected(false);
    setStatus({ kind: "scanning" });
    armHelp();
  };

  const submitManual = () => {
    const code = manualCode.trim();
    if (!code) return;
    Keyboard.dismiss();
    setManualOpen(false);
    setManualCode("");
    setDetected(false);
    void lookup(code);
  };

  if (!permission) return <View style={{ flex: 1, backgroundColor: "#000" }} />;
  if (!permission.granted) {
    const blocked = !permission.canAskAgain;
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 12, backgroundColor: colors.bg }}>
        <LabelText style={s.title}>Camera access needed</LabelText>
        <Text style={s.muted}>
          PharmAxis uses the camera only to read product barcodes. Nothing is recorded or uploaded.
          {blocked ? " Camera access was turned off for PharmAxis — enable it in your phone's settings." : ""}
        </Text>
        <Button title={blocked ? "Open settings" : "Allow camera"} onPress={() => (blocked ? Linking.openSettings() : requestPermission())} />
        <Button title="Type a barcode instead" variant="secondary" onPress={() => setManualOpen(true)} />
        <ManualEntry open={manualOpen} value={manualCode} onChange={setManualCode} onClose={() => setManualOpen(false)} onSubmit={submitManual} />
      </View>
    );
  }

  const frameColor = detected ? colors.success : colors.accentSoft;
  const translateY = line.interpolate({ inputRange: [0, 1], outputRange: [8, frameH - 10] });

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {focused && !leaving && !mountError ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          zoom={ZOOM_STEPS[zoomIndex]}
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
          onBarcodeScanned={status.kind === "scanning" ? onBarcode : undefined}
          onCameraReady={() => setReady(true)}
          onMountError={(e) => setMountError(e.message || "The camera could not start.")}
        />
      ) : null}

      {/* Overlay: dimmed surround with a clear scan window. Touches pass through to the camera (tap to focus). */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }} />
        <View style={{ flexDirection: "row", height: frameH }}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }} />
          <View style={{ width: frameW, height: frameH }}>
            <Corner color={frameColor} style={{ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 }} />
            <Corner color={frameColor} style={{ top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 }} />
            <Corner color={frameColor} style={{ bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 }} />
            <Corner color={frameColor} style={{ bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 }} />
            {scanning ? (
              <Animated.View style={{ position: "absolute", left: 12, right: 12, height: 2, borderRadius: 1, backgroundColor: colors.teal, opacity: 0.9, transform: [{ translateY }], shadowColor: colors.teal, shadowOpacity: 0.9, shadowRadius: 6 }} />
            ) : null}
          </View>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }} />
        </View>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", paddingTop: 18, paddingHorizontal: 24 }}>
          <Text style={styles.instruction}>
            {status.kind === "looking-up" ? `Found ${status.code} — looking it up…` : !ready && !mountError ? "Starting camera…" : "Fit the barcode inside the frame"}
          </Text>
          {status.kind === "scanning" && ready ? <Text style={styles.hint}>Hold steady about 10–20 cm away · tap the screen to refocus</Text> : null}
        </View>
      </View>

      {/* Top controls */}
      <View style={styles.topBar}>
        <ControlButton label={torch ? "Light on" : "Light"} active={torch} onPress={() => setTorch((t) => !t)} accessibilityLabel={torch ? "Turn flashlight off" : "Turn flashlight on"} />
        <View style={styles.zoomGroup} accessibilityRole="adjustable" accessibilityLabel={`Zoom level ${zoomIndex + 1} of ${ZOOM_STEPS.length}`}>
          <Pressable onPress={() => setZoomIndex((z) => Math.max(0, z - 1))} disabled={zoomIndex === 0} style={styles.zoomBtn} accessibilityLabel="Zoom out" hitSlop={6}>
            <Text style={[styles.zoomText, zoomIndex === 0 && { opacity: 0.35 }]}>−</Text>
          </Pressable>
          <View style={{ flexDirection: "row", gap: 4 }}>
            {ZOOM_STEPS.map((_, i) => (
              <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i <= zoomIndex ? "#fff" : "rgba(255,255,255,0.3)" }} />
            ))}
          </View>
          <Pressable onPress={() => setZoomIndex((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))} disabled={zoomIndex === ZOOM_STEPS.length - 1} style={styles.zoomBtn} accessibilityLabel="Zoom in" hitSlop={6}>
            <Text style={[styles.zoomText, zoomIndex === ZOOM_STEPS.length - 1 && { opacity: 0.35 }]}>+</Text>
          </Pressable>
        </View>
      </View>

      {/* Bottom sheet: status, recovery and manual entry */}
      <View style={styles.sheet}>
        {mountError ? (
          <>
            <Text style={styles.sheetTitle}>Camera unavailable</Text>
            <Text style={styles.sheetBody}>{mountError} Close other apps using the camera, then try again — or type the code.</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button title="Try again" onPress={() => { setMountError(null); setReady(false); }} /></View>
              <View style={{ flex: 1 }}><Button title="Type code" variant="secondary" onPress={() => setManualOpen(true)} /></View>
            </View>
          </>
        ) : status.kind === "not-found" ? (
          <>
            <Text style={styles.sheetTitle}>No product with this code</Text>
            <Text style={styles.sheetBody}><Text style={{ fontFamily: "monospace" }}>{status.code}</Text> isn't linked to any product in {org?.name ?? "this pharmacy"} yet. Add it as a new product, or find the product and scan again.</Text>
            {canAnywhere("products.manage") ? <Button title="Add as new product" onPress={() => { const code = status.code; leave(() => router.replace({ pathname: "/product/new", params: { barcode: code } })); }} /> : null}
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button title="Scan again" variant="secondary" onPress={scanAgain} /></View>
              <View style={{ flex: 1 }}><Button title="Search products" variant="secondary" onPress={() => leave(() => router.dismissTo("/(tabs)/inventory"))} /></View>
            </View>
          </>
        ) : status.kind === "error" ? (
          <>
            <Text style={styles.sheetTitle}>Lookup failed</Text>
            <Text style={styles.sheetBody}>{status.message}</Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Button title="Retry" onPress={() => void lookup(status.code)} /></View>
              <View style={{ flex: 1 }}><Button title="Scan again" variant="secondary" onPress={scanAgain} /></View>
            </View>
          </>
        ) : (
          <>
            {showHelp && status.kind === "scanning" ? (
              <Text style={styles.sheetBody}>Having trouble? Move a little further back, tap the barcode to focus, turn on the light in dim areas, or zoom in for small codes.</Text>
            ) : null}
            <Pressable onPress={() => setManualOpen(true)} style={styles.manualLink} accessibilityRole="button">
              <Text style={styles.manualText}>Type barcode or SKU instead</Text>
            </Pressable>
          </>
        )}
      </View>

      <ManualEntry open={manualOpen} value={manualCode} onChange={setManualCode} onClose={() => setManualOpen(false)} onSubmit={submitManual} />
    </View>
  );
}

function Corner({ color, style }: { color: string; style: object }) {
  return <View style={[{ position: "absolute", width: 34, height: 34, borderColor: color }, style]} />;
}

function ControlButton({ label, active, onPress, accessibilityLabel }: { label: string; active?: boolean; onPress: () => void; accessibilityLabel: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.control, active && { backgroundColor: colors.accent }]} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ selected: !!active }} hitSlop={6}>
      <Text style={[styles.controlText, active && { color: colors.navy }]}>{label}</Text>
    </Pressable>
  );
}

function ManualEntry({ open, value, onChange, onClose, onSubmit }: { open: boolean; value: string; onChange: (v: string) => void; onClose: () => void; onSubmit: () => void }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={onClose} accessibilityLabel="Close" />
      <View style={{ backgroundColor: colors.cardSolid, padding: 20, gap: 12, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: colors.line }}>
        <LabelText style={s.title}>Enter code</LabelText>
        <Input
          style={[s.input, { fontFamily: "monospace", fontSize: 18 }]}
          value={value}
          onChangeText={onChange}
          placeholder="Barcode or SKU"
          autoFocus
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
          accessibilityLabel="Barcode or SKU"
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Button title="Cancel" variant="secondary" onPress={onClose} /></View>
          <View style={{ flex: 1 }}><Button title="Look up" onPress={onSubmit} disabled={!value.trim()} /></View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  instruction: { color: "#fff", fontSize: 16, fontWeight: "600", textAlign: "center" },
  hint: { color: "rgba(255,255,255,0.75)", fontSize: 13, marginTop: 6, textAlign: "center" },
  topBar: { position: "absolute", top: 16, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  control: { backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 22, minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)" },
  controlText: { color: "#fff", fontWeight: "600" },
  zoomGroup: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 20, paddingHorizontal: 6, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)" },
  zoomBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  zoomText: { color: "#fff", fontSize: 22, fontWeight: "600" },
  sheet: { position: "absolute", left: 12, right: 12, bottom: 16, backgroundColor: colors.cardSolid, borderRadius: 22, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  sheetTitle: { fontSize: 16, fontWeight: "700", color: colors.fg },
  sheetBody: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  row: { flexDirection: "row", gap: 10 },
  manualLink: { paddingVertical: 4, alignItems: "center" },
  manualText: { color: colors.accent, fontWeight: "600", fontSize: 15 },
});
