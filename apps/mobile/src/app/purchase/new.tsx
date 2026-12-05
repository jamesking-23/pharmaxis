import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { formatMoney, parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, s } from "@/components/ui";
import { DateField } from "@/components/pickers";
import { colors, spacing } from "@/lib/theme";
import { Input, LabelText } from "@/components/info";

type Supplier = { id: string; name: string };
type Product = { id: string; name: string; sku: string; base_unit: string };
type Line = Product & { qty_ordered: number; unit_cost_estimate: number };

export default function PurchaseOrderForm() {
  const { id, reorder } = useLocalSearchParams<{ id?: string; reorder?: string }>();
  const { org, branch, branches, can } = useSession();
  const allowedBranches = useMemo(() => branches.filter((b) => can("purchasing.create_po", b.id)), [branches, can]);
  const [branchId, setBranchId] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState<string | null>(null);
  const currency = org?.currency_code ?? "UGX";

  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true); setError(null);
    const [{ data: sup, error: supplierError }, { data: prod, error: productError }] = await Promise.all([
      supabase.from("suppliers").select("id, name").eq("org_id", org.id).eq("status", "active").order("name").limit(300),
      supabase.from("products").select("id, name, sku, base_unit").eq("org_id", org.id).eq("status", "active").order("name").limit(500),
    ]);
    if (supplierError || productError) setError(parseDbError(supplierError ?? productError).message);
    setSuppliers((sup ?? []) as Supplier[]); setProducts((prod ?? []) as Product[]);
    if (id) {
      const { data, error: orderError } = await supabase.from("purchase_orders").select("id, po_number, branch_id, supplier_id, expected_date, notes, status, purchase_order_lines(product_id, qty_ordered, unit_cost_estimate, products(id, name, sku, base_unit))").eq("id", id).maybeSingle();
      if (orderError) setError(orderError.message);
      else if (!data || data.status !== "draft") setError("Only an accessible draft purchase order can be edited.");
      else {
        setPoNumber(data.po_number); setBranchId(data.branch_id); setSupplierId(data.supplier_id); setExpectedDate(data.expected_date ?? ""); setNotes(data.notes ?? "");
        setLines((data.purchase_order_lines ?? []).map((row) => ({ ...(row.products as unknown as Product), qty_ordered: row.qty_ordered, unit_cost_estimate: Number(row.unit_cost_estimate) })));
      }
    } else {
      const target = branch && allowedBranches.some((b) => b.id === branch.id) ? branch.id : allowedBranches[0]?.id ?? "";
      setBranchId((current) => current || target);
      // Prefill from reorder suggestions: everything at or below its reorder level.
      if (reorder === "1" && target) {
        const { data: sug } = await supabase.rpc("reorder_suggestions", { p_org: org.id, p_branch: target });
        const rows = (sug ?? []) as { product_id: string; name: string; sku: string; base_unit: string; suggested_qty: number; supplier_id: string | null }[];
        const supplierCounts = new Map<string, number>();
        rows.forEach((r) => r.supplier_id && supplierCounts.set(r.supplier_id, (supplierCounts.get(r.supplier_id) ?? 0) + 1));
        const top = [...supplierCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (top) setSupplierId((cur) => cur || top);
        setLines((cur) => cur.length ? cur : rows.map((r) => ({ id: r.product_id, name: r.name, sku: r.sku, base_unit: r.base_unit, qty_ordered: r.suggested_qty, unit_cost_estimate: 0 })));
      }
    }
    setLoading(false);
  }, [org, id, branch, allowedBranches, reorder]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => { const q = query.trim().toLowerCase(); return products.filter((p) => !q || `${p.name} ${p.sku}`.toLowerCase().includes(q)).slice(0, 8); }, [products, query]);
  const total = lines.reduce((sum, line) => sum + line.qty_ordered * line.unit_cost_estimate, 0);
  const add = (p: Product) => { setLines((all) => all.some((l) => l.id === p.id) ? all : [...all, { ...p, qty_ordered: 1, unit_cost_estimate: 0 }]); setQuery(""); };
  const save = async (submit: boolean) => {
    if (!branchId || !supplierId || !lines.length || lines.some((l) => !Number.isInteger(l.qty_ordered) || l.qty_ordered <= 0 || !Number.isFinite(l.unit_cost_estimate) || l.unit_cost_estimate < 0)) { Alert.alert("Complete the order", "Choose a permitted branch, supplier, and at least one line with a positive whole quantity and non-negative cost estimate."); return; }
    setBusy(true); setError(null);
    const { data, error: saveError } = await supabase.rpc("save_purchase_order", { p_id: id ?? null, p_branch: branchId, p_supplier: supplierId, p_expected_date: expectedDate || null, p_notes: notes || null, p_lines: lines.map((l) => ({ product_id: l.id, qty_ordered: l.qty_ordered, unit_cost_estimate: l.unit_cost_estimate })) });
    if (saveError || !data) { setBusy(false); setError(parseDbError(saveError ?? new Error("No order ID returned by server.")).message); return; }
    if (submit) {
      const { error: submitError } = await supabase.rpc("submit_purchase_order", { p_id: data });
      if (submitError) { setBusy(false); setError(`Draft saved, but submission failed: ${parseDbError(submitError).message}`); return; }
    }
    setBusy(false); router.replace(`/purchase/${data}`);
  };

  if (loading) return <View style={{ flex: 1, justifyContent: "center", padding: spacing.screen }}><Empty text="Loading suppliers and catalogue…"/></View>;
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.screen, paddingBottom: 38, gap: 12 }}>
    <Text style={s.title}>{poNumber ? `Edit ${poNumber}` : "New purchase order"}</Text>
    {error ? <Banner text={error} tone="danger"/> : null}
    {!allowedBranches.length ? <Banner text="Your role cannot create purchase orders at any accessible branch." tone="warning"/> : null}
    <Card><LabelText style={s.sectionTitle}>Order details</LabelText><LabelText style={[s.small, { marginTop: 12 }]}>Deliver to branch</LabelText>{allowedBranches.map((b) => <Pressable key={b.id} disabled={!!id} onPress={() => setBranchId(b.id)} style={s.row}><Text style={{ color: colors.fg }}>{b.name}</Text>{branchId === b.id ? <Icon name="check" color={colors.accent} size={20} /> : <Text style={{ color: colors.muted }}>Select</Text>}</Pressable>)}<LabelText style={[s.small, { marginTop: 10 }]}>Supplier</LabelText>{suppliers.map((item) => <Pressable key={item.id} onPress={() => setSupplierId(item.id)} style={s.row}><Text style={{ color: colors.fg }}>{item.name}</Text>{supplierId === item.id ? <Icon name="check" color={colors.accent} size={20} /> : <Text style={{ color: colors.muted }}>Select</Text>}</Pressable>)}<DateField value={expectedDate} onChange={setExpectedDate} minimumDate={new Date()} placeholder="Expected delivery date · tap to choose" clearable accessibilityLabel="Expected delivery date" style={{ marginTop: 12 }}/><Input style={[s.input, { marginTop: 8, height: 78 }]} placeholder="Notes for approver / supplier" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} multiline/></Card>
    <Card><LabelText style={s.sectionTitle}>Add products</LabelText><Input style={[s.input, { marginTop: 10 }]} placeholder="Search product or SKU" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery}/>{query ? filtered.map((p) => <Pressable key={p.id} onPress={() => add(p)} style={s.row}><View><Text style={{ color: colors.fg, fontWeight: "600" }}>{p.name}</Text><Text style={s.small}>{p.sku} · {p.base_unit}</Text></View><Icon name="plus" color={colors.accent} size={20} /></Pressable>) : null}{lines.map((line) => <View key={line.id} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 8 }}><View style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{line.name}</Text><Text style={s.small}>{line.sku} · base unit {line.base_unit}</Text></View><Pressable onPress={() => setLines((all) => all.filter((x) => x.id !== line.id))}><Text style={{ color: colors.danger }}>Remove</Text></Pressable></View><View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Text style={s.small}>Quantity ({line.base_unit})</Text><Input style={s.input} accessibilityLabel={`${line.name} quantity`} placeholder="Quantity" keyboardType="number-pad" value={String(line.qty_ordered)} onChangeText={(v) => setLines((all) => all.map((x) => x.id === line.id ? { ...x, qty_ordered: Number(v) } : x))}/></View><View style={{ flex: 1 }}><Text style={s.small}>Cost per {line.base_unit}</Text><Input style={s.input} accessibilityLabel={`${line.name} estimated unit cost`} placeholder="Est. cost / unit" keyboardType="decimal-pad" value={String(line.unit_cost_estimate)} onChangeText={(v) => setLines((all) => all.map((x) => x.id === line.id ? { ...x, unit_cost_estimate: Number(v) } : x))}/></View></View><Text style={s.small}>Line estimate · {formatMoney(line.qty_ordered * line.unit_cost_estimate, currency)}</Text></View>)}{!lines.length ? <Empty text="Search the catalogue to add order lines."/> : <Text style={{ color: colors.fg, fontWeight: "800", marginTop: 10 }}>Estimated total · {formatMoney(total, currency)}</Text>}</Card>
    <View style={{ gap: 8 }}><Button title="Save draft" variant="secondary" loading={busy} disabled={!allowedBranches.length || !lines.length} onPress={() => void save(false)}/><Button title="Submit for approval" loading={busy} disabled={!allowedBranches.length || !lines.length} onPress={() => void save(true)}/></View>
  </ScrollView>;
}
