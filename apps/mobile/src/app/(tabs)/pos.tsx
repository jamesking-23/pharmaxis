import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Platform, Pressable, ScrollView, Share, Text, View } from "react-native";
import { Modal } from "@/components/keyboard-modal";
import * as Print from "expo-print";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { allocateOffline, packBreakdown, businessDate, computeCart, formatMoney, formatOfflineReceiptNumber, parseDbError, validatePayments } from "@pharmaxis/core";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { cacheGet, cachePut, fetchCached } from "@/lib/cache";
import { listQueuedSales, nextReceiptSequence, removeQueuedSale, saveQueuedSale, type QueuedSale } from "@/lib/pos-sync";
import { Banner, Button, Card, Empty, Pill, s } from "@/components/ui";
import { Icon } from "@/components/icons";
import { colors, spacing, fmtDate, fmtDateTime } from "@/lib/theme";
import { getSellableFefoBatches, resolveScannedProduct } from "@/lib/pos-workflow";
import { tap } from "@/lib/feedback";
import { setUpdateHold } from "@/lib/updates";
import { Input, LabelText } from "@/components/info";

type Product = { id: string; sku: string; name: string; generic_name: string | null; strength: string | null; base_unit: string; selling_price: number; min_price?: number | null; prescription_class: string; tax_rate_pct: number | null; tax_inclusive: boolean | null; status: string };
type Batch = { id: string; product_id: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; status: "available" | "quarantined" | "recalled" | "damaged" | "disposed"; received_at: string | null };
type Unit = { id: string; product_id: string; name: string; factor: number; selling_price: number; is_default_sale_unit: boolean };
type Method = { id: string; code: string; name: string; kind: "cash" | "mobile_money" | "bank_transfer" | "card" | "credit" | "other"; requires_reference: boolean };
type Snapshot = { generated_at: string; products: Product[]; units: Unit[]; batches: Batch[]; barcodes: { barcode: string; product_id: string; unit_id: string | null }[]; payment_methods: Method[]; settings: { min_days_to_expiry_for_sale?: number; max_discount_pct?: number; offline_allocation_pct?: number; enforce_prescription_link?: boolean; allow_credit_sales?: boolean; receipt_header?: string | null; receipt_footer?: string | null; receipt_slogan?: string | null } };
type Line = { key: string; product: Product; unitId: string | null; unitName: string; factor: number; unitPrice: number; quantity: number; discount: number; prescriptionItemId: string | null; prescriptionLabel: string | null };
type ReceiptLine = { name: string; quantity: number; unit: string; price: number; discount: number; total: number };
type Customer = { id: string; full_name: string; phone: string | null; allow_credit: boolean };
type PaymentDraft = { method: Method; amount: number; tendered: number; reference: string };
type SaleRequest = QueuedSale;
type Device = { id: string; code: string; name: string; offline_allocation_pct: number };
type CashSession = { id: string; session_number: string; opening_float?: number; auto_opened?: boolean };
type Receipt = { number: string; total: number; lines: ReceiptLine[]; method: string; status: string };
type RecentSale = { id: string; sale_number: string; total: number; sold_at: string };

function uuid() { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); }
function esc(value: string) { return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]!); }

