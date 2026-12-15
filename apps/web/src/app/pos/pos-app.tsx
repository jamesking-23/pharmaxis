"use client";
import Link from "next/link";
import { scanBeep } from "@/lib/beep";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Archive,
  Camera,
  CloudOff,
  Minus,
  PauseCircle,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  AlertTriangle,
  Trash2,
  User,
  Wifi,
} from "lucide-react";
import {
  allocateOffline,
  businessDate,
  computeCart,
  formatMoney,
  formatOfflineReceiptNumber,
  offlineAvailable,
  parseDbError,
  type OutboxOp,
  packBreakdown,
} from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/toast";
import { Logo } from "@/components/shell/logo";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { getMeta, setMeta, type Cart, type CartLine, type HeldCart, type LocalBatch, type LocalPaymentMethod, type LocalProduct, type LocalReceipt, type LocalUnit, type ReceiptPrintData } from "@/pos/db";
import { applyLocalAllocations, isNetworkError, nextReceiptSeq, pendingSoldByBatch } from "@/pos/engine";
import { usePosEngine } from "./use-pos-engine";
import { CustomerPicker, HeldDrawer, PaymentModal, ReceiptModal, RxPicker, SessionControls, SyncDrawer, CameraScanner, type PaymentDraft, type PosSession } from "./pos-ui";
import { AutoInfo } from "@/components/ui/info-tip";
import { HelpButton } from "@/components/help/help-button";

export interface PosContext {
  org: { id: string; name: string; currency: string; timezone: string };
  branch: { id: string; name: string; code: string; address: string | null; phone: string | null };
  branches: { id: string; name: string }[];
  user: { id: string; name: string };
  perms: {
    discount: boolean;
    overridePrice: boolean;
    credit: boolean;
    dispense: boolean;
    manageSession: boolean;
    manageDevices: boolean;
    manageCustomers: boolean;
    viewCustomers: boolean;
    viewPrescriptions: boolean;
    viewSales: boolean;
    isOwner: boolean;
  };
}

interface Settings {
  enforce_prescription_link?: boolean;
  min_days_to_expiry_for_sale?: number;
  max_discount_pct?: number;
  receipt_header?: string | null;
  receipt_footer?: string | null;
  receipt_slogan?: string | null;
  allow_credit_sales?: boolean;
}

async function readLocal(db: ReturnType<typeof usePosEngine>["db"]) {
  const [allBatches, allUnits, methods, settings, sold] = await Promise.all([db.batches.toArray(), db.units.toArray(), db.paymentMethods.toArray(), getMeta<Settings>(db, "settings"), pendingSoldByBatch(db)]);
  const batches = new Map<string, LocalBatch[]>();
  for (const b of allBatches) batches.set(b.product_id, [...(batches.get(b.product_id) ?? []), b]);
  const units = new Map<string, LocalUnit[]>();
  for (const u of allUnits) units.set(u.product_id, [...(units.get(u.product_id) ?? []), u]);
  return { batches, units, methods, settings: settings ?? {}, sold };
}

const emptyCart = (): Cart => ({ id: crypto.randomUUID(), lines: [], customer: null, note: "", created_at: new Date().toISOString() });

const letterOf = (name: string) => { const c = name.trim().charAt(0).toUpperCase(); return c >= "A" && c <= "Z" ? c : "#"; };
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

