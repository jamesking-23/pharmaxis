import { useCallback, useEffect, useMemo, useState } from "react";
import { useStable } from "@/lib/use-stable";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { businessDate, formatMoney, parseDbError, simpleProfitAndLossRows } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Card, Empty, s } from "@/components/ui";
import { DateField, Dropdown } from "@/components/pickers";
import { colors, spacing } from "@/lib/theme";
import { LabelText } from "@/components/info";

type ReportKey = "sales" | "valuation" | "expiry" | "low_stock" | "profit" | "trial_balance" | "staff";
type Report = { key: ReportKey; title: string; detail: string; permission: "reports.view" | "inventory.view" | "inventory.view_costs" | "finance.view"; sensitive?: boolean };
type Column = [string, string];
const reports: Report[] = [
  { key: "sales", title: "Sales performance", detail: "Products sold per day, with net sales and refunds", permission: "reports.view" },
  { key: "valuation", title: "Inventory valuation", detail: "Stock value, sellable and restricted quantity", permission: "inventory.view_costs", sensitive: true },
  { key: "expiry", title: "Expiry register", detail: "Batches expiring soon and expired stock", permission: "inventory.view" },
  { key: "low_stock", title: "Low stock", detail: "Reorder levels and days of cover", permission: "inventory.view" },
  { key: "profit", title: "Profit & loss", detail: "Total sold, any losses, and the profit", permission: "finance.view" },
  { key: "trial_balance", title: "Trial balance", detail: "Debits, credits and balances through a date", permission: "finance.view" },
  { key: "staff", title: "Staff activity", detail: "Products sold, approvals, refunds and cash variance", permission: "reports.view" },
];
// Counts and quantities are plain numbers; every other number in these reports is money.
const COUNT_KEYS = new Set(["items", "items_sold", "transactions", "quantity", "sales_count", "refunds_count", "qty_sellable", "qty_restricted", "qty_on_hand", "reorder_level", "days_of_cover", "days_to_expiry"]);
function cell(value: unknown, currency: string, key = "") { if (typeof value === "number") return COUNT_KEYS.has(key) ? value.toLocaleString("en-UG") : formatMoney(value, currency); if (value == null) return "—"; return String(value).replace(/_/g, " "); }