export default function Pos() {
  const { org, branch, can, session } = useSession();
  const { barcode, unitId, scanId } = useLocalSearchParams<{ barcode?: string; unitId?: string; scanId?: string }>();
  // Each scan is handled once: the effect below re-runs whenever the cart changes, before the params clear.
  const handledScan = useRef<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [snapshotLive, setSnapshotLive] = useState(false);
  const [snapshotFetchedAt, setSnapshotFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [paymentLines, setPaymentLines] = useState<PaymentDraft[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerModal, setCustomerModal] = useState(false);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [rxProduct, setRxProduct] = useState<Product | null>(null);
  const [unitProduct, setUnitProduct] = useState<Product | null>(null);
  const [rxRows, setRxRows] = useState<{ id: string; qty_prescribed: number; qty_dispensed: number; dosage_instructions: string; prescriptions: { prescription_number: string; prescriber_name: string; prescription_date: string; customers: Customer } }[]>([]);
  const [discountProduct, setDiscountProduct] = useState<string | null>(null);
  const [discountDraft, setDiscountDraft] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryRequest, setRetryRequest] = useState<SaleRequest | null>(null);
  const [queued, setQueued] = useState<QueuedSale[]>([]);
  const [recentSales, setRecentSales] = useState<RecentSale[]>([]);
  const [device, setDevice] = useState<Device | null>(null);
  const [cashSession, setCashSession] = useState<CashSession | null>(null);
  const [sessionModal, setSessionModal] = useState(false);
  const [floatMode, setFloatMode] = useState(false);
  const closedThisVisit = useRef(false);
  const [sessionAmount, setSessionAmount] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");
  const [deviceModal, setDeviceModal] = useState(false);
  const [deviceName, setDeviceName] = useState("Android counter");
  const [syncBusy, setSyncBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const previousBranch = useRef(branch?.id ?? null);
  const currency = org?.currency_code ?? "UGX";
  const load = useCallback(async () => {
    if (!branch) { setSnapshot(null); return; }
    if (!can("sales.create", branch.id)) { setSnapshot(null); setSnapshotLive(false); setError("Your role does not have sales access at this branch."); return; }
    setLoading(true); setError(null);
    try {
      const res = await fetchCached(`pos-snapshot:${org?.id}:${branch.id}`, async () => {
        const { data, error: e } = await supabase.rpc("get_pos_snapshot", { p_branch: branch.id });
        if (e) throw e;
        return data as unknown as Snapshot;
      });
      const d = res.value; setSnapshot(d); setSnapshotLive(res.live); setSnapshotFetchedAt(res.fetchedAt);
      setMethodId((current) => d.payment_methods.some((method) => method.id === current && method.kind !== "credit") ? current : d.payment_methods.find((method) => method.kind !== "credit")?.id || "");
      if (!res.live) setError(null);
    } catch (e) { setError(parseDbError(e).message); setSnapshot(null); setSnapshotLive(false); }
    const [storedDevice, storedSession, sales] = await Promise.all([cacheGet<Device>(`pos-device:${org?.id}:${branch.id}`), cacheGet<CashSession | null>(`pos-session:${org?.id}:${branch.id}:${session?.user.id}`), org ? listQueuedSales(org.id) : Promise.resolve([])]);
    setDevice(storedDevice?.value ?? null); setCashSession(storedSession?.value ?? null); setQueued(sales);
    const uncertain = sales.find((sale) => sale.branchId === branch.id && sale.userId === session?.user.id && sale.status === "attempting");
    setRetryRequest(uncertain ?? null);
    setLoading(false);
  }, [branch, org, session?.user.id, can]);
  // Reload products and stock every time the Sell tab is opened, so new products and recent sales show at once.
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    if (!org || !branch || !can("sales.view", branch.id)) { setRecentSales([]); return; }
    let active = true;
    void fetchCached(`pos-recent-sales:${org.id}:${branch.id}`, async () => {
      const { data, error: queryError } = await supabase.from("sales").select("id, sale_number, total, sold_at").eq("org_id", org.id).eq("branch_id", branch.id).order("sold_at", { ascending: false }).limit(2);
      if (queryError) throw queryError;
      return (data ?? []) as RecentSale[];
    }).then((result) => { if (active) setRecentSales(result.value); }).catch(() => { if (active) setRecentSales([]); });
    return () => { active = false; };
  }, [org?.id, branch?.id, can]);
  useEffect(() => {
    if (!snapshotLive || !branch || !org || !session?.user.id) return;
    let alive = true;
    void (async () => {
      let value: CashSession | null = null;
      // Sessions open by themselves (0 starting cash) so the cashier never has to do it before selling.
      if (can("cash.manage_session", branch.id) && !closedThisVisit.current) {
        const { data } = await supabase.rpc("ensure_cash_session", { p_branch: branch.id, p_device: device?.id });
        const r = data as unknown as { id: string; session_number: string; opening_float: number; auto_opened: boolean; opened_now: boolean } | null;
        if (r) {
          value = { id: r.id, session_number: r.session_number, opening_float: Number(r.opening_float), auto_opened: r.auto_opened };
          if (r.opened_now && alive) setSuccess(`Cash session ${r.session_number} opened automatically. If the drawer already has cash in it, tap the session button to set the starting cash.`);
        }
      }
      if (!value) {
        const { data } = await supabase.from("cash_sessions").select("id, session_number, opening_float, auto_opened").eq("branch_id", branch.id).eq("opened_by", session.user.id).eq("status", "open").maybeSingle();
        value = data ? { id: data.id, session_number: data.session_number, opening_float: Number(data.opening_float), auto_opened: data.auto_opened } : null;
      }
      if (!alive) return;
      setCashSession(value); await cachePut(`pos-session:${org.id}:${branch.id}:${session.user.id}`, value);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshotLive, branch, org, session?.user.id]);
  // Every Android terminal registers itself for offline selling the first time it is online.
  useEffect(() => {
    if (!snapshotLive || !branch || !org || !can("sales.create", branch.id)) return;
    let alive = true;
    void (async () => {
      const revokedKey = `pos-device-revoked:${org.id}:${branch.id}`;
      if (device) {
        const { data } = await supabase.from("devices").select("id, code, name, status, offline_allocation_pct").eq("id", device.id).maybeSingle();
        if (!alive || !data) return;
        if (data.status !== "active") {
          await cachePut(`pos-device:${org.id}:${branch.id}`, null); await cachePut(revokedKey, true); setDevice(null);
          setError("This terminal's registration was revoked by a manager. Offline selling is disabled.");
        } else {
          const d = { id: data.id, code: data.code, name: data.name, offline_allocation_pct: Number(data.offline_allocation_pct) };
          await cachePut(`pos-device:${org.id}:${branch.id}`, d); setDevice(d);
        }
        return;
      }
      if ((await cacheGet<boolean>(revokedKey))?.value) return;
      const model = (Platform.constants as { Model?: string } | undefined)?.Model;
      const { data, error: e } = await supabase.rpc("ensure_pos_device", { p_branch: branch.id, p_platform: "android", p_name: model ? `Android ${model}` : "Android counter", p_user_agent: "PharmAxis Android / Expo" });
      if (!alive) return;
      if (e) { if (/device_revoked/.test(e.message)) await cachePut(revokedKey, true); return; }
      const r = data as unknown as Device;
      const d = { id: r.id, code: r.code, name: r.name, offline_allocation_pct: Number(r.offline_allocation_pct) };
      await cachePut(`pos-device:${org.id}:${branch.id}`, d); setDevice(d);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshotLive, branch?.id, org?.id, device?.id]);
  useEffect(() => {
    if (previousBranch.current !== (branch?.id ?? null)) {
      setCart([]);
      setSuccess(null);
      if (!retryRequest) setChargeOpen(false);
      previousBranch.current = branch?.id ?? null;
    }
  }, [branch?.id, retryRequest]);
  // An automatic app update must never restart the app while a sale is being built or charged.
  useEffect(() => { setUpdateHold("pos-sale", cart.length > 0 || chargeOpen || !!retryRequest); }, [cart.length, chargeOpen, retryRequest]);
  useEffect(() => () => setUpdateHold("pos-sale", false), []);
  const today = businessDate(new Date(), org?.timezone);
  const pendingSold = useMemo(() => {
    const sold: Record<string, number> = {};
    for (const sale of queued.filter((row) => row.branchId === branch?.id && row.status === "pending")) {
      for (const allocation of (sale.payload.local_allocations as { batch_id: string; qty: number }[] | undefined) ?? []) sold[allocation.batch_id] = (sold[allocation.batch_id] ?? 0) + allocation.qty;
    }
    return sold;
  }, [queued, branch?.id]);
  const sellableBatches = useCallback((p: Product) => getSellableFefoBatches(snapshot?.batches ?? [], p.id, today, snapshot?.settings?.min_days_to_expiry_for_sale ?? 0).map((b) => ({ ...b, qty_on_hand: Math.max(0, b.qty_on_hand - (pendingSold[b.id] ?? 0)) })), [snapshot, today, pendingSold]);
  const availability = useCallback((p: Product) => sellableBatches(p).reduce((sum, b) => sum + b.qty_on_hand, 0), [sellableBatches]);
  const add = useCallback((p: Product, scannedUnitId: string | null = null, rx?: { id: string; label: string }, qty = 1) => {
    if (["prescription_only", "controlled"].includes(p.prescription_class) && snapshot?.settings?.enforce_prescription_link !== false && !rx) {
      if (!snapshotLive || !can("dispensing.dispense", branch?.id ?? null)) { Alert.alert("Prescription dispensing restricted", "Reconnect and use an account with dispensing permission to select a verified prescription."); return; }
      setRxRows([]); setRxProduct(p); return;
    }
    const unit = scannedUnitId ? snapshot?.units.find((candidate) => candidate.id === scannedUnitId && candidate.product_id === p.id) : undefined;
    const factor = unit?.factor ?? 1;
    const key = `${p.id}:${unit?.id ?? "base"}:${rx?.id ?? "none"}`;
    if (availability(p) - cart.filter((l) => l.product.id === p.id).reduce((sum, l) => sum + l.quantity * l.factor, 0) < factor * qty) { Alert.alert("No sellable stock in this snapshot", "Refresh stock or choose another product. The server rechecks available batches at payment."); return; }
    setCart((current) => { const found = current.find((l) => l.key === key); return found ? current.map((l) => l.key === key ? { ...l, quantity: l.quantity + qty } : l) : [...current, { key, product: p, unitId: unit?.id ?? null, unitName: unit?.name ?? p.base_unit, factor, unitPrice: unit?.selling_price ?? p.selling_price, quantity: qty, discount: 0, prescriptionItemId: rx?.id ?? null, prescriptionLabel: rx?.label ?? null }]; });
    setSuccess(null); setQuery("");
  }, [availability, cart, snapshot, snapshotLive, can, branch?.id]);
  useEffect(() => {
    if (!barcode || !snapshot) return;
    const code = Array.isArray(barcode) ? barcode[0] : barcode;
    const key = `${code}:${Array.isArray(scanId) ? scanId[0] : scanId ?? ""}`;
    if (handledScan.current === key) return;
    handledScan.current = key;
    const barcodeEntry = snapshot.barcodes.find((item) => item.barcode === code);
    const found = resolveScannedProduct(snapshot.products, snapshot.barcodes, code);
    if (found) add(found, barcodeEntry?.unit_id ?? (Array.isArray(unitId) ? unitId[0] : unitId) ?? null); else setQuery(code);
    router.setParams({ barcode: undefined, unitId: undefined, scanId: undefined });
  }, [barcode, unitId, scanId, snapshot, add]);
  // Browsing (no search text) lists every product A–Z (the list is virtualised); the A–Z bar narrows it.
  const [letter, setLetter] = useState<string | null>(null);
  const letterOf = (name: string) => { const c = name.trim().charAt(0).toUpperCase(); return c >= "A" && c <= "Z" ? c : "#"; };
  const browseLetters = useMemo(() => new Set((snapshot?.products ?? []).map((p) => letterOf(p.name))), [snapshot]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!snapshot) return [];
    if (!term) return snapshot.products.filter((p) => !letter || letterOf(p.name) === letter).sort((a, b) => a.name.localeCompare(b.name));
    return snapshot.products.filter((p) => `${p.name} ${p.generic_name ?? ""} ${p.strength ?? ""} ${p.sku}`.toLowerCase().includes(term) || snapshot.barcodes.some((b) => b.product_id === p.id && b.barcode.includes(term))).slice(0, 100);
  }, [snapshot, query, letter]);
  // Items in this sale needing more units than the stock snapshot shows (lines of one product counted together).
  const shortages = useMemo(() => {
    const m = new Map<string, { name: string; need: number; have: number; short: number }>();
    if (!snapshot) return m;
    for (const l of cart) {
      const cur = m.get(l.product.id) ?? { name: l.product.name, need: 0, have: availability(l.product), short: 0 };
      cur.need += l.quantity * l.factor; cur.short = Math.max(0, cur.need - cur.have); m.set(l.product.id, cur);
    }
    for (const [k, v] of m) if (v.short <= 0) m.delete(k);
    return m;
  }, [cart, snapshot, availability]);
  const shortList = [...shortages.values()];
  const totals = useMemo(() => { try { return computeCart(cart.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice, discountAmount: l.discount, taxRatePct: l.product.tax_rate_pct, taxInclusive: l.product.tax_inclusive }))); } catch { return null; } }, [cart]);
  const selectedMethod = snapshot?.payment_methods.find((m) => m.id === methodId);
  const paymentValidation = useMemo(() => totals ? validatePayments(totals.total, paymentLines.map((line) => ({ kind: line.method.kind, amount: line.amount, tendered: line.method.kind === "cash" ? line.tendered : undefined, reference: line.reference, requiresReference: line.method.requires_reference }))) : null, [totals, paymentLines]);
  useEffect(() => {
    if (!rxProduct || !snapshotLive || !branch || !can("dispensing.dispense", branch.id)) return;
    let alive = true;
    let request = supabase.from("prescription_items").select("id, qty_prescribed, qty_dispensed, dosage_instructions, prescriptions!inner(prescription_number, prescriber_name, prescription_date, status, customer_id, customers(id, full_name, phone, allow_credit))").eq("product_id", rxProduct.id).in("prescriptions.status", ["verified", "partially_dispensed"]).limit(40);
    if (customer) request = request.eq("prescriptions.customer_id", customer.id);
    void request.then(({ data, error: e }) => {
      if (!alive) return;
      if (e) { setError(parseDbError(e).message); setRxRows([]); }
      else setRxRows(((data ?? []) as unknown as typeof rxRows).filter((row) => row.qty_dispensed < row.qty_prescribed));
    });
    return () => { alive = false; };
  }, [rxProduct, snapshotLive, branch, can, customer]);
  useEffect(() => {
    if (!customerModal || !org || !snapshotLive || !can("customers.view", branch?.id ?? null)) return;
    const timer = setTimeout(() => {
      let request = supabase.from("customers").select("id, full_name, phone, allow_credit").eq("org_id", org.id).eq("status", "active").order("full_name").limit(30);
      const q = customerQuery.trim().replace(/[,()*:%\\"']/g, " ");
      if (q) request = request.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`);
      void request.then(({ data }) => setCustomers((data ?? []) as Customer[]));
    }, 180);
    return () => clearTimeout(timer);
  }, [customerModal, org, snapshotLive, can, branch?.id, customerQuery]);
  const sendSale = async () => {
    if (!branch || !snapshot || !session?.user.id) return;
    if (retryRequest && retryRequest.branchId !== branch.id) { setError("This unresolved sale belongs to a different branch. Switch back to that branch before retrying."); return; }
    if (retryRequest && !snapshotLive) { setError("Reconnect to retry this online transaction. It is saved locally with the same idempotency key."); return; }
    if (!retryRequest && (!totals || paymentLines.length === 0 || cart.length === 0)) return;
    if (!retryRequest) {
      const paymentCheck = validatePayments(totals!.total, paymentLines.map((line) => ({ kind: line.method.kind, amount: line.amount, tendered: line.method.kind === "cash" ? line.tendered : undefined, reference: line.reference, requiresReference: line.method.requires_reference })));
      if (!paymentCheck.ok) { Alert.alert("Check payment", paymentCheck.errors.join("\n")); return; }
    }
    const clientTxnId = retryRequest?.opId ?? uuid();
    const lines = retryRequest?.lines ?? cart.map((l, i) => ({ name: l.product.name, quantity: l.quantity, unit: l.unitName, price: l.unitPrice, discount: l.discount, total: totals?.lines[i]?.lineTotal ?? 0 }));
    const requestMethodName = retryRequest?.method ?? paymentLines.map((line) => line.method.name).join(" + ");
    const expectedTotal = retryRequest?.total ?? totals!.total;
    const payload = retryRequest?.payload ?? {
      client_txn_id: clientTxnId, branch_id: branch.id, origin: "online" as const, cash_session_id: cashSession?.id ?? null, customer_id: customer?.id ?? null,
      items: cart.map((l) => ({ product_id: l.product.id, unit_id: l.unitId, quantity: l.quantity, unit_price: l.unitPrice, discount_amount: l.discount, prescription_item_id: l.prescriptionItemId })),
      payments: paymentLines.map((line) => ({ payment_method_id: line.method.id, amount: line.amount, tendered: line.method.kind === "cash" ? line.tendered : undefined, reference: line.reference || undefined })),
    };
    const pendingSale: QueuedSale = retryRequest ?? { opId: clientTxnId, orgId: org!.id, branchId: branch.id, userId: session.user.id, deviceId: device?.id ?? null, createdAt: new Date().toISOString(), status: "attempting", payload, receiptNumber: null, total: expectedTotal, method: requestMethodName, lines };
    setRetryRequest(pendingSale); setBusy(true); setError(null);
    if (!retryRequest) { await saveQueuedSale(pendingSale); setQueued((all) => [pendingSale, ...all]); }
    try {
      if (!snapshotLive) throw new Error("network unavailable");
      const { data, error: e } = await supabase.rpc("complete_sale", { p: payload as never });
      if (e) throw e;
      const result = data as unknown as { sale_id: string; sale_number: string; status?: string; total: number };
      await removeQueuedSale(pendingSale); setQueued((all) => all.filter((row) => row.opId !== clientTxnId));
      setCart([]); setChargeOpen(false); setRetryRequest(null); setTendered(""); setReference(""); setPaymentLines([]); setCustomer(null);
      setSuccess(`${result.status === "duplicate" ? "Sale confirmed after retry" : "Sale completed"} · ${result.sale_number} · ${formatMoney(result.total, currency)}`);
      setReceipt({ number: result.sale_number, total: result.total, lines, method: requestMethodName, status: result.status === "duplicate" ? "Confirmed after retry" : "Completed online" });
      void load();
    } catch (e) {
      const parsed = parseDbError(e);
      const network = parsed.token === "network" || /network unavailable|network request failed|networkerror|failed to fetch|fetch failed|timeout|connection reset/i.test(`${parsed.message} ${String(e)}`);
      if (network) {
        if (!retryRequest && device) {
          const allocationState: Record<string, number> = { ...pendingSold };
          const localAllocations: { batch_id: string; qty: number }[] = [];
          const offlineItems = cart.map((l) => {
            const result = allocateOffline(snapshot.batches.filter((b) => b.product_id === l.product.id), allocationState, l.quantity * l.factor, today, device.offline_allocation_pct, snapshot.settings.min_days_to_expiry_for_sale ?? 0);
            for (const a of result.allocations) if (a.batchId) { allocationState[a.batchId] = (allocationState[a.batchId] ?? 0) + a.qty; localAllocations.push({ batch_id: a.batchId, qty: a.qty }); }
            return { product_id: l.product.id, unit_id: l.unitId, quantity: l.quantity, unit_price: l.unitPrice, discount_amount: l.discount, batch_id: result.allocations[0]?.batchId ?? null };
          });
          const receiptNumber = formatOfflineReceiptNumber(branch.code, device.code, await nextReceiptSequence(device.id));
          const offlinePayload = { ...payload, origin: "offline", device_id: device.id, sold_at: new Date().toISOString(), receipt_number: receiptNumber, offline_cashier_id: session.user.id, items: offlineItems, local_allocations: localAllocations };
          const offlineSale = { ...pendingSale, status: "pending" as const, deviceId: device.id, receiptNumber, payload: offlinePayload };
          await saveQueuedSale(offlineSale); setQueued((all) => all.map((row) => row.opId === clientTxnId ? offlineSale : row));
          setCart([]); setRetryRequest(null); setChargeOpen(false); setSuccess(`Sale saved offline · ${receiptNumber} · pending sync`);
          setReceipt({ number: receiptNumber, total: expectedTotal, lines, method: requestMethodName, status: "Saved offline · pending sync" });
        } else {
          const saved = { ...pendingSale, status: "attempting" as const, error: parsed.message };
          await saveQueuedSale(saved); setRetryRequest(saved); setQueued((all) => all.map((row) => row.opId === clientTxnId ? saved : row));
          setError(device ? `Sale not confirmed: ${parsed.message}. Retry uses the same saved transaction key.` : `Sale outcome is uncertain: ${parsed.message}. Register this terminal for offline sales, or reconnect and retry the exact saved request.`);
        }
      } else {
        await removeQueuedSale(pendingSale); setQueued((all) => all.filter((row) => row.opId !== clientTxnId)); setRetryRequest(null);
        if (parsed.token === "insufficient_stock") {
          void load();
          setError(shortList.length
            ? `Sale not completed — not enough stock: ${shortList.map((x) => `${x.name} (${x.short} short)`).join(", ")}. Reduce or remove the items marked in red.`
            : "Sale not completed — stock changed since the last refresh. Stock is refreshing; items that are short will be marked in red.");
        } else {
          setError(`Sale not completed: ${parsed.message}. Review the cart and payment details, then try again.`);
        }
      }
    } finally { setBusy(false); }
  };

  const syncQueued = useCallback(async () => {
    if (!device || !snapshotLive || syncBusy || !session?.user.id) return;
    const pendingRows = queued.filter((row) => row.status === "pending" && row.deviceId === device.id && row.userId === session.user.id);
    if (!pendingRows.length) return;
    setSyncBusy(true);
    for (const sale of pendingRows) {
      const { data, error: syncError } = await supabase.rpc("sync_push", { p_device: device.id, p_ops: [{ op_id: sale.opId, type: "sale.complete", payload: sale.payload } as never] });
      if (syncError) break;
      const result = (data as unknown as { op_id: string; status: "applied" | "duplicate" | "rejected"; result?: { sale_number?: string }; error?: string }[])[0];
      if (!result) continue;
      if (result.status === "rejected") {
        const failed = { ...sale, status: "rejected" as const, error: result.error ?? "Server rejected the offline sale." };
        await saveQueuedSale(failed); setQueued((all) => all.map((row) => row.opId === sale.opId ? failed : row));
      } else {
        await removeQueuedSale(sale); setQueued((all) => all.filter((row) => row.opId !== sale.opId));
        setSuccess(`Offline sale synced · ${sale.receiptNumber ?? result.result?.sale_number ?? sale.opId.slice(0, 8)}`);
      }
    }
    setSyncBusy(false);
    void load();
  }, [device, snapshotLive, syncBusy, session?.user.id, queued, load]);
  useEffect(() => { const timer = setInterval(() => void syncQueued(), 30_000); return () => clearInterval(timer); }, [syncQueued]);

  const registerDevice = async () => {
    if (!branch) return;
    setBusy(true);
    const { data, error: e } = await supabase.rpc("register_device", { p_branch: branch.id, p_name: deviceName.trim() || "Android counter", p_platform: "android", p_user_agent: "PharmAxis Android / Expo" });
    setBusy(false);
    if (e) { setError(parseDbError(e).message); return; }
    const d = data as unknown as Device; await cachePut(`pos-device:${org!.id}:${branch.id}`, d); await cachePut(`pos-device-revoked:${org!.id}:${branch.id}`, false); setDevice(d); setDeviceModal(false); setSuccess(`Terminal registered · ${d.name} (${d.code}) · ${d.offline_allocation_pct}% offline stock allocation`);
  };
  const submitCashSession = async () => {
    if (!branch || !snapshotLive || !can("cash.manage_session", branch.id)) return;
    const amount = Number(sessionAmount);
    if (!Number.isFinite(amount) || amount < 0) { Alert.alert("Enter a valid amount", "Cash amounts cannot be negative."); return; }
    setBusy(true);
    if (cashSession && floatMode) {
      const { error: e } = await supabase.rpc("set_cash_session_float", { p_session: cashSession.id, p_opening_float: amount });
      setBusy(false);
      if (e) { setError(parseDbError(e).message); return; }
      const value = { ...cashSession, opening_float: amount };
      setCashSession(value); await cachePut(`pos-session:${org!.id}:${branch.id}:${session!.user.id}`, value);
      setFloatMode(false); setSessionModal(false); setSessionAmount(""); setSuccess("Starting cash updated");
      return;
    }
    const response = cashSession
      ? await supabase.rpc("close_cash_session", { p_session: cashSession.id, p_counted_cash: amount, p_notes: sessionNotes || undefined })
      : await supabase.rpc("open_cash_session", { p_branch: branch.id, p_opening_float: amount, p_device: device?.id });
    setBusy(false);
    if (response.error) { setError(parseDbError(response.error).message); return; }
    if (cashSession) {
      const result = response.data as unknown as { expected_cash: number; counted_cash: number; variance: number };
      Alert.alert("Cash session closed", `Expected ${formatMoney(result.expected_cash, currency)}\nCounted ${formatMoney(result.counted_cash, currency)}\nVariance ${formatMoney(result.variance, currency)}`);
      closedThisVisit.current = true;
      setCashSession(null); await cachePut(`pos-session:${org!.id}:${branch.id}:${session!.user.id}`, null);
    } else {
      const { data: opened } = await supabase.from("cash_sessions").select("id, session_number, opening_float, auto_opened").eq("branch_id", branch.id).eq("opened_by", session!.user.id).eq("status", "open").maybeSingle();
      const value = opened ? { id: opened.id, session_number: opened.session_number, opening_float: Number(opened.opening_float), auto_opened: opened.auto_opened } : null;
      setCashSession(value); await cachePut(`pos-session:${org!.id}:${branch.id}:${session!.user.id}`, value);
      Alert.alert("Cash session opened", value?.session_number ?? "Session is active.");
    }
    setSessionModal(false); setSessionAmount(""); setSessionNotes("");
  };
  const printReceipt = async () => {
    if (!receipt) return;
    const rs = snapshot?.settings;
    const rows = receipt.lines.map((line) => `<tr><td>${esc(line.name)}<br><small>${esc(line.unit)} × ${line.quantity} · ${formatMoney(line.price, currency)}</small></td><td>${formatMoney(line.total, currency)}</td></tr>`).join("");
    const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/><style>@page{margin:4mm}html,body{margin:0;padding:0}body{font:12px monospace;color:#111;width:72mm}h1{text-align:center;font:700 16px sans-serif}p{text-align:center;margin:5px 0}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px dashed #aaa}td:last-child{text-align:right;white-space:nowrap}small{color:#555}.total{font-weight:bold;font-size:15px}</style></head><body><h1>${esc(org?.name ?? "PharmAxis")}</h1>${rs?.receipt_slogan ? `<p><i>${esc(rs.receipt_slogan)}</i></p>` : ""}<p>${esc(branch?.name ?? "")}</p>${rs?.receipt_header ? `<p style="white-space:pre-line">${esc(rs.receipt_header)}</p>` : ""}<p>Receipt ${esc(receipt.number)}</p><p>${esc(new Date().toLocaleString("en-GB"))}</p><p>${esc(receipt.status)}</p><table>${rows}</table><p class="total">TOTAL ${formatMoney(receipt.total, currency)}</p><p>Paid by ${esc(receipt.method)}</p><p style="white-space:pre-line">${esc(rs?.receipt_footer || "Thank you")}</p></body></html>`;
    try { await Print.printAsync({ html }); } catch (e) { Alert.alert("Receipt print failed", parseDbError(e).message); }
  };
  return <View style={{ flex: 1, padding: spacing.screen, paddingBottom: 102, gap: 8 }}>
    {can("cash.manage_session", branch?.id ?? null) ? <View style={{ alignItems: "flex-end" }}><Pressable onPress={() => { setSessionAmount(""); setFloatMode(false); setSessionModal(true); }} style={{ minHeight: 30, justifyContent: "center", paddingHorizontal: 10, borderRadius: 16, backgroundColor: cashSession ? colors.cardSolid : colors.accent }}><Text style={{ color: cashSession ? colors.accent : colors.onAccent, fontSize: 10, fontWeight: "700" }}>{cashSession?.session_number ?? "Open cash session"}</Text></Pressable></View> : null}
    {!snapshotLive && snapshot ? <Banner text={`Offline · using cached POS data from ${snapshotFetchedAt ? fmtDateTime(snapshotFetchedAt) : "an earlier session"}. Stock is an estimate. ${device ? `Terminal ${device.code} · ${device.offline_allocation_pct}% stock allocation.` : "Register this Android terminal before attempting offline sales."}`} /> : null}
    {retryRequest ? <Banner text="A previous charge has an uncertain network result. This transaction is saved on the device. Retry sends the exact same request with the same idempotency key." tone="warning"/> : null}
    {!branch ? <Banner text="Choose one branch in More before making a sale." /> : null}
    {error ? <Banner text={error} tone="danger" /> : null}{success ? <Banner text={success} tone="info" /> : null}
    {queued.length ? <Card style={{ maxHeight: 145, paddingVertical: 10 }}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text style={s.sectionTitle}>Terminal outbox · {queued.filter((sale) => sale.status !== "synced").length} pending</Text><Button title={syncBusy ? "Syncing…" : "Sync now"} variant="secondary" loading={syncBusy} onPress={() => void syncQueued()} disabled={!snapshotLive || !device}/></View><ScrollView>{queued.filter((sale) => sale.status !== "synced").slice(0, 8).map((sale) => <View key={sale.opId} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{sale.receiptNumber ?? sale.opId.slice(0, 8)} · {formatMoney(sale.total, currency)}</Text><Text style={s.small}>{sale.branchId === branch?.id ? sale.status : "another branch"} · {sale.method}{sale.error ? ` · ${sale.error}` : ""}</Text></View>{sale.status === "rejected" && sale.userId === session?.user.id ? <Pressable onPress={async () => { const retry = { ...sale, status: "pending" as const, error: null }; await saveQueuedSale(retry); setQueued((all) => all.map((row) => row.opId === sale.opId ? retry : row)); void syncQueued(); }}><Text style={{ color: colors.accent, fontWeight: "700" }}>Retry</Text></Pressable> : null}</View>)}</ScrollView></Card> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="Offline terminal settings" onPress={() => can("devices.manage", branch?.id ?? null) && setDeviceModal(true)} disabled={!can("devices.manage", branch?.id ?? null)} style={{ minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Text numberOfLines={1} style={[s.small, { flex: 1, marginTop: 0, fontSize: 10 }]}>{device ? `${device.name} · ${device.offline_allocation_pct}% offline stock allocation` : "Offline terminal not registered"}</Text>{can("devices.manage", branch?.id ?? null) ? <Text style={{ color: colors.accent, fontSize: 10, fontWeight: "700" }}>{device ? "Configure" : "Set up"}</Text> : null}</Pressable>
    <View style={{ flexDirection: "row", gap: 8 }}><Input style={[s.input, { flex: 1, minWidth: 0, height: 42, borderRadius: 24, paddingHorizontal: 14 }]} placeholder="Search name or barcode" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCapitalize="none" editable={!retryRequest} accessibilityLabel="Find a product to sell" returnKeyType="search"/><Pressable accessibilityRole="button" accessibilityLabel="Scan a product barcode" disabled={!!retryRequest} onPress={() => { tap(); router.push("/scan?mode=pos"); }} style={{ width: 42, height: 42, borderRadius: 21, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.cardSolid, alignItems: "center", justifyContent: "center", opacity: retryRequest ? 0.5 : 1 }}><Icon name="scan" color={colors.accent} size={20} /></Pressable></View>
    {!query.trim() && browseLetters.size > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 4, paddingVertical: 4 }}>{[null, ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"].map((l) => { const on = letter === l; const has = l === null || browseLetters.has(l); return <Pressable key={l ?? "all"} testID={`letter-${l ?? "all"}`} disabled={!has} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !has }} accessibilityLabel={l === null ? "All products" : l === "#" ? "Names starting with a number or symbol" : `Names starting with ${l}`} onPress={() => setLetter(l)} style={{ minWidth: 32, height: 32, paddingHorizontal: 8, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.accent : "transparent", borderWidth: 1, borderColor: on ? colors.accent : colors.line, opacity: has ? 1 : 0.35 }}><Text style={{ color: on ? colors.onAccent : colors.fg, fontSize: 12, fontWeight: "700" }}>{l ?? "All"}</Text></Pressable>; })}</ScrollView> : null}
    <View style={{ flex: 1, minHeight: 120 }}><FlatList data={matches} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" refreshing={loading} onRefresh={() => void load()} contentContainerStyle={{ gap: 0, paddingBottom: 10 }} ListEmptyComponent={<Empty text={loading ? "Loading products and sellable batches…" : snapshot ? "Search for a product to add to the sale." : "POS snapshot unavailable. Reconnect and retry."} />} ListFooterComponent={recentSales.length ? <View style={{ paddingTop: 12 }}><LabelText style={[s.small, { marginTop: 0, marginBottom: 3, fontSize: 9, fontWeight: "800", letterSpacing: 0.7 }]}>RECENT SALES</LabelText>{recentSales.map((sale) => <Pressable key={sale.id} accessibilityRole="button" onPress={() => router.push(`/sale/${sale.id}`)} style={{ minHeight: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: colors.fg, fontSize: 11, fontWeight: "600" }}>{sale.sale_number}</Text><Text style={[s.small, { marginTop: 0, fontSize: 9 }]}>{new Date(sale.sold_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text></View><Text style={{ color: colors.fg, fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{formatMoney(sale.total, currency)}</Text></Pressable>)}</View> : <View />} renderItem={({ item }) => { const batches = sellableBatches(item); const free = batches.reduce((n, b) => n + b.qty_on_hand, 0); const inCart = cart.filter((l) => l.product.id === item.id).reduce((sum, l) => sum + l.quantity * l.factor, 0); const rxRequired = ["prescription_only", "controlled"].includes(item.prescription_class) && snapshot?.settings?.enforce_prescription_link !== false; const sellable = free > inCart && (!rxRequired || can("dispensing.dispense", branch?.id ?? null)); const fefo = batches[0]; return <Pressable disabled={!sellable} onPress={() => { const availableUnits = snapshot?.units.filter((unit) => unit.product_id === item.id) ?? []; if (availableUnits.length) setUnitProduct(item); else add(item); }} style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line, opacity: sellable ? 1 : 0.52 }}><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: colors.fg, fontSize: 12, fontWeight: "700" }}>{item.name}</Text><Text numberOfLines={1} style={[s.small, { marginTop: 1, fontSize: 10 }]}>{formatMoney(item.selling_price, currency)} · {fefo ? `FEFO ${fefo.batch_number}${fefo.expiry_date ? ` · ${fmtDate(fefo.expiry_date)}` : ""}` : "No sellable batch"}</Text></View><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: sellable ? colors.accent : colors.cardSolid, alignItems: "center", justifyContent: "center" }}><Text style={{ color: sellable ? colors.onAccent : colors.muted, fontSize: 17, fontWeight: "700" }}>{rxRequired ? "Rx" : "+"}</Text></View></Pressable>; }} /></View>
    {can("sales.create") && branch ? cart.length || retryRequest ? <Card style={{ maxHeight: 260, paddingVertical: 10 }}><View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}><Text style={s.sectionTitle}>Current sale · {cart.reduce((n, l) => n + l.quantity, 0)} items</Text><Pressable disabled={busy || !!retryRequest} onPress={() => setCart([])}><Text style={{ color: colors.danger, fontSize: 12 }}>Clear</Text></Pressable></View><Pressable disabled={!!retryRequest} onPress={() => setCustomerModal(true)} style={[s.row, { minHeight: 44 }]}><Text style={{ color: customer ? colors.fg : colors.accent }}>{customer ? `Customer · ${customer.full_name}${customer.phone ? ` · ${customer.phone}` : ""}` : "Add customer (optional)"}</Text><Text style={{ color: colors.muted }}>{customer ? "Change" : "Select"}</Text></Pressable>{shortList.length ? <Banner tone="danger" text={`${shortList.length === 1 ? "1 item is" : `${shortList.length} items are`} short of stock: ${shortList.map((x) => `${x.name} (${x.short} short, ${x.have} in stock)`).join(", ")}`} /> : null}<ScrollView keyboardShouldPersistTaps="handled">{cart.length ? cart.map((l) => { const short = shortages.get(l.product.id); return <View key={l.key} testID={short ? "cart-line-short" : undefined} style={[s.row, { gap: 8 }, short ? { borderLeftWidth: 3, borderLeftColor: colors.danger, paddingLeft: 6, backgroundColor: `${colors.danger}10` } : null]}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{l.product.name} · {l.unitName}{l.prescriptionLabel ? " · Rx" : ""}</Text><Text style={s.small}>{formatMoney(l.unitPrice, currency)} each{l.discount ? ` · discount ${formatMoney(l.discount, currency)}` : ""}</Text>{short ? <Text style={{ color: colors.danger, fontSize: 11.5, fontWeight: "700" }}>Not enough stock: {short.short} short · only {short.have} in stock</Text> : null}</View><Pressable disabled={busy || !!retryRequest} onPress={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))} style={{ padding: 9, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.fg }}>−</Text></Pressable><Text style={{ color: colors.fg, fontWeight: "700" }}>{l.quantity}</Text><Pressable disabled={busy || !!retryRequest || cart.filter((x) => x.product.id === l.product.id).reduce((sum, x) => sum + x.quantity * x.factor, 0) + l.factor > availability(l.product)} onPress={() => setCart((c) => c.map((x) => x.key === l.key ? { ...x, quantity: x.quantity + 1 } : x))} style={{ padding: 9, minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}><Icon name="plus" color={colors.accent} size={20} /></Pressable>{can("sales.discount") || can("sales.override_price") ? <Pressable disabled={busy || !!retryRequest} onPress={() => { setDiscountProduct(l.key); setDiscountDraft(String(l.discount)); setPriceDraft(String(l.unitPrice)); }} accessibilityLabel={`Agreed price or discount for ${l.product.name}`} hitSlop={8}><Text style={{ color: colors.warning, fontSize: 11 }}>Price</Text></Pressable> : null}<Pressable disabled={busy || !!retryRequest} onPress={() => setCart((c) => c.filter((x) => x.key !== l.key))}><Text style={{ color: colors.danger, padding: 6 }}>×</Text></Pressable></View>; }) : <Empty text="No items yet. Search above or scan a barcode."/>}</ScrollView><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10 }}><View><LabelText style={s.small}>Sale total · server verified</LabelText><Text style={{ color: colors.fg, fontSize: 20, fontWeight: "800" }}>{formatMoney(totals?.total ?? 0, currency)}</Text></View><View style={{ minWidth: 120 }}><Button title={retryRequest ? "Retry pending sale" : "Charge"} onPress={() => { setChargeOpen(true); if (!retryRequest && totals && snapshot) { const defaultMethod = selectedMethod?.kind === "cash" && snapshotLive && !cashSession ? snapshot.payment_methods.find((m) => m.kind !== "cash" && m.kind !== "credit") : selectedMethod; setPaymentLines((all) => all.length || !defaultMethod ? all : [{ method: defaultMethod, amount: totals.total, tendered: totals.total, reference: "" }]); } }} disabled={retryRequest ? retryRequest.branchId !== branch?.id || !snapshot : !cart.length || !branch || !snapshot || !totals}/></View></View></Card> : null : <Banner text="This account does not have permission to create sales at the selected branch." tone="warning"/>}
    <Modal visible={unitProduct !== null} transparent animationType="slide" onRequestClose={() => setUnitProduct(null)}>
      <Pressable onPress={() => setUnitProduct(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/>
      <UnitSheet product={unitProduct} units={snapshot?.units.filter((unit) => unit.product_id === unitProduct?.id) ?? []} currency={currency}
        available={unitProduct ? availability(unitProduct) - cart.filter((l) => l.product.id === unitProduct.id).reduce((sum, l) => sum + l.quantity * l.factor, 0) : 0}
        onAdd={(unitId, qty) => { if (unitProduct) add(unitProduct, unitId, undefined, qty); setUnitProduct(null); }} />
    </Modal>
    <Modal visible={customerModal} transparent animationType="slide" onRequestClose={() => setCustomerModal(false)}>
      <Pressable onPress={() => setCustomerModal(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/>
      <View style={{ maxHeight: "78%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 10 }}>
        <LabelText style={s.title}>Select customer</LabelText>{customer ? <Button title={`Remove ${customer.full_name}`} variant="secondary" onPress={() => { setCustomer(null); setCustomerModal(false); }}/> : null}
        <Input style={s.input} value={customerQuery} onChangeText={setCustomerQuery} placeholder="Search customer name or phone" placeholderTextColor={colors.muted} accessibilityLabel="Search customers"/>
        {!can("customers.view", branch?.id ?? null) ? <Banner text="Your role does not have permission to view customers." tone="warning"/> : !snapshotLive ? <Banner text="Customer search needs an internet connection."/> : <FlatList data={customers} keyExtractor={(item) => item.id} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Empty text="No active customers match this search."/>} renderItem={({ item }) => <Pressable onPress={() => { setCustomer(item); setCustomerModal(false); }} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "600" }}>{item.full_name}</Text><Text style={s.small}>{item.phone ?? "No phone"}{item.allow_credit ? " · Credit enabled" : ""}</Text></View><Text style={{ color: colors.accent }}>Select</Text></Pressable>}/>}
        <Button title="Cancel" variant="secondary" onPress={() => setCustomerModal(false)}/>
      </View>
    </Modal>
    <Modal visible={rxProduct !== null} transparent animationType="slide" onRequestClose={() => setRxProduct(null)}>
      <Pressable onPress={() => setRxProduct(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)"}}/>
      <View style={{ maxHeight: "78%", backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 10 }}><LabelText style={s.title}>Verified prescription required</LabelText><Text style={s.muted}>{rxProduct?.name} · choose a verified prescription with remaining quantity. The server rechecks dispensing permission and quantity.</Text>
        <FlatList data={rxRows} keyExtractor={(item) => item.id} ListEmptyComponent={<Empty text={snapshotLive ? "No verified prescription with remaining quantity was found for this product and customer." : "Prescription lookup requires a network connection."}/>} renderItem={({ item }) => <Pressable onPress={() => { if (rxProduct) { setCustomer(item.prescriptions.customers); add(rxProduct, null, { id: item.id, label: `${item.prescriptions.prescription_number} · ${item.prescriptions.prescriber_name}` }); } setRxProduct(null); }} style={s.row}><View style={{ flex: 1 }}><Text style={{ color: colors.fg, fontWeight: "700" }}>{item.prescriptions.customers.full_name} · {item.prescriptions.prescription_number}</Text><Text style={s.small}>{item.prescriptions.prescriber_name} · {fmtDate(item.prescriptions.prescription_date)} · {item.dosage_instructions}</Text></View><Pill>{item.qty_prescribed - item.qty_dispensed} left</Pill></Pressable>}/>
        <Button title="Cancel" variant="secondary" onPress={() => setRxProduct(null)}/>
      </View>
    </Modal>
    <Modal visible={deviceModal} transparent animationType="slide" onRequestClose={() => setDeviceModal(false)}>
      <Pressable onPress={() => setDeviceModal(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)"}}/>
      <View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12 }}><LabelText style={s.title}>Register this terminal</LabelText><Text style={s.muted}>The existing device registry allocates offline stock and validates synced sales. Registration is branch-specific and requires device-management permission.</Text><Input style={s.input} value={deviceName} onChangeText={setDeviceName} placeholder="Counter name" placeholderTextColor={colors.muted} accessibilityLabel="Android terminal name"/><Button title="Register Android device" onPress={() => void registerDevice()} loading={busy} disabled={!deviceName.trim() || !snapshotLive}/><Button title="Cancel" variant="secondary" onPress={() => setDeviceModal(false)}/></View>
    </Modal>    <Modal visible={sessionModal} transparent animationType="slide" onRequestClose={() => setSessionModal(false)}><Pressable onPress={() => setSessionModal(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12 }}><Text style={s.title}>{cashSession ? (floatMode ? `Starting cash for ${cashSession.session_number}` : `Close ${cashSession.session_number}`) : "Open cash session"}</Text><Text style={s.muted}>{cashSession ? (floatMode ? "Sessions open automatically with 0. Enter the cash that was in the drawer at the start so the closing count balances. The change is audited." : "Count the drawer before seeing expected cash. The server records any variance.") : "Enter the opening float. Cash-session changes require a network connection."}</Text>{cashSession && !floatMode ? <Pressable onPress={() => { setFloatMode(true); setSessionAmount(String(cashSession.opening_float || "")); }} accessibilityRole="button"><Text style={[s.small, { color: colors.accent, fontWeight: "700" }]}>{cashSession.auto_opened ? "Opened automatically" : "Opened"} with {formatMoney(cashSession.opening_float ?? 0, currency)} starting cash · Change starting cash</Text></Pressable> : null}<Input style={s.input} keyboardType="decimal-pad" value={sessionAmount} onChangeText={setSessionAmount} placeholder={cashSession ? (floatMode ? "Starting cash" : "Counted cash") : "Opening float"} placeholderTextColor={colors.muted} accessibilityLabel={cashSession ? (floatMode ? "Starting cash" : "Counted cash") : "Opening float"}/>{cashSession && !floatMode ? <Input style={s.input} value={sessionNotes} onChangeText={setSessionNotes} placeholder="Closing notes (optional)" placeholderTextColor={colors.muted}/> : null}<Button title={cashSession ? (floatMode ? "Save starting cash" : "Close session") : "Open session"} onPress={() => void submitCashSession()} loading={busy} disabled={!snapshotLive}/><Button title="Cancel" variant="secondary" onPress={() => setSessionModal(false)}/></View></Modal>
    <Modal visible={discountProduct !== null} transparent animationType="slide" onRequestClose={() => setDiscountProduct(null)}><Pressable onPress={() => setDiscountProduct(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/>{(() => {
      const line = cart.find((l) => l.key === discountProduct);
      if (!line) return null;
      const list = line.unitId ? snapshot?.units.find((u) => u.id === line.unitId)?.selling_price ?? line.unitPrice : line.product.selling_price;
      const minEach = line.product.min_price != null ? Math.round(Number(line.product.min_price) * line.factor * 100) / 100 : null;
      const agreed = priceDraft.trim() === "" ? list : Number(priceDraft.replace(/,/g, ""));
      const disc = discountDraft.trim() === "" ? 0 : Number(discountDraft.replace(/,/g, ""));
      const netEach = Number.isFinite(agreed) && Number.isFinite(disc) ? (agreed * line.quantity - disc) / line.quantity : NaN;
      const belowMin = minEach != null && netEach < list && netEach < minEach - 0.005;
      const canOverride = can("sales.override_price");
      return <View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12 }}>
        <LabelText style={s.title}>Price for {line.product.name}</LabelText>
        <Text style={s.small}>List price {formatMoney(list, currency)} per {line.unitName}{minEach != null ? ` · lowest ${formatMoney(minEach, currency)}` : " · not below what the shop paid"}</Text>
        <Text style={s.small}>Agreed price per {line.unitName}</Text>
        <Input style={s.input} keyboardType="decimal-pad" placeholder={String(list)} placeholderTextColor={colors.muted} value={priceDraft} onChangeText={setPriceDraft} accessibilityLabel="Agreed price"/>
        {can("sales.discount") ? <><Text style={s.small}>Or a discount on this line (amount)</Text><Input style={s.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.muted} value={discountDraft} onChangeText={setDiscountDraft} accessibilityLabel="Discount amount"/></> : null}
        {belowMin ? <Text style={{ color: colors.danger, fontSize: 13, fontWeight: "600" }}>That is below the lowest price ({formatMoney(minEach!, currency)}). Only the owner can sell this low.</Text> : null}
        <LabelText style={s.small}>The server checks your permissions, the lowest price and the discount limit before posting.</LabelText>
        <Button title="Apply" onPress={() => {
          if (!Number.isFinite(agreed) || agreed < 0) { Alert.alert("Invalid price", "Enter the agreed price as a number, 0 or more."); return; }
          if (agreed > list && !canOverride) { Alert.alert("Price too high", `You can agree a price up to the list price (${formatMoney(list, currency)}).`); return; }
          if (!Number.isFinite(disc) || disc < 0 || disc > agreed * line.quantity) { Alert.alert("Invalid discount", "Enter an amount between zero and this line’s total."); return; }
          setCart((c) => c.map((l) => l.key === discountProduct ? { ...l, unitPrice: Math.round(agreed * 100) / 100, discount: disc } : l)); setDiscountProduct(null);
        }}/>
        <Button title="Cancel" variant="secondary" onPress={() => setDiscountProduct(null)}/>
      </View>;
    })()}</Modal>
    <Modal visible={chargeOpen} transparent animationType="slide" onRequestClose={() => { if (!retryRequest) setChargeOpen(false); }}><Pressable onPress={() => { if (!retryRequest) setChargeOpen(false); }} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.64)" }}/><View style={{ backgroundColor: colors.cardSolid, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderColor: colors.line, borderWidth: 1, padding: 20, paddingBottom: 28, gap: 12 }}><LabelText style={s.title}>Confirm sale</LabelText><Text style={{ color: colors.fg, fontSize: 24, fontWeight: "800" }}>{formatMoney(retryRequest?.total ?? totals?.total ?? 0, currency)}</Text><Text style={s.small}>{retryRequest ? `Payment methods · ${retryRequest.method}` : "Choose payment method(s) and split amounts as needed"}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{!retryRequest ? snapshot?.payment_methods.filter((m) => m.kind !== "credit" || (can("sales.credit", branch?.id ?? null) && snapshot.settings.allow_credit_sales && !!customer?.allow_credit)).map((m) => { const chosen = paymentLines.some((line) => line.method.id === m.id); const lockedCash = m.kind === "cash" && snapshotLive && !cashSession; return <Pressable key={m.id} disabled={lockedCash} onPress={() => setPaymentLines((all) => {
            if (all.some((line) => line.method.id === m.id)) return all;
            const total = totals?.total ?? 0;
            const fresh = { method: m, amount: total, tendered: total, reference: "" };
            // One untouched line covering the whole sale: tapping another method switches to it.
            if (all.length === 1 && all[0]!.amount === total && !all[0]!.reference) return [fresh];
            // Otherwise split: the new method takes whatever is still unpaid.
            const remaining = Math.max(0, total - all.reduce((sum, line) => sum + line.amount, 0));
            return remaining > 0 ? [...all, { ...fresh, amount: remaining, tendered: remaining }] : [...all.map((l, i) => i === all.length - 1 ? { ...l, amount: Math.max(0, l.amount - Math.floor(l.amount / 2)), tendered: Math.max(0, l.amount - Math.floor(l.amount / 2)) } : l), { ...fresh, amount: Math.floor(all[all.length - 1]!.amount / 2), tendered: Math.floor(all[all.length - 1]!.amount / 2) }];
          })} style={{ padding: 10, minHeight: 44, justifyContent: "center", borderRadius: 16, backgroundColor: chosen ? colors.accent : colors.bgRaised, opacity: lockedCash ? 0.45 : 1 }}><Text style={{ color: chosen ? colors.onAccent : colors.fg }}>{m.name}</Text></Pressable>; }) : null}</View>{paymentLines.map((line, index) => <View key={line.method.id} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 10, gap: 8 }}><View style={s.row}><Text style={{ color: colors.fg, fontWeight: "700" }}>{line.method.name}</Text><Pressable disabled={!!retryRequest} onPress={() => setPaymentLines((all) => all.filter((_, i) => i !== index))}><Text style={{ color: colors.danger }}>Remove</Text></Pressable></View><Text style={s.small}>Amount paid by {line.method.name}</Text><Input style={s.input} keyboardType="decimal-pad" placeholder="Amount allocated to this method" placeholderTextColor={colors.muted} value={String(line.amount)} editable={!retryRequest} onChangeText={(v) => setPaymentLines((all) => all.map((x, i) => i === index ? { ...x, amount: Number(v) || 0, tendered: x.method.kind === "cash" ? Math.max(Number(v) || 0, x.tendered) : x.tendered } : x))} accessibilityLabel={`${line.method.name} amount`}/>{line.method.kind === "cash" ? <><Text style={s.small}>Cash received from customer{line.tendered > line.amount ? ` · change ${formatMoney(line.tendered - line.amount, currency)}` : ""}</Text><Input style={s.input} keyboardType="decimal-pad" placeholder="Cash tendered" placeholderTextColor={colors.muted} value={String(line.tendered)} editable={!retryRequest} onChangeText={(v) => setPaymentLines((all) => all.map((x, i) => i === index ? { ...x, tendered: Number(v) || 0 } : x))} accessibilityLabel="Cash tendered"/></> : line.method.requires_reference ? <><Text style={s.small}>{line.method.kind === "mobile_money" ? "Transaction ID from the customer's SMS" : "Transaction / approval ID"}</Text><Input style={s.input} placeholder={line.method.kind === "mobile_money" ? "Mobile money transaction ID *" : "Transaction ID *"} placeholderTextColor={colors.muted} value={line.reference} editable={!retryRequest} onChangeText={(v) => setPaymentLines((all) => all.map((x, i) => i === index ? { ...x, reference: v } : x))} accessibilityLabel={`${line.method.name} reference`}/></> : null}</View>)}{snapshotLive && !cashSession && snapshot?.payment_methods.some((m) => m.kind === "cash") ? <LabelText style={s.small}>Open a cash session before accepting cash online.</LabelText> : null}{!customer ? <LabelText style={s.small}>Credit requires selecting a customer with credit enabled.</LabelText> : null}{paymentValidation ? <Text style={s.small}>Paid {formatMoney(paymentValidation.paid, currency)} · Remaining {formatMoney(paymentValidation.remaining, currency)}{paymentValidation.change > 0 ? ` · Change ${formatMoney(paymentValidation.change, currency)}` : ""}</Text> : null}{paymentValidation && !paymentValidation.ok ? <Text style={{ color: colors.danger, fontSize: 12 }}>{paymentValidation.errors[0]}</Text> : null}<Banner text="The server rechecks permissions, discount limits, batch eligibility and FEFO allocation before posting. The request is saved locally before it is sent. If the connection drops, it can be retried or synced using the shared device outbox." tone="info"/><Button title={busy ? "Confirming…" : retryRequest ? "Retry pending sale" : "Confirm payment"} onPress={() => void sendSale()} loading={busy} disabled={retryRequest ? retryRequest.branchId !== branch?.id : !paymentValidation?.ok}/><Button title="Back to cart" variant="secondary" onPress={() => { if (!retryRequest) setChargeOpen(false); }} disabled={!!retryRequest}/></View></Modal>
    <Modal visible={!!receipt} transparent animationType="fade" onRequestClose={() => setReceipt(null)}><View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.68)", justifyContent: "center", padding: 18 }}><Card style={{ backgroundColor: colors.cardSolid, gap: 12 }}><View style={{ alignItems: "center", gap: 5 }}><Pill>{receipt?.status ?? "Completed online"}</Pill><LabelText style={s.title}>Sale complete</LabelText><Text style={s.muted}>Receipt {receipt?.number}</Text><Text style={{ color: colors.fg, fontSize: 25, fontWeight: "800" }}>{formatMoney(receipt?.total ?? 0, currency)}</Text></View><View style={{ borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line }}>{receipt?.lines.map((line, i) => <View key={`${line.name}-${i}`} style={s.row}><Text style={{ color: colors.fg, flex: 1 }}>{line.name} · {line.unit} × {line.quantity}</Text><Text style={{ color: colors.fg, fontVariant: ["tabular-nums"] }}>{formatMoney(line.total, currency)}</Text></View>)}</View><Text style={s.small}>{receipt?.status?.includes("offline") ? `Saved locally · ${receipt?.method} · pending sync` : `Payment recorded · ${receipt?.method} · server confirmed`}</Text><Button title="Print receipt" variant="secondary" onPress={() => void printReceipt()}/><Button title="Share receipt" variant="secondary" onPress={() => { if (!receipt) return; const body = [`PharmAxis · ${org?.name ?? "Pharmacy"}`, branch?.name ?? "", `Receipt ${receipt.number}`, ...receipt.lines.map((l) => `${l.name} · ${l.unit} × ${l.quantity} — ${formatMoney(l.total, currency)}`), `Total ${formatMoney(receipt.total, currency)}`, `Paid by ${receipt.method}`, receipt.status].filter(Boolean).join("\n"); void Share.share({ message: body }); }}/><Button title="Done" onPress={() => setReceipt(null)}/></Card></View></Modal>
  </View>;
}


