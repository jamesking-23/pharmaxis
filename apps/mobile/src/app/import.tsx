import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { packBreakdown, parseDbError, parseStockList, saveStockList, STOCK_TEMPLATE_HEADERS, type ImportClient } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Banner, Button, Card, FloatingError, s } from "@/components/ui";
import { Dropdown } from "@/components/pickers";
import { colors } from "@/lib/theme";

/** Import a stock list (CSV) on the phone: the same format and rules as the web import. */
export default function ImportScreen() {
  const { org, branches, branch, online, can, canAnywhere } = useSession();
  const stockBranches = branches.filter((b) => can("inventory.receive", b.id));
  const [branchId, setBranchId] = useState(branch?.id ?? stockBranches[0]?.id ?? "");
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string; errors: string[] } | null>(null);
  const parsed = useMemo(() => (csv ? parseStockList(csv) : null), [csv]);

  if (!canAnywhere("products.manage")) {
    return <View style={{ padding: 16 }}><Banner text="Your role cannot import products. Ask an administrator." /></View>;
  }

  const pick = async () => {
    setError(null); setResult(null);
    const r = await DocumentPicker.getDocumentAsync({ type: ["text/csv", "text/comma-separated-values", "application/csv", "application/vnd.ms-excel", "text/plain", "*/*"], copyToCacheDirectory: true, multiple: false });
    if (r.canceled || !r.assets?.[0]) return;
    const f = r.assets[0];
    const n = f.name.toLowerCase();
    if (/\.(xlsx|xlsm|xls|ods|numbers)$/.test(n)) return setError("That is a spreadsheet file, not CSV. In Excel or Google Sheets choose Save as / Download → CSV, then pick the .csv file.");
    if (n.endsWith(".pdf")) return setError("PDF files can't be imported. Save your list as CSV from Excel or Google Sheets.");
    if ((f.size ?? 0) > 2_000_000) return setError("File too large. Split it into files under 2 MB.");
    try {
      setCsv(await FileSystem.readAsStringAsync(f.uri));
      setFileName(f.name);
    } catch {
      setError("Could not read that file. Try saving it again as CSV.");
    }
  };

  const save = async () => {
    if (!org || !parsed) return;
    if (!online) return setError("You're offline. Importing needs a connection.");
    const needsStock = parsed.rows.some((r) => r.stock);
    if (needsStock && !branchId) return setError("Choose the branch the stock is at.");
    setBusy(true); setError(null);
    const r = await saveStockList(supabase as unknown as ImportClient, org.id, branchId || null, parsed.rows, (e) => parseDbError(e).message);
    setBusy(false);
    setResult({ ok: r.ok, message: r.message, errors: r.errors });
    if (r.ok) { setCsv(""); setFileName(""); }
  };

  const ready = !!parsed && parsed.rows.length > 0 && parsed.errors.length === 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        <Card>
          <Text style={{ color: colors.fg, fontSize: 17, fontWeight: "700" }}>Import a stock list</Text>
          <Text style={[s.small, { marginTop: 6 }]}>One row per product, saved as CSV from Excel or Google Sheets. Required: Product name, Price per unit and Category (new categories are created for you). Optional columns:</Text>
          <Text style={[s.small, { marginTop: 6 }]}>{STOCK_TEMPLATE_HEADERS.join(", ")}</Text>
          <Text style={[s.small, { marginTop: 6 }]}>The template can be downloaded on the web app under Inventory → Import.</Text>
        </Card>
        {!online ? <Banner text="You're offline. You can preview a file, but importing needs a connection." /> : null}
        <Button title={fileName ? `File: ${fileName} (choose another)` : "Choose CSV file"} variant="secondary" onPress={() => void pick()} />
        {stockBranches.length > 1 ? <Dropdown label="Stock is at" value={branchId} options={stockBranches.map((b) => ({ value: b.id, label: b.name }))} onChange={setBranchId} /> : null}
        {parsed && parsed.errors.length > 0 ? (
          <Card style={{ borderColor: colors.danger, borderWidth: 1 }}>
            <Text style={{ color: colors.danger, fontWeight: "700" }}>{parsed.errors.length} row(s) need fixing</Text>
            {parsed.errors.slice(0, 30).map((e) => <Text key={e} style={[s.small, { marginTop: 4 }]}>• {e}</Text>)}
          </Card>
        ) : null}
        {parsed && parsed.rows.length > 0 ? (
          <Card>
            <Text style={{ color: colors.fg, fontWeight: "700", marginBottom: 6 }}>{parsed.rows.length} product(s) found</Text>
            {parsed.rows.slice(0, 40).map((r) => (
              <View key={r.line} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.outline }}>
                <Text style={{ color: colors.fg, fontWeight: "600" }}>{r.name}{r.strength ? ` ${r.strength}` : ""}</Text>
                <Text style={s.small}>{r.category} · {r.selling_price.toLocaleString()} per {r.base_unit}{r.stock ? ` · stock ${packBreakdown(r.stock.qty_base, r.units, r.base_unit)}` : ""}</Text>
              </View>
            ))}
            {parsed.rows.length > 40 ? <Text style={[s.small, { marginTop: 6 }]}>…and {parsed.rows.length - 40} more.</Text> : null}
          </Card>
        ) : null}
        {result ? (
          <Card style={{ borderColor: result.ok ? colors.accent : colors.danger, borderWidth: 1 }}>
            <Text style={{ color: result.ok ? colors.fg : colors.danger, fontWeight: "700" }}>{result.message}</Text>
            {result.errors.map((e) => <Text key={e} style={[s.small, { marginTop: 4 }]}>• {e}</Text>)}
            {result.ok ? <View style={{ marginTop: 10 }}><Button title="Back to inventory" variant="secondary" onPress={() => router.back()} /></View> : null}
          </Card>
        ) : null}
        <Button title={`Import ${parsed?.rows.length ?? 0} product(s)`} onPress={() => void save()} loading={busy} disabled={!ready || !online} />
      </ScrollView>
      <FloatingError text={error} onClose={() => setError(null)} />
    </View>
  );
}
