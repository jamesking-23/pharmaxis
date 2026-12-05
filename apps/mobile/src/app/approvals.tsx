import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, Text, View } from "react-native";
import { parseDbError } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, Empty, s } from "@/components/ui";
import { colors } from "@/lib/theme";
import { LabelText } from "@/components/info";

type Pending = { id: string; kind: "adjustment" | "po"; number: string; detail: string; requested_by: string | null };

/** Stock adjustments and purchase orders waiting for this user's decision (online only). */
export default function Approvals() {
  const { org, branch, branches, session, canAnywhere } = useSession();
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    const scope = branch ? [branch.id] : branches.map((b) => b.id);
    const [adj, po] = await Promise.all([
      canAnywhere("inventory.approve_adjustment") ? supabase.from("stock_adjustments").select("id, adjustment_number, notes, requested_by, stock_adjustment_lines(id)").eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval") : Promise.resolve({ data: [], error: null }),
      canAnywhere("purchasing.approve_po") ? supabase.from("purchase_orders").select("id, po_number, created_by, suppliers(name)").eq("org_id", org.id).in("branch_id", scope).eq("status", "pending_approval") : Promise.resolve({ data: [], error: null }),
    ]);
    setLoading(false);
    setError(adj.error || po.error ? "Approvals need a connection. Pull down to try again." : null);
    setPending([
      ...((adj.data ?? []) as { id: string; adjustment_number: string; notes: string | null; requested_by: string; stock_adjustment_lines: unknown[] }[]).map((a) => ({ id: a.id, kind: "adjustment" as const, number: a.adjustment_number, detail: `${a.stock_adjustment_lines.length} line(s)${a.notes ? ` · ${a.notes}` : ""}`, requested_by: a.requested_by })),
      ...((po.data ?? []) as { id: string; po_number: string; created_by: string; suppliers: { name: string } }[]).map((p) => ({ id: p.id, kind: "po" as const, number: p.po_number, detail: p.suppliers.name, requested_by: p.created_by })),
    ]);
  }, [org, branch, branches, canAnywhere]);
  useEffect(() => { void load(); }, [load]);
  const decide = async (p: Pending, approve: boolean) => {
    setBusy(p.id);
    const { error: e } = p.kind === "adjustment"
      ? await supabase.rpc("decide_stock_adjustment", { p_id: p.id, p_approve: approve, p_notes: "Decided on mobile" })
      : await supabase.rpc("decide_purchase_order", { p_id: p.id, p_approve: approve, p_notes: "Decided on mobile" });
    setBusy(null);
    if (e) Alert.alert("Not completed", parseDbError(e).message);
    await load();
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[colors.accent]} />}>
      <LabelText style={s.small}>Approvals require a connection and are checked on the server. You cannot approve your own request.</LabelText>
      {error ? <Banner text={error} /> : null}
      {pending.length === 0 && !loading ? <Card><Empty text="Nothing waiting for you" /></Card> : pending.map((p) => (
        <Card key={p.id} style={{ gap: 8 }}>
          <Text style={{ fontWeight: "600", color: colors.fg, fontSize: 16 }}>{p.kind === "po" ? "Purchase order" : "Stock adjustment"} {p.number}</Text>
          <Text style={s.small}>{p.detail}</Text>
          {p.requested_by === session?.user.id ? <LabelText style={s.small}>Your own request — another approver must decide.</LabelText> : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Reject" variant="secondary" onPress={() => decide(p, false)} loading={busy === p.id} /></View>
              <View style={{ flex: 1 }}><Button title="Approve" onPress={() => decide(p, true)} loading={busy === p.id} /></View>
            </View>
          )}
        </Card>
      ))}
    </ScrollView>
  );
}