/** Sell by Box, Strip or single unit: each option shows its price and how many are available. */
function UnitSheet({ product, units, currency, available, onAdd }: { product: Product | null; units: { id: string; name: string; factor: number; selling_price: number }[]; currency: string; available: number; onAdd: (unitId: string | null, qty: number) => void }) {
  const options = [...units].sort((a, b) => b.factor - a.factor).map((u) => ({ id: u.id as string | null, name: u.name, factor: u.factor, price: u.selling_price }))
    .concat(product ? [{ id: null, name: product.base_unit, factor: 1, price: product.selling_price }] : []);
  const [pick, setPick] = useState(0);
  const [qty, setQty] = useState(1);
  // Default to the largest pack that is actually in stock.
  const firstInStock = Math.max(0, options.findIndex((o) => Math.floor(available / o.factor) > 0));
  useEffect(() => { setPick(firstInStock); setQty(1); }, [product?.id, firstInStock]);
  const chosen = options[pick];
  const max = chosen ? Math.floor(available / chosen.factor) : 0;
  return (
    <View style={{ backgroundColor: colors.bgRaised, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 14 }}>
      <View><Text style={[s.title, { fontSize: 20 }]}>{product?.name}</Text><Text style={s.small}>{packBreakdown(available, units, product?.base_unit ?? "unit")} available</Text></View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map((o, i) => {
          const can = Math.floor(available / o.factor) > 0;
          return (
            <Pressable key={o.id ?? "base"} accessibilityRole="radio" accessibilityState={{ checked: pick === i, disabled: !can }} disabled={!can} onPress={() => { setPick(i); setQty(1); }}
              style={{ flex: 1, minHeight: 84, borderRadius: 16, padding: 10, justifyContent: "center", alignItems: "center", gap: 2, opacity: can ? 1 : 0.4, borderWidth: 2, borderColor: pick === i ? colors.navActive : colors.line, backgroundColor: pick === i ? colors.accentSoft : colors.card }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.fg, textTransform: "capitalize" }}>{o.name}</Text>
              <Text style={{ color: colors.fg, fontVariant: ["tabular-nums"] }}>{formatMoney(o.price, currency)}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{o.factor > 1 ? `${o.factor} ${product?.base_unit ?? "units"}` : "single"}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "center" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fewer" onPress={() => setQty((q) => Math.max(1, q - 1))} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}><Icon name="minus" color={colors.fg} size={22} /></Pressable>
        <Input value={String(qty)} onChangeText={(v) => setQty(Math.max(1, Math.min(max || 1, Number(v.replace(/\D/g, "")) || 1)))} keyboardType="number-pad" accessibilityLabel="Quantity" style={{ width: 80, height: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.outline, textAlign: "center", fontSize: 22, fontWeight: "600", color: colors.fg }} />
        <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => setQty((q) => Math.min(max || 1, q + 1))} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}><Icon name="plus" color={colors.fg} size={22} /></Pressable>
      </View>
      <Button title={chosen ? `Add ${qty} ${chosen.name}${qty === 1 ? "" : "s"} · ${formatMoney(chosen.price * qty, currency)}` : "Add"} disabled={!chosen || max < 1} onPress={() => chosen && onAdd(chosen.id, qty)} />
    </View>
  );
}
