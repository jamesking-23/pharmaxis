import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import { router, useLocalSearchParams } from "expo-router";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, Pill, s, FloatingError } from "@/components/ui";
import { colors, spacing, fmtDate } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Item = { id: string; prescribed_text: string; strength: string | null; dosage_instructions: string; duration: string | null; qty_prescribed: number; qty_dispensed: number; product_id: string | null; products: { name: string; sku: string } | null };
type Rx = { id: string; branch_id: string; prescription_number: string; prescription_date: string; prescriber_name: string; prescriber_registration_no: string | null; prescriber_facility: string | null; status: string; notes: string | null; verification_notes: string | null; customers: { id: string; full_name: string; phone: string | null } | null; prescription_items: Item[] };
type Product = { id: string; name: string; sku: string; strength: string | null };

export default function PrescriptionDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { org, can, canAnywhere } = useSession();
  const [rx, setRx] = useState<Rx | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [mapItemId, setMapItemId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [verificationNotes, setVerificationNotes] = useState("");
  const [closeReason, setCloseReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.from("prescriptions").select("id, branch_id, prescription_number, prescription_date, prescriber_name, prescriber_registration_no, prescriber_facility, status, notes, verification_notes, customers(id, full_name, phone), prescription_items(id, prescribed_text, strength, dosage_instructions, duration, qty_prescribed, qty_dispensed, product_id, products(name, sku))").eq("id", id).single();
    if (e) { setError(parseDbError(e).message); setRx(null); } else if (!can("patients.view", data.branch_id)) { setError("Your role cannot view patient records at this branch."); setRx(null); } else setRx(data as unknown as Rx);
    setLoading(false);
  }, [id, can]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!org || !rx || !mapItemId || !canAnywhere("inventory.view")) return;
    const timer = setTimeout(async () => {
      let q = supabase.from("products").select("id, name, sku, strength").eq("org_id", org.id).eq("status", "active").order("name").limit(80);
      const value = query.trim().replace(/[,()*:%\\"']/g, " "); if (value) q = q.or(`name.ilike.%${value}%,sku.ilike.%${value}%,generic_name.ilike.%${value}%`);
      const { data } = await q; setProducts((data ?? []) as Product[]);
    }, 180);
    return () => clearTimeout(timer);
  }, [org, rx, mapItemId, query, canAnywhere]);
  const act = async (action: "verify" | "close" | "cancel") => {
    if (!rx) return;
    if (action === "verify" && !can("prescriptions.verify", rx.branch_id)) { Alert.alert("Permission required", "Your role cannot verify prescriptions at this branch."); return; }
    if (action !== "verify" && !can("prescriptions.manage", rx.branch_id)) { Alert.alert("Permission required", "Your role cannot close prescriptions at this branch."); return; }
    if (action !== "verify" && !closeReason.trim()) { setError("Enter a reason to close or cancel this prescription."); return; }
    setBusy(true); setError(null);
    const result = action === "verify" ? await supabase.rpc("verify_prescription", { p_id: rx.id, p_notes: verificationNotes.trim() || undefined }) : await supabase.rpc("close_prescription", { p_id: rx.id, p_cancel: action === "cancel", p_reason: closeReason.trim() });
    setBusy(false);
    if (result.error) { setError(parseDbError(result.error).message); return; }
    await load();
  };
  const mapProduct = async (product: Product) => {
    if (!rx || !mapItemId) return;
    setBusy(true); const { error: e } = await supabase.rpc("map_prescription_item", { p_item: mapItemId, p_product: product.id }); setBusy(false);
    if (e) setError(parseDbError(e).message); else { setMapItemId(null); setQuery(""); await load(); }
  };
  const canManage = rx ? can("prescriptions.manage", rx.branch_id) : false;
  const canVerify = rx ? can("prescriptions.verify", rx.branch_id) : false;
  return <ScrollView contentContainerStyle={{ padding: spacing.screen, paddingBottom: 40, gap: 12 }}>
    {error ? <Banner text={error} tone="danger"/> : null}
    {loading && !rx ? <Card><Empty text="Loading prescription…"/></Card> : rx ? <>
      <Card><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Text style={s.title}>{rx.prescription_number}</Text><Pill tone={rx.status === "verified" || rx.status === "dispensed" ? "success" : rx.status === "received" ? "warning" : "neutral"}>{rx.status.replace(/_/g, " ")}</Pill></View><Pressable accessibilityRole="button" onPress={() => router.push(`/customer/${rx.customers?.id}`)}><Text style={{ color: colors.accent, fontWeight: "700", marginTop: 10 }}>{rx.customers?.full_name ?? "Patient record"} {rx.customers?.phone ? `· ${rx.customers.phone}` : "›"}</Text></Pressable><Text style={s.small}>{rx.prescriber_name}{rx.prescriber_registration_no ? ` · ${rx.prescriber_registration_no}` : ""}{rx.prescriber_facility ? ` · ${rx.prescriber_facility}` : ""}</Text><Text style={s.small}>Written {fmtDate(rx.prescription_date)}</Text>{rx.notes ? <Text style={s.small}>Notes · {rx.notes}</Text> : null}{rx.verification_notes ? <Text style={s.small}>Verification notes · {rx.verification_notes}</Text> : null}</Card>
      <Card><View style={s.row}><LabelText style={s.sectionTitle}>Prescribed items</LabelText><Text style={s.small}>{rx.prescription_items.reduce((a, i) => a + i.qty_dispensed, 0)} / {rx.prescription_items.reduce((a, i) => a + i.qty_prescribed, 0)} dispensed</Text></View>{rx.prescription_items.map((item) => <View key={item.id} style={[s.row, { alignItems: "flex-start", gap: 10 }]}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.products?.name ?? item.prescribed_text}{item.strength ? ` · ${item.strength}` : ""}</Text><Text style={s.small}>{item.dosage_instructions}{item.duration ? ` · ${item.duration}` : ""}</Text><Text style={s.small}>{item.qty_dispensed}/{item.qty_prescribed} units dispensed{item.products ? ` · ${item.products.sku}` : " · Not linked to catalogue"}</Text></View>{!item.product_id && canManage ? <Pressable onPress={() => { setMapItemId(item.id); setQuery(""); }}><Text style={{ color: colors.accent, padding: 8 }}>Link product</Text></Pressable> : null}</View>)}</Card>
      {rx.status === "received" && canVerify ? <Card><LabelText style={s.sectionTitle}>Verification</LabelText><LabelText style={s.small}>Every item must be linked to a catalogue product before the server will verify it.</LabelText><Input style={[s.input, { marginTop: 10 }]} placeholder="Verification notes (optional)" placeholderTextColor={colors.muted} value={verificationNotes} onChangeText={setVerificationNotes}/><View style={{ marginTop: 10 }}><Button title="Verify prescription" onPress={() => void act("verify")} loading={busy} disabled={rx.prescription_items.some((item) => !item.product_id)}/></View></Card> : null}
      {["verified", "partially_dispensed"].includes(rx.status) ? <Card><LabelText style={s.sectionTitle}>Dispensing</LabelText><LabelText style={s.small}>Dispense against this verified prescription from the Point of Sale. The server records quantities and batches.</LabelText><View style={{ marginTop: 10 }}><Button title="Open POS" onPress={() => router.dismissTo("/(tabs)/pos")}/></View></Card> : null}
      {canManage && !["closed", "cancelled"].includes(rx.status) ? <Card><LabelText style={s.sectionTitle}>Close prescription</LabelText><Input style={[s.input, { marginTop: 10 }]} placeholder="Reason required" placeholderTextColor={colors.muted} value={closeReason} onChangeText={setCloseReason}/><View style={{ gap: 8, marginTop: 10 }}><Button title="Close record" variant="secondary" onPress={() => void act("close")} loading={busy}/>{rx.status !== "partially_dispensed" && rx.status !== "dispensed" ? <Button title="Cancel prescription" variant="danger" onPress={() => void act("cancel")} loading={busy}/> : null}</View></Card> : null}
    </> : <Card><Empty text="Prescription not found or inaccessible."/></Card>}
    <Modal visible={!!mapItemId} transparent animationType="slide" onRequestClose={() => setMapItemId(null)}><View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.65)" }}><View style={{ maxHeight: "80%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 10 }}><LabelText style={s.title}>Link to catalogue product</LabelText><Input style={s.input} placeholder="Search product, generic or SKU" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}/><ScrollView keyboardShouldPersistTaps="handled">{products.map((product) => <Pressable key={product.id} onPress={() => void mapProduct(product)} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{product.name}</Text><Text style={s.small}>{product.sku}{product.strength ? ` · ${product.strength}` : ""}</Text></View></Pressable>)}</ScrollView><Button title="Done" variant="secondary" onPress={() => setMapItemId(null)}/></View></View><FloatingError text={error} onClose={() => setError(null)} /></Modal>
  </ScrollView>;
}