export default function Reports() {
  const { org, branch, branches, can, canAnywhere } = useSession();
  const [report, setReport] = useState<ReportKey>("sales");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = businessDate(new Date(), org?.timezone);
  useEffect(() => { if (!to) { setTo(today); const d = new Date(`${today}T00:00:00`); d.setDate(d.getDate() - 29); setFrom(businessDate(d, org?.timezone)); } }, [today, to, org?.timezone]);
  const allowedBranches = useStable((branch ? [branch.id] : branches.map((b) => b.id)).filter((id) => can(report === "profit" || report === "trial_balance" ? "finance.view" : report === "valuation" ? "inventory.view_costs" : report === "sales" || report === "staff" ? "reports.view" : "inventory.view", id)));
  const options = useMemo(() => reports.filter((item) => canAnywhere(item.permission) && (item.key !== "trial_balance" || can("finance.view", null)) && (item.key !== "staff" || canAnywhere("staff.view"))), [canAnywhere, can]);
  const load = useCallback(async () => {
    if (!org) return;
    const config = reports.find((item) => item.key === report)!;
    const hasPerm = canAnywhere(config.permission) && (report !== "trial_balance" || can("finance.view", null)) && (report !== "staff" || canAnywhere("staff.view"));
    if (!hasPerm) { setRows([]); setError("Your role does not have access to this report."); return; }
    if (!allowedBranches.length && report !== "trial_balance") { setRows([]); setError("No permitted branches in this report scope."); return; }
    setLoading(true); setError(null);
    let result: { data: unknown; error: unknown };
    const b = (branch?.id ?? null) as string;
    if (report === "sales") result = await supabase.rpc("report_sales", { p_org: org.id, p_branch: b, p_from: from || today, p_to: to || today, p_group: "day" });
    else if (report === "valuation") result = await supabase.rpc("report_inventory_valuation", { p_org: org.id, p_branch: b });
    else if (report === "expiry") result = await supabase.rpc("report_expiry", { p_org: org.id, p_branch: b, p_days: 30 });
    else if (report === "low_stock") result = await supabase.rpc("report_low_stock", { p_org: org.id, p_branch: b });
    else if (report === "profit") result = await supabase.rpc("report_profit_and_loss", { p_org: org.id, p_branch: b, p_from: from || today, p_to: to || today });
    else if (report === "trial_balance") result = await supabase.rpc("report_trial_balance", { p_org: org.id, p_as_of: to || today });
    else result = await supabase.rpc("report_staff_activity", { p_org: org.id, p_branch: b, p_from: from || today, p_to: to || today });
    const e = result.error as { message?: string } | null;
    if (e) setError(parseDbError(e).message);
    else if (report === "profit") setRows(simpleProfitAndLossRows((result.data ?? []) as Parameters<typeof simpleProfitAndLossRows>[0]));
    else setRows((result.data ?? []) as Record<string, unknown>[]);
    setLoading(false);
  }, [org, report, branch?.id, allowedBranches.join(":"), from, to, today, can, canAnywhere]);
  useEffect(() => { if (from && to) void load(); }, [load, from, to]);
  const selected = reports.find((item) => item.key === report)!;
  const columns: Column[] = report === "sales" ? [["group_label", "Period"], ["items", "Products sold"], ["net_sales", "Net sales"], ["refunds", "Refunds"], ["gross_profit", "Gross profit"]] : report === "valuation" ? [["product_name", "Product"], ["branch_name", "Branch"], ["qty_sellable", "Sellable"], ["qty_restricted", "Restricted"], ["stock_value", "Stock value"]] : report === "expiry" ? [["product_name", "Product"], ["batch_number", "Batch"], ["expiry_date", "Expiry"], ["days_to_expiry", "Days"], ["qty_on_hand", "On hand"]] : report === "low_stock" ? [["product_name", "Product"], ["branch_name", "Branch"], ["qty_sellable", "Sellable"], ["reorder_level", "Reorder at"], ["days_of_cover", "Days cover"]] : report === "profit" ? [["item", "Item"], ["amount", "Amount"]] : report === "trial_balance" ? [["account_code", "Account"], ["account_name", "Name"], ["debit", "Debit"], ["credit", "Credit"], ["balance", "Balance"]] : [["full_name", "Staff member"], ["items_sold", "Products sold"], ["sales_total", "Value sold"], ["refunds_count", "Refunds"], ["cash_variance", "Cash variance"]];
  const allPermitted = allowedBranches.length > 0 && branches.every((b) => allowedBranches.includes(b.id));
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 88 }}>
    <LabelText style={s.title}>Reports</LabelText><Text style={s.small}>Live reports from existing PharmAxis report RPCs · {branch?.name ?? (allPermitted ? "All branches" : "Permitted branches")}</Text>
    <Dropdown label="Report" value={report} options={options.map((o) => ({ value: o.key, label: o.title, detail: o.detail }))} onChange={setReport} style={{ paddingVertical: 10 }} />
    <Card style={{ marginBottom: 10 }}><Text style={s.sectionTitle}>{selected.title}</Text><Text style={s.small}>{selected.detail}</Text>{["sales", "profit", "staff"].includes(report) ? <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}><DateField label="From" value={from} onChange={setFrom} maximumDate={new Date(`${to || today}T00:00:00`)} accessibilityLabel="Report from date" style={{ flex: 1 }}/><DateField label="To" value={to} onChange={setTo} maximumDate={new Date()} accessibilityLabel="Report to date" style={{ flex: 1 }}/></View> : null}</Card>
    {error ? <Banner text={error} tone="danger"/> : null}
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}><Text style={s.muted}>{rows.length} rows</Text>{loading ? <ActivityIndicator color={colors.accent}/> : null}</View>
    <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>{rows.length ? rows.map((row, index) => <Card key={String(row.group_key ?? row.product_id ?? row.batch_id ?? row.account_code ?? row.item ?? row.user_id ?? index)} style={{ paddingVertical: 12 }}>{columns.map(([key, title]) => row[key] != null ? <View key={key} style={[s.row, { paddingVertical: 7 }]}><Text style={[s.muted, { flex: 1 }]}>{title}</Text><Text style={{ color: colors.fg, flex: 1.2, textAlign: "right", fontWeight: key.includes("sales") || key.includes("value") || key === "amount" ? "700" : "500" }}>{cell(row[key], org?.currency_code ?? "UGX", key)}</Text></View> : null)}</Card>) : <Card><Empty text={loading ? "Loading report…" : error ? "This report could not be loaded." : "No rows for this selection."}/></Card>}</ScrollView>
  </View>;
}
