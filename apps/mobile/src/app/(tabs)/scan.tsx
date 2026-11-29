import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, s } from "@/components/ui";

export default function Scan() {
  const { org } = useSession();
  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Only one camera preview may be active: mount it only while this tab is focused.
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const onScan = async (r: BarcodeScanningResult) => {
    if (busy || !org) return;
    setBusy(true);
    const { data, error } = await supabase.from("product_barcodes").select("product_id").eq("org_id", org.id).eq("barcode", r.data).maybeSingle();
    if (error) setMessage("Could not look up the barcode. Check your connection.");
    else if (!data) setMessage(`No product has barcode ${r.data}.`);
    else router.push(`/product/${data.product_id}`);
    setTimeout(() => setBusy(false), 1500);
  };
  if (!permission) return <View />;
  if (!permission.granted) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 12 }}>
        <Text style={s.title}>Camera access needed</Text>
        <Text style={s.muted}>PharmAxis uses the camera only to read product barcodes.</Text>
        <Button title="Allow camera" onPress={requestPermission} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      {focused ? (
        <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr", "datamatrix"] }} onBarcodeScanned={busy ? undefined : onScan} />
      ) : null}
      <View style={{ position: "absolute", left: 16, right: 16, bottom: 24 }}>
        {message ? <Banner text={message} tone="info" /> : <Banner text="Point the camera at a product barcode" tone="info" />}
      </View>
    </View>
  );
}