export function PosApp({ context }: { context: PosContext }) {
  const { org, branch, user, perms } = context;
  const engine = usePosEngine(org.id, branch.id);
  const { db } = engine;
  const toast = useToast();
  const cur = org.currency;
  const money = (n: number) => formatMoney(n, cur);

  const [cart, setCartState] = useState<Cart>(emptyCart);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocalProduct[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [batches, setBatches] = useState<Map<string, LocalBatch[]>>(new Map());
  const [units, setUnits] = useState<Map<string, LocalUnit[]>>(new Map());
  const [pendingSold, setPendingSold] = useState<Record<string, number>>({});
  const [methods, setMethods] = useState<LocalPaymentMethod[]>([]);
  const [settings, setSettings] = useState<Settings>({});
  const [session, setSession] = useState<PosSession | null>(null);
  const [modal, setModal] = useState<null | "pay" | "customer" | "held" | "sync" | "receipt" | "scan">(null);
  // Phones show one pane at a time (products or cart); tablets and desktops show both side by side.
  const [pane, setPane] = useState<"products" | "cart">("products");
  const [rxFor, setRxFor] = useState<LocalProduct | null>(null);
  const [lastReceipt, setLastReceipt] = useState<LocalReceipt | null>(null);
  const [completing, setCompleting] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const enterBusy = useRef(false);
  const cameraBusy = useRef(false);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const today = businessDate(new Date(), org.timezone);

  // ------------------------------------------------------------ local data
  const applyLocal = useCallback((d: Awaited<ReturnType<typeof readLocal>>) => {
    setBatches(d.batches);
    setUnits(d.units);
    setMethods(d.methods);
    setSettings(d.settings);
    setPendingSold(d.sold);
  }, []);
  const loadLocal = useCallback(() => readLocal(db).then(applyLocal), [db, applyLocal]);
  useEffect(() => {
    if (!engine.ready) return;
    let alive = true;
    readLocal(db).then((d) => alive && applyLocal(d));
    return () => {
      alive = false;
    };
  }, [engine.ready, engine.version, engine.pending, db, applyLocal]);

  // Restore an interrupted transaction (crash, refresh, power cut).
  useEffect(() => {
    if (!engine.ready) return;
    getMeta<Cart>(db, "current_cart").then((c) => {
      if (c && c.lines.length) {
        setCartState(c);
        toast.info("Recovered the sale that was in progress");
      }
    });
    getMeta<PosSession | null>(db, `cash_session_${user.id}`).then((s) => s && setSession(s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.ready, db, user.id]);

  const setCart = useCallback(
    (updater: (c: Cart) => Cart) => {
      setCartState((c) => {
        const next = updater(c);
        void setMeta(db, "current_cart", next);
        return next;
      });
    },
    [db],
  );

  // The cashier's open cash session, opened automatically (0 float) when there is none.
  // After a cashier closes their session, the next one opens on their next visit to the POS, not straight away.
  const closedThisVisit = useRef(false);
  const fetchSession = useCallback(async (): Promise<PosSession | null> => {
    const sb = getBrowserSupabase();
    let s: PosSession | null = null;
    if (perms.manageSession && !closedThisVisit.current) {
      const { data, error } = await sb.rpc("ensure_cash_session", { p_branch: branch.id, p_device: engine.device?.id });
      if (!error && data) {
        const d = data as unknown as PosSession & { opened_now: boolean };
        s = { id: d.id, session_number: d.session_number, opening_float: Number(d.opening_float), auto_opened: d.auto_opened };
        if (d.opened_now) toast.info(`Cash session ${d.session_number} opened automatically`, "Cash is ready. If the drawer already has cash in it, set the starting cash from the session button.");
      }
    }
    if (!s) {
      const { data } = await sb.from("cash_sessions").select("id, session_number, opening_float, auto_opened").eq("branch_id", branch.id).eq("opened_by", user.id).eq("status", "open").maybeSingle();
      s = data ? { id: data.id, session_number: data.session_number, opening_float: Number(data.opening_float), auto_opened: data.auto_opened } : null;
    }
    await setMeta(db, `cash_session_${user.id}`, s);
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch.id, user.id, db, perms.manageSession, engine.device?.id]);
  const loadSession = useCallback((closed?: boolean) => {
    if (closed) closedThisVisit.current = true;
    if (engine.online) void fetchSession().then(setSession);
  }, [engine.online, fetchSession]);
  useEffect(() => {
    if (!engine.ready || !engine.online) return;
    let alive = true;
    fetchSession().then((s) => alive && setSession(s));
    return () => {
      alive = false;
    };
  }, [engine.ready, engine.online, fetchSession]);

  // ------------------------------------------------------------ stock
  const allocationPct = engine.online ? 100 : (engine.device?.offline_allocation_pct ?? 100);
  const minDays = settings.min_days_to_expiry_for_sale ?? 0;
  const inCartByBatch = useMemo(() => {
    // Quantities already in this cart reduce what can still be added.
    const m: Record<string, number> = { ...pendingSold };
    for (const l of cart.lines) {
      const { allocations } = allocateOffline(batches.get(l.product_id) ?? [], m, l.quantity * l.factor, today, allocationPct, minDays);
      for (const a of allocations) if (a.batchId) m[a.batchId] = (m[a.batchId] ?? 0) + a.qty;
    }
    return m;
  }, [cart.lines, batches, pendingSold, today, allocationPct, minDays]);
  const available = useCallback(
    (productId: string) => offlineAvailable(batches.get(productId) ?? [], pendingSold, today, allocationPct, minDays).total,
    [batches, pendingSold, today, allocationPct, minDays],
  );
  const restrictedQty = useCallback(
    (productId: string) => (batches.get(productId) ?? []).filter((b) => b.status !== "available" || (b.expiry_date && b.expiry_date <= today)).reduce((s, b) => s + b.qty_on_hand, 0),
    [batches, today],
  );

  // ------------------------------------------------------------ search
  const [resultsFor, setResultsFor] = useState("");
  // Products that can be sold right now come before out-of-stock ones (read through a ref so
  // adding to the cart does not re-run the search and reset the keyboard selection).
  const availableRef = useRef(available);
  useEffect(() => {
    availableRef.current = available;
  }, [available]);
  const stockLoaded = batches.size > 0;
  // Items in this sale that need more units than this terminal's stock picture shows
  // (several lines of one product count together). The server stays the authority at payment.
  const shortages = useMemo(() => {
    const m = new Map<string, { name: string; need: number; have: number; short: number }>();
    if (!stockLoaded) return m;
    for (const l of cart.lines) {
      const cur = m.get(l.product_id) ?? { name: l.name, need: 0, have: Math.max(0, available(l.product_id)), short: 0 };
      cur.need += l.quantity * l.factor;
      cur.short = Math.max(0, cur.need - cur.have);
      m.set(l.product_id, cur);
    }
    for (const [k, v] of m) if (v.short <= 0) m.delete(k);
    return m;
  }, [cart.lines, available, stockLoaded]);
  const shortList = [...shortages.values()];
  const runSearch = useCallback(
    async (raw: string): Promise<LocalProduct[]> => {
      const term = raw.trim().toLowerCase();
      const inStock = (p: LocalProduct) => Number(availableRef.current(p.id) <= 0);
      if (!term) {
        // Browsing: every product, A–Z with sellable ones first in each letter; the list is paged and
        // can be narrowed by the A–Z bar.
        const all = await db.products.orderBy("name").toArray();
        return all.sort((a, b) => inStock(a) - inStock(b));
      }
      const words = term.split(/\s+/);
      const matches = await db.products.filter((p) => words.every((w) => p.search.includes(w))).limit(60).toArray();
      matches.sort((a, b) => Number(!a.name.toLowerCase().startsWith(term)) - Number(!b.name.toLowerCase().startsWith(term)) || inStock(a) - inStock(b) || a.name.localeCompare(b.name));
      return matches;
    },
    [db],
  );
  // Browse (no search text): A–Z letter filter and paging.
  const BROWSE_PAGE = 100;
  const [letter, setLetter] = useState<string | null>(null);
  const [browseLimit, setBrowseLimit] = useState(BROWSE_PAGE);
  const listRef = useRef<HTMLDivElement>(null);
    const browsing = !query.trim();
  const browseAll = useMemo(() => (browsing ? results : []), [browsing, results]);
  const letters = useMemo(() => new Set(browseAll.map((p) => letterOf(p.name))), [browseAll]);
  // Already A–Z with sellable products first (runSearch); a letter keeps that order.
  const browseList = useMemo(() => (letter ? browseAll.filter((p) => letterOf(p.name) === letter) : browseAll), [browseAll, letter]);
  const shown = browsing ? browseList.slice(0, browseLimit) : results;
  const pickLetter = (l: string | null) => { setLetter(l); setBrowseLimit(BROWSE_PAGE); listRef.current?.scrollTo({ top: 0 }); };

  useEffect(() => {
    let alive = true;
    runSearch(query).then((r) => {
      if (!alive) return;
      setResults(r);
      setResultsFor(query);
      setActiveIdx(0);
    });
    return () => {
      alive = false;
    };
  }, [query, runSearch, engine.version, stockLoaded]);

  // ------------------------------------------------------------ cart operations
  const addProduct = useCallback(
    async (p: LocalProduct, unitId: string | null = null, rx?: { id: string; label: string }) => {
      const needsRx = (p.prescription_class === "prescription_only" || p.prescription_class === "controlled") && settings.enforce_prescription_link !== false;
      if (needsRx && !rx) {
        if (!engine.online) return toast.error("Prescription required", "Prescription-only medicines cannot be dispensed while offline.");
        if (!perms.dispense) return toast.error("Prescription required", "Only an authorised dispenser can sell this product.");
        setRxFor(p);
        return;
      }
      const unit = unitId ? (units.get(p.id) ?? []).find((u) => u.id === unitId) : null;
      const factor = unit?.factor ?? 1;
      // Sellable quantity left after pending offline sales and what is already in this cart.
      const free = offlineAvailable(batches.get(p.id) ?? [], inCartByBatch, today, allocationPct, minDays).total;
      if (free < factor) {
        const restricted = restrictedQty(p.id);
        if (engine.online) {
          // The local picture may be minutes old (e.g. goods just received); the server decides at payment.
          toast.info(`${p.name}: none in this terminal's stock picture`, restricted ? `${restricted} units are blocked (expired, quarantined or recalled). Availability is confirmed at payment.` : "Availability is confirmed by the server at payment.");
        } else if (!confirm(`This terminal's offline stock estimate shows no ${p.name} available${restricted ? ` (${restricted} blocked units)` : ""}. Sell anyway? The sale will be flagged for review when it syncs.`)) {
          return;
        }
      }
      setCart((c) => {
        const existing = c.lines.find((l) => l.product_id === p.id && l.unit_id === (unit?.id ?? null) && !rx && !l.prescription_item_id);
        if (existing) return { ...c, lines: c.lines.map((l) => (l.key === existing.key ? { ...l, quantity: l.quantity + 1 } : l)) };
        const price = unit?.selling_price ?? p.selling_price;
        const line: CartLine = {
          key: crypto.randomUUID(),
          product_id: p.id,
          name: p.name,
          unit_id: unit?.id ?? null,
          unit_name: unit?.name ?? p.base_unit,
          factor,
          quantity: 1,
          list_price: price,
          min_price: p.min_price != null ? Math.round(Number(p.min_price) * factor * 100) / 100 : null,
          unit_price: price,
          discount_amount: 0,
          tax_rate_pct: p.tax_rate_pct,
          tax_inclusive: p.tax_inclusive,
          prescription_class: p.prescription_class,
          prescription_item_id: rx?.id ?? null,
          prescription_label: rx?.label ?? null,
          preferred_batch_id: null,
        };
        return { ...c, lines: [...c.lines, line] };
      });
      setQuery("");
      searchRef.current?.focus();
    },
    [settings.enforce_prescription_link, engine.online, perms.dispense, units, inCartByBatch, batches, today, allocationPct, minDays, restrictedQty, setCart, toast],
  );

  const scan = useCallback(
    async (code: string) => {
      const bc = await db.barcodes.get(code.trim());
      if (!bc) return false;
      const p = await db.products.get(bc.product_id);
      if (!p) return false;
      scanBeep();
      await addProduct(p, bc.unit_id);
      return true;
    },
    [db, addProduct],
  );

  const updateLine = (key: string, patch: Partial<CartLine>) => setCart((c) => ({ ...c, lines: c.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));
  const removeLine = (key: string) => setCart((c) => ({ ...c, lines: c.lines.filter((l) => l.key !== key) }));

  const totals = useMemo(() => {
    try {
      return computeCart(cart.lines.map((l) => ({ quantity: l.quantity, unitPrice: l.unit_price, discountAmount: l.discount_amount, taxRatePct: l.tax_rate_pct, taxInclusive: l.tax_inclusive })));
    } catch {
      return null;
    }
  }, [cart.lines]);

  // ------------------------------------------------------------ hold / resume
  const holdCart = async () => {
    if (!cart.lines.length) return;
    const label = cart.customer?.name ?? `Held ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
    await db.held.put({ ...cart, label, held_at: new Date().toISOString(), user_id: user.id } as HeldCart);
    setCart(() => emptyCart());
    toast.success("Sale held", label);
  };
  const resumeHeld = async (h: HeldCart) => {
    if (cart.lines.length) await holdCart();
    await db.held.delete(h.id);
    setCart(() => ({ id: h.id, lines: h.lines, customer: h.customer, note: h.note, created_at: h.created_at }));
    setModal(null);
  };

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal && e.key !== "Escape") return;
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "F4") { e.preventDefault(); setModal("customer"); }
      if (e.key === "F8") { e.preventDefault(); void holdCart(); }
      if (e.key === "F9" || e.key === "F12") { e.preventDefault(); if (cart.lines.length) setModal("pay"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------ complete sale
  const complete = async (draft: PaymentDraft) => {
    if (!totals) return;
    setCompleting(true);
    try {
      const txn = crypto.randomUUID();
      // Local FEFO allocation: preferred batch for the server + local stock decrement + receipt.
      const running: Record<string, number> = { ...pendingSold };
      const localAllocs: { batch_id: string; qty: number }[] = [];
      const items = cart.lines.map((l) => {
        const { allocations } = allocateOffline(batches.get(l.product_id) ?? [], running, l.quantity * l.factor, today, allocationPct, minDays);
        for (const a of allocations) if (a.batchId) { running[a.batchId] = (running[a.batchId] ?? 0) + a.qty; localAllocs.push({ batch_id: a.batchId, qty: a.qty }); }
        return {
          product_id: l.product_id,
          unit_id: l.unit_id,
          quantity: l.quantity,
          unit_price: l.unit_price,
          discount_amount: l.discount_amount,
          batch_id: l.preferred_batch_id ?? allocations[0]?.batchId ?? null,
          prescription_item_id: l.prescription_item_id,
        };
      });
      const payments = draft.payments.map((p) => ({ payment_method_id: p.method.id, amount: p.amount, tendered: p.method.kind === "cash" ? p.tendered : undefined, reference: p.reference || undefined }));
      const base = { client_txn_id: txn, branch_id: branch.id, device_id: engine.device?.id ?? null, cash_session_id: session?.id ?? null, customer_id: cart.customer?.id ?? null, notes: cart.note || undefined, items, payments };
      const print = (number: string, offline: boolean): ReceiptPrintData => ({
        orgName: org.name, branchName: branch.name, branchAddress: branch.address, header: settings.receipt_header, slogan: settings.receipt_slogan, footer: settings.receipt_footer,
        number, at: new Date().toISOString(), cashier: user.name, customer: cart.customer?.name, currency: cur,
        lines: cart.lines.map((l, i) => ({ name: l.name, qty: l.quantity, unit: l.unit_name, price: l.unit_price, discount: l.discount_amount, total: totals.lines[i]!.lineTotal })),
        subtotal: totals.subtotal, discount: totals.discountTotal, tax: totals.taxTotal, total: totals.total,
        payments: draft.payments.map((p) => ({ name: p.method.name, amount: p.amount, reference: p.reference })), change: draft.change, offline,
      });

      let online = engine.online;
      if (online) {
        try {
          const { data, error } = await Promise.race([
            getBrowserSupabase().rpc("complete_sale", { p: { ...base, origin: "online" } }),
            new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout: server did not respond")), 20_000)),
          ]);
          if (error) throw error;
          const res = data as { sale_id: string; sale_number: string };
          const receipt: LocalReceipt = { client_txn_id: txn, receipt_number: res.sale_number, created_at: new Date().toISOString(), status: "synced", server_sale_id: res.sale_id, origin: "online", payload: base, print: print(res.sale_number, false) };
          await db.receipts.put(receipt);
          await applyLocalAllocations(db, localAllocs);
          finishSale(receipt);
          // Pull the server's stock picture so quantities shown match what was just sold.
          void engine.sync({ snapshot: true });
          return;
        } catch (e) {
          if (!isNetworkError(e)) {
            const f = parseDbError(e);
            if (f.token === "insufficient_stock") {
              // Name the items: from this terminal's stock picture, refreshed so the cart marks them.
              void engine.sync({ snapshot: true });
              toast.error(
                "Sale not completed — not enough stock",
                shortList.length
                  ? shortList.map((x) => `${x.name}: ${x.short} unit${x.short === 1 ? "" : "s"} short`).join(" · ")
                  : `Stock changed since this screen last updated${f.detail ? ` (${f.detail})` : ""}. The cart is refreshing; items that are short will be marked in red.`,
              );
              return;
            }
            toast.error("Sale not completed", f.detail ? `${f.message} (${f.detail})` : f.message);
            return;
          }
          online = false;
          engine.patch({ online: false });
        }
      }

      // Offline path — durable outbox. The same client_txn_id makes a retry of a sale that
      // actually reached the server resolve as a duplicate instead of a second sale.
      if (!engine.device) {
        toast.error("Cannot sell offline", "This terminal is not registered for offline sales. Reconnect, or ask a manager to register it.");
        return;
      }
      const seq = await nextReceiptSeq(db);
      const number = formatOfflineReceiptNumber(branch.code, engine.device.code, seq);
      const payload = { ...base, origin: "offline", sold_at: new Date().toISOString(), receipt_number: number, offline_cashier_id: user.id, local_allocations: localAllocs };
      const op: OutboxOp = { op_id: txn, type: "sale.complete", payload, created_at: new Date().toISOString(), device_id: engine.device.id, branch_id: branch.id, user_id: user.id, status: "pending", attempts: 0 };
      const receipt: LocalReceipt = { client_txn_id: txn, receipt_number: number, created_at: op.created_at, status: "pending", origin: "offline", payload, print: print(number, true) };
      await db.transaction("rw", [db.outbox, db.receipts], async () => {
        await db.outbox.put(op);
        await db.receipts.put(receipt);
      });
      finishSale(receipt);
      void engine.refreshCounts();
    } finally {
      setCompleting(false);
    }
  };

  const finishSale = (receipt: LocalReceipt) => {
    setCart(() => emptyCart());
    setLastReceipt(receipt);
    setModal("receipt");
    void loadLocal();
    toast.success(receipt.origin === "offline" ? "Sale saved offline" : "Sale completed", receipt.receipt_number);
  };

  // ------------------------------------------------------------ render
  const snapshotAge = engine.snapshotAt ? Math.round((clock - Date.parse(engine.snapshotAt)) / 60000) : null;
  const cashRequired = engine.online && perms.manageSession && !session;

  return (
    <div className="flex h-dvh flex-col bg-cloud">
      <h1 className="sr-only">Point of Sale</h1>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-gold-500/25 bg-forest-900 bg-[radial-gradient(60%_140%_at_0%_0%,#145040,transparent_70%)] px-4 text-ivory">
        <Link href="/dashboard" className="flex items-center gap-2 rounded px-1.5 py-1 text-ivory/80 transition-colors hover:bg-white/10 hover:text-ivory" title="Back to PharmAxis">
          <ArrowLeft className="size-4" />
          <Logo className="size-6" />
        </Link>
        <div className="min-w-0 leading-tight">
          <p className="display truncate text-lg leading-5">{branch.name}</p>
          <p className="truncate text-2xs text-ivory/60">{user.name}{engine.device ? ` · ${engine.device.name} (${engine.device.code})` : " · terminal not registered"}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span data-tour="pos-session" className="inline-flex"><SessionControls online={engine.online} session={session} canManage={perms.manageSession} branchId={branch.id} deviceId={engine.device?.id ?? null} currency={cur} onChange={loadSession} /></span>
          <button data-tour="pos-sync" onClick={() => setModal("sync")} className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium", engine.online ? "bg-white/10 hover:bg-white/15" : "bg-warning-600 text-forest-950")} title="Synchronisation status">
            {engine.syncing ? <RefreshCw className="size-3.5 animate-spin" /> : engine.online ? <Wifi className="size-3.5" /> : <CloudOff className="size-3.5" />}
            {engine.online ? "Online" : "Offline"}
            {engine.pending > 0 && <span className="rounded bg-warning-600 px-1.5 text-forest-950">{engine.pending} pending</span>}
            {engine.rejected > 0 && <span className="rounded bg-danger-600 px-1.5 text-white">{engine.rejected} failed</span>}
          </button>
          <button onClick={() => setModal("held")} className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium hover:bg-white/10" title="Held sales (F8 to hold)">
            <Archive className="size-3.5" /> <span className="hidden sm:inline">Held</span>
          </button>
          {perms.viewSales && <Link href="/sales" className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium hover:bg-white/10"><Receipt className="size-3.5" /> <span className="hidden sm:inline">Sales</span></Link>}
          <HelpButton tone="dark" />
        </div>
      </header>

      {!engine.online && (
        <div className="flex items-center gap-2 border-b border-warning-600/30 bg-warning-50 px-4 py-1.5 text-xs text-warning-700">
          <CloudOff className="size-3.5" />
          Offline — sales are saved on this terminal and will sync automatically. Stock shown is this terminal&apos;s estimate{allocationPct < 100 ? ` (${allocationPct}% offline allocation)` : ""}, not the central figure.
          {snapshotAge != null && snapshotAge > 60 * 12 && <span className="font-semibold"> Product data is {Math.round(snapshotAge / 60)}h old.</span>}
        </div>
      )}
      {engine.error && <div className="border-b border-danger-600/30 bg-danger-50 px-4 py-1.5 text-xs text-danger-700">{engine.error}</div>}

      <div className="flex min-h-0 flex-1">
        {/* Products */}
        <section className={cn("min-w-0 flex-1 flex-col p-3 sm:p-4 md:flex", pane === "cart" ? "hidden" : "flex")}>
          <div className="relative" data-tour="pos-search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-faint" />
            <input
              ref={searchRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, results.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, 0)); }
                if (e.key === "Enter") {
                  e.preventDefault();
                  // One scan = one item. Scanners can send Enter twice (CR + LF) before React re-renders,
                  // so read the field itself and ignore Enter while the previous one is still being handled.
                  const field = e.currentTarget;
                  const q = field.value;
                  if (enterBusy.current || !q.trim()) return;
                  enterBusy.current = true;
                  try {
                    // Barcode scanners type the code then Enter. Clear the field itself straight away: a second
                    // Enter can arrive after the scan finishes but before React re-renders the emptied query.
                    if (await scan(q)) { field.value = ""; setQuery(""); return; }
                    // Never act on results computed for an earlier query (fast typing / scanners).
                    const list = resultsFor === q ? results : await runSearch(q);
                    const p = list[resultsFor === q ? activeIdx : 0];
                    if (p) await addProduct(p);
                    else toast.error("Not found", `No product or barcode matches “${q}”.`);
                  } finally {
                    enterBusy.current = false;
                  }
                }
                if (e.key === "Escape") setQuery("");
              }}
              disabled={!engine.snapshotAt}
              placeholder={engine.snapshotAt ? "Scan barcode or search medicine name, generic or code…  (F2)" : "Downloading product data to this terminal…"}
              className="h-13 w-full rounded-xl border border-line-strong bg-white pl-11 pr-28 text-base shadow-card transition-[border-color,box-shadow] placeholder:text-faint focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15"
              aria-label="Search products or scan a barcode"
            />
            <span className="absolute right-24 top-1/2 -translate-y-1/2"><AutoInfo label="Search products or scan a barcode" /></span>
            {"BarcodeDetector" in (typeof window !== "undefined" ? window : {}) && (
              <button onClick={() => setModal("scan")} className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
                <Camera className="size-4" /> Camera
              </button>
            )}
          </div>
          {!engine.ready || (!engine.snapshotAt && engine.syncing) ? (
            <p className="mt-10 text-center text-sm text-muted">Loading product data…</p>
          ) : !engine.snapshotAt ? (
            <div className="mt-10 text-center text-sm text-muted">Product data has not been downloaded to this terminal yet. Connect to the internet once to start selling.</div>
          ) : (
            <>
            {browsing && browseAll.length > 0 && (
              <nav aria-label="Browse products by first letter" className="mt-3 flex flex-wrap items-center gap-1">
                <button type="button" onClick={() => pickLetter(null)} aria-pressed={letter === null}
                  className={cn("h-7 rounded-md px-2 text-xs font-semibold", letter === null ? "bg-forest-900 text-ivory" : "text-ink-2 hover:bg-brand-50")}>All</button>
                {LETTERS.map((l) => {
                  const has = letters.has(l);
                  return (
                    <button key={l} type="button" disabled={!has} onClick={() => pickLetter(l)} aria-pressed={letter === l} aria-label={l === "#" ? "Names starting with a number or symbol" : `Names starting with ${l}`}
                      className={cn("h-7 min-w-7 rounded-md px-1 text-xs font-semibold tabular", letter === l ? "bg-forest-900 text-ivory" : has ? "text-ink-2 hover:bg-brand-50" : "cursor-default text-faint/50")}>{l}</button>
                  );
                })}
              </nav>
            )}
            <div ref={listRef} className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-xl border border-line bg-white shadow-card">
              {shown.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">{browsing ? (letter ? `No products start with ${letter}.` : "No products yet.") : <>No products match “{query}”.</>}</p>
              ) : (
                <>
                <ul className="divide-y divide-line">
                  {shown.map((p, i) => {
                    const qty = available(p.id);
                    const restricted = restrictedQty(p.id);
                    const rx = p.prescription_class === "prescription_only" || p.prescription_class === "controlled";
                    const pu = units.get(p.id) ?? [];
                    return (
                      <li key={p.id} className={cn("flex items-center gap-3 border-l-[3px] px-4 py-2.5 transition-colors", i === activeIdx && query ? "border-gold-500 bg-brand-50" : "border-transparent hover:bg-paper")}>
                        <button className="min-w-0 flex-1 text-left" onClick={() => addProduct(p)}>
                          <span className="flex items-center gap-2">
                            <span data-product-name className="line-clamp-2 text-sm font-semibold text-ink lg:truncate">{p.name}</span>
                            {rx && <Badge tone={p.prescription_class === "controlled" ? "danger" : "warning"}>Rx</Badge>}
                          </span>
                          <span className="block truncate text-xs text-muted">{[p.generic_name, p.strength, p.sku].filter(Boolean).join(" · ")}</span>
                        </button>
                        <span className="w-20 text-right sm:w-28">
                          <span className={cn("block text-sm font-semibold tabular", qty === 0 ? "text-danger-700" : "text-ink")}>{qty} <span className="text-xs font-normal text-muted">{p.base_unit}</span></span>
                          {pu.length > 0 && qty > 0 && <span className="block truncate text-2xs text-muted" title="In packs">{packBreakdown(qty, pu, p.base_unit)}</span>}
                          {restricted > 0 && <span className="block text-2xs text-warning-700">{restricted} blocked</span>}
                        </span>
                        <span className="w-24 text-right text-sm font-semibold tabular sm:w-28">{money(p.selling_price)}</span>
                        {pu.length > 0 && (
                          <span className="flex gap-1">
                            {pu.map((u) => (
                              <button key={u.id} onClick={() => addProduct(p, u.id)} className="rounded-md border border-line-strong px-2 py-1 text-2xs font-semibold text-ink-2 transition-colors hover:border-brand-600 hover:bg-brand-50 hover:text-brand-700" title={`${u.name} of ${u.factor} — ${money(u.selling_price)}`}>
                                +{u.name} <span className="font-normal text-muted">{money(u.selling_price)}</span>
                              </button>
                            ))}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {browsing && browseList.length > shown.length && (
                  <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted">
                    <span>Showing {shown.length} of {browseList.length}{letter ? ` starting with ${letter}` : ""}</span>
                    <Button size="sm" variant="secondary" onClick={() => setBrowseLimit((n) => n + BROWSE_PAGE)}>Show {Math.min(BROWSE_PAGE, browseList.length - shown.length)} more</Button>
                  </div>
                )}
                </>
              )}
            </div>
            </>
          )}
          <p className="mt-2 hidden text-2xs text-muted md:block">F2 search · F4 customer · F8 hold · F9 pay · Expired, recalled and quarantined batches are never offered.</p>
          {/* Phone: sticky summary that opens the cart */}
          <button type="button" onClick={() => setPane("cart")} className="mt-3 flex h-14 shrink-0 items-center justify-between rounded-xl bg-forest-900 px-4 text-ivory shadow-pop md:hidden" aria-label="View cart">
            <span className="text-left leading-tight">
              <span className="block text-2xs font-bold uppercase tracking-[0.14em] text-gold-300">Cart · {cart.lines.length} item{cart.lines.length === 1 ? "" : "s"}</span>
              <span className="block text-lg font-extrabold tabular">{totals ? money(totals.total) : money(0)}</span>
            </span>
            <span className="rounded-lg bg-gold-500 px-3 py-2 text-sm font-extrabold text-forest-950">View cart</span>
          </button>
        </section>

        {/* Cart */}
        <aside className={cn("w-full shrink-0 flex-col bg-white md:flex md:w-[360px] md:border-l md:border-line md:shadow-[-12px_0_32px_-24px_rgb(11_46_36/0.35)] lg:w-[440px]", pane === "products" ? "hidden" : "flex")}>
          <button type="button" onClick={() => setPane("products")} className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-sm font-semibold text-brand-700 md:hidden">
            <ArrowLeft className="size-4" /> Back to products
          </button>
          <button data-tour="pos-customer" onClick={() => setModal("customer")} className="flex items-center gap-2 border-b border-line px-4 py-3 text-left hover:bg-cloud">
            <User className="size-4 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{cart.customer?.name ?? "Walk-in customer"}</span>
              <span className="block text-xs text-muted">{cart.customer ? cart.customer.phone ?? "Customer selected" : "Select customer (F4)"}</span>
            </span>
            {cart.customer && <span onClick={(e) => { e.stopPropagation(); setCart((c) => ({ ...c, customer: null, lines: c.lines.filter((l) => !l.prescription_item_id) })); }} className="text-xs text-muted hover:text-danger-700">Clear</span>}
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto" data-tour="pos-cart">
            {cart.lines.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <ScanIcon />
                <p className="mt-3 text-sm font-medium">Scan or search to add items</p>
                <p className="mt-1 text-xs text-muted">The earliest-expiring sellable batch is used automatically.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {cart.lines.map((l, i) => (
                  <CartRow key={l.key} line={l} shortage={shortages.get(l.product_id)} totals={totals?.lines[i]} currency={cur} perms={perms} maxDiscountPct={settings.max_discount_pct ?? 10} onChange={(p) => updateLine(l.key, p)} onRemove={() => removeLine(l.key)} />
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-line bg-paper p-4">
            {shortList.length > 0 && (
              <div role="alert" data-testid="stock-shortages" className="mb-3 rounded-md border border-danger-600/25 bg-danger-50 px-3 py-2 text-xs text-danger-700">
                <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-3.5" aria-hidden /> {shortList.length === 1 ? "1 item is" : `${shortList.length} items are`} short of stock</p>
                <ul className="mt-1 space-y-0.5">
                  {shortList.map((x) => <li key={x.name}>{x.name}: {x.short} unit{x.short === 1 ? "" : "s"} short (only {x.have} in stock)</li>)}
                </ul>
                {engine.online && <p className="mt-1 text-danger-700/80">Reduce or remove these before paying, or receive more stock.</p>}
              </div>
            )}
            {totals && (
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between text-muted"><dt>Subtotal</dt><dd className="tabular">{money(totals.subtotal)}</dd></div>
                {totals.discountTotal > 0 && <div className="flex justify-between text-muted"><dt>Discount</dt><dd className="tabular">−{money(totals.discountTotal)}</dd></div>}
                {totals.taxTotal > 0 && <div className="flex justify-between text-muted"><dt>Tax (included)</dt><dd className="tabular">{money(totals.taxTotal)}</dd></div>}
                <div className="flex items-baseline justify-between border-t border-line pt-2"><dt className="eyebrow">Total</dt><dd className="text-[1.75rem] font-extrabold leading-8 tracking-tight tabular">{money(totals.total)}</dd></div>
              </dl>
            )}
            {cashRequired && <p className="mt-2 flex items-center gap-1.5 text-xs text-warning-700"><ShieldAlert className="size-3.5" /> No cash session open. Use the cash session button to open one.</p>}
            <div className="mt-3 grid grid-cols-[auto_auto_1fr] gap-2">
              <Button variant="secondary" size="lg" icon={<PauseCircle className="size-4" />} onClick={holdCart} disabled={!cart.lines.length} title="Hold (F8)" data-tour="pos-hold"><span className="md:sr-only lg:not-sr-only">Hold</span></Button>
              <Button variant="ghost" size="lg" icon={<Trash2 className="size-4" />} onClick={() => cart.lines.length && confirm("Clear this sale?") && setCart(() => emptyCart())} disabled={!cart.lines.length} title="Clear sale"><span className="md:sr-only lg:not-sr-only">Clear</span></Button>
              <Button size="lg" data-tour="pos-pay" onClick={() => setModal("pay")} disabled={!cart.lines.length || !totals} className="h-12 bg-gold-500 text-base font-extrabold text-forest-950 shadow-[0_8px_20px_-10px_rgb(168_132_63/0.9)] hover:bg-gold-600 hover:text-forest-950 active:bg-gold-700">Pay {totals ? money(totals.total) : ""}</Button>
            </div>
          </div>
        </aside>
      </div>

      {modal === "pay" && totals && (
        <PaymentModal
          total={totals.total}
          currency={cur}
          methods={methods.filter((m) => m.kind !== "credit" || (perms.credit && settings.allow_credit_sales && cart.customer))}
          cashAllowed={!engine.online || !!session || !perms.manageSession}
          sessionMissing={engine.online && !session}
          online={engine.online}
          completing={completing}
          onClose={() => setModal(null)}
          onComplete={complete}
        />
      )}
      {modal === "receipt" && lastReceipt && <ReceiptModal receipt={lastReceipt} onClose={() => { setModal(null); searchRef.current?.focus(); }} />}
      {modal === "customer" && (
        <CustomerPicker online={engine.online} orgId={org.id} canCreate={perms.manageCustomers} canView={perms.viewCustomers} db={db} onClose={() => setModal(null)} onPick={(c) => { setCart((x) => ({ ...x, customer: c })); setModal(null); }} />
      )}
      {modal === "held" && <HeldDrawer db={db} currency={cur} onClose={() => setModal(null)} onResume={resumeHeld} />}
      {modal === "sync" && <SyncDrawer engine={engine} perms={perms} branch={branch} onClose={() => setModal(null)} />}
      {modal === "scan" && <CameraScanner onClose={() => setModal(null)} onDetect={async (code) => { setModal(null); if (cameraBusy.current) return; cameraBusy.current = true; try { if (!(await scan(code))) toast.error("Unknown barcode", code); } finally { setTimeout(() => { cameraBusy.current = false; }, 800); } }} />}
      {rxFor && (
        <RxPicker
          product={rxFor}
          customer={cart.customer}
          canView={perms.viewPrescriptions}
          onClose={() => setRxFor(null)}
          onPick={(item, customer) => {
            if (customer && !cart.customer) setCart((c) => ({ ...c, customer }));
            void addProduct(rxFor, null, item);
            setRxFor(null);
          }}
        />
      )}
    </div>
  );
}

function CartRow({ line, shortage, totals, currency, perms, maxDiscountPct, onChange, onRemove }: {
  line: CartLine; shortage?: { need: number; have: number; short: number }; totals?: { lineTotal: number; gross: number }; currency: string; perms: PosContext["perms"]; maxDiscountPct: number;
  onChange: (p: Partial<CartLine>) => void; onRemove: () => void;
}) {
  const [edit, setEdit] = useState(false);
  const money = (n: number) => formatMoney(n, currency);
  const discPct = totals?.gross ? (line.discount_amount / totals.gross) * 100 : 0;
  // The server refuses a line below the owner's lowest price (owners excepted); warn before charging.
  const netEach = line.quantity ? (line.unit_price * line.quantity - line.discount_amount) / line.quantity : line.unit_price;
  const belowMin = !perms.isOwner && line.min_price != null && netEach < line.list_price && netEach < line.min_price - 0.005;
  return (
    <li className={cn("animate-fade-up px-4 py-3", shortage && "border-l-4 border-l-danger-600 bg-danger-50/60")} data-cart-line data-short={shortage ? "true" : undefined}>
      <div className="flex items-start gap-2">
        <button className="min-w-0 flex-1 text-left" onClick={() => setEdit((e) => !e)}>
          <span className="block truncate text-sm font-semibold">{line.name}</span>
          <span className="block text-xs text-muted">
            {money(line.unit_price)} / {line.unit_name}
            {line.unit_price !== line.list_price && <span className="ml-1 text-warning-700">(list {money(line.list_price)})</span>}
            {line.discount_amount > 0 && <span className="ml-1 text-brand-700">−{money(line.discount_amount)}</span>}
          </span>
          {line.prescription_label && <span className="mt-0.5 block text-2xs text-brand-700">Rx: {line.prescription_label}</span>}
        </button>
        <span className="text-sm font-semibold tabular">{totals ? money(totals.lineTotal) : "—"}</span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="flex items-center rounded-md border border-line-strong">
          <button className="px-2 py-1.5 text-ink-2 hover:bg-cloud disabled:opacity-40" onClick={() => onChange({ quantity: Math.max(1, line.quantity - 1) })} disabled={line.quantity <= 1} aria-label="Decrease quantity"><Minus className="size-3.5" /></button>
          <input className="w-12 border-x border-line-strong py-1 text-center text-sm tabular focus:outline-none" value={line.quantity} inputMode="numeric" onChange={(e) => { const v = Math.floor(Number(e.target.value)); if (v > 0) onChange({ quantity: v }); }} aria-label="Quantity" />
          <button className="px-2 py-1.5 text-ink-2 hover:bg-cloud" onClick={() => onChange({ quantity: line.quantity + 1 })} aria-label="Increase quantity"><Plus className="size-3.5" /></button>
        </div>
        <span className="flex items-start text-xs text-muted">{line.unit_name}{line.factor > 1 ? ` (${line.factor * line.quantity} units)` : ""}<AutoInfo label="Quantity" /></span>
        <button className="ml-auto rounded p-1.5 text-faint hover:bg-danger-50 hover:text-danger-700" onClick={onRemove} aria-label={`Remove ${line.name}`}><Trash2 className="size-4" /></button>
      </div>
      {shortage && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs font-medium text-danger-700">
          <span className="flex items-center gap-1"><AlertTriangle className="size-3.5" aria-hidden /> Not enough stock: {shortage.short} unit{shortage.short === 1 ? "" : "s"} short · only {shortage.have} in stock</span>
          {Math.floor((shortage.have - (shortage.need - line.quantity * line.factor)) / line.factor) >= 1 && (
            <button type="button" className="font-semibold underline hover:no-underline" onClick={() => onChange({ quantity: Math.floor((shortage.have - (shortage.need - line.quantity * line.factor)) / line.factor) })}>
              Sell {Math.floor((shortage.have - (shortage.need - line.quantity * line.factor)) / line.factor)} instead
            </button>
          )}
        </p>
      )}
      {edit && (perms.discount || perms.overridePrice) && (
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-md bg-cloud p-2">
          <div className="text-2xs text-muted">
            <span className="flex items-start">{perms.overridePrice ? "Price (agreed)" : "Agreed price"}<AutoInfo label="Agreed price" /></span>
            <input type="number" min={0} step="any" className="input mt-0.5 h-8" aria-label="Agreed price" value={line.unit_price}
              onChange={(e) => { const v = Math.max(0, Number(e.target.value)); onChange({ unit_price: perms.overridePrice ? v : Math.min(v, line.list_price) }); }} />
            <span className="mt-0.5 block">
              {line.min_price != null ? `Lowest: ${money(line.min_price)}` : "Not below purchase cost"}
              {belowMin ? <span className="block text-danger-700">Below the lowest price</span> : null}
            </span>
          </div>
          {perms.discount && (
            <div className="text-2xs text-muted">
              <span className="flex flex-wrap items-start">Discount (amount)<AutoInfo label="Discount" />{discPct > maxDiscountPct && !perms.isOwner ? <span className="text-danger-700"> over {maxDiscountPct}% limit</span> : null}</span>
              <input type="number" min={0} step="any" className="input mt-0.5 h-8" aria-label="Discount amount" value={line.discount_amount} onChange={(e) => onChange({ discount_amount: Math.max(0, Number(e.target.value)) })} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function ScanIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-12 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M6 14V8a2 2 0 0 1 2-2h6M34 6h6a2 2 0 0 1 2 2v6M42 34v6a2 2 0 0 1-2 2h-6M14 42H8a2 2 0 0 1-2-2v-6" strokeLinecap="round" />
      <path d="M14 16v16M19 16v16M24 16v16M30 16v16M34 16v16" strokeLinecap="round" opacity=".6" />
    </svg>
  );
}
