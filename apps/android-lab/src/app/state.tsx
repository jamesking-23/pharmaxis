import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ALERTS_INITIAL, BRANCHES, PAY_METHODS, POS_INITIAL, PRODUCTS, type Alert, type PO, type Product, type Sale, SALES } from "./data";

/**
 * One working PharmAxis app per phone preview: routing, cart and checkout, scanner, sheets,
 * notifications, purchasing and refresh states. Concepts only decide how this looks.
 */
export type Tab = "home" | "pos" | "inventory" | "purchasing" | "reports" | "alerts" | "more";
export type Route =
  | { name: "product"; id: string }
  | { name: "po"; id: string }
  | { name: "newPo" }
  | { name: "suppliers" }
  | { name: "receipt" };
export type Sheet =
  | null
  | { kind: "pay" }
  | { kind: "branch" }
  | { kind: "filter" }
  | { kind: "batch"; productId: string; batchId: string }
  | { kind: "quick" }
  | { kind: "confirm"; title: string; body: string; action: "clear-cart" | "receive-po"; id?: string };
export type ScanPhase = "starting" | "scanning" | "found" | "notfound" | "denied";
export interface CartLine { productId: string; qty: number }
export interface Receipt { number: string; total: number; method: string; lines: { name: string; qty: number; total: number }[]; offline: boolean; at: string }
type Toast = { id: number; text: string; tone: "success" | "error" | "info"; action?: string } | null;

export interface AppApi {
  still: boolean;
  tab: Tab; stack: Route[]; route: Route | null; sheet: Sheet; toast: Toast;
  go: (t: Tab) => void; push: (r: Route) => void; back: () => void; openSheet: (s: Sheet) => void; closeSheet: () => void;
  notify: (text: string, tone?: "success" | "error" | "info") => void;
  // data
  products: Product[]; sales: Sale[]; pos: PO[]; alerts: Alert[]; unread: number;
  branch: (typeof BRANCHES)[number]; setBranch: (id: string) => void;
  offline: boolean; setOffline: (v: boolean) => void;
  refreshing: boolean; refresh: () => void; booting: boolean;
  // search
  query: string; setQuery: (q: string) => void; category: string | null; setCategory: (c: string | null) => void;
  stockFilter: "all" | "low" | "expiring"; setStockFilter: (f: "all" | "low" | "expiring") => void; visibleProducts: Product[];
  // pos
  cart: CartLine[]; add: (id: string) => void; setQty: (id: string, q: number) => void; remove: (id: string) => void; clearCart: () => void;
  cartTotal: number; cartCount: number; payMethod: (typeof PAY_METHODS)[number]; setPayMethod: (m: (typeof PAY_METHODS)[number]) => void;
  tendered: string; setTendered: (v: string) => void;
  checkout: "idle" | "processing" | "error"; pay: () => void; receipt: Receipt | null; newSale: () => void;
  // scanner
  scanner: null | { phase: ScanPhase; torch: boolean; target: "pos" | "lookup"; found?: Product };
  openScanner: (t: "pos" | "lookup") => void; closeScanner: () => void; toggleTorch: () => void; simulateScan: (ok?: boolean) => void; scanRetry: () => void; grantCamera: () => void; denyCamera: () => void;
  // alerts
  readAlert: (id: string) => void; dismissAlert: (id: string) => void; readAll: () => void; read: Set<string>;
  // purchasing
  createPo: (supplier: string, lines: { productId: string; qty: number }[]) => string; approvePo: (id: string) => void; receivePo: (id: string) => void;
  // settings
  prefs: { biometrics: boolean; notifications: boolean; haptics: boolean; offlineSales: boolean };
  setPref: (k: keyof AppApi["prefs"], v: boolean) => void;
  signedOut: boolean; signOut: () => void; signIn: () => void;
}

const Ctx = createContext<AppApi | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
};

let saleSeq = 149;

export function AppProvider({ children, still = false, initialTab = "home" }: { children: ReactNode; still?: boolean; initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [stack, setStack] = useState<Route[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [sales, setSales] = useState<Sale[]>(SALES);
  const [pos, setPos] = useState<PO[]>(POS_INITIAL);
  const [alerts, setAlerts] = useState<Alert[]>(ALERTS_INITIAL);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [branchId, setBranchId] = useState(BRANCHES[0]!.id);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [booting, setBooting] = useState(!still);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "expiring">("all");
  const [cart, setCart] = useState<CartLine[]>(still ? [{ productId: "3", qty: 1 }, { productId: "1", qty: 10 }] : []);
  const [payMethod, setPayMethod] = useState<(typeof PAY_METHODS)[number]>("Cash");
  const [tendered, setTendered] = useState("");
  const [checkout, setCheckout] = useState<"idle" | "processing" | "error">("idle");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [scanner, setScanner] = useState<AppApi["scanner"]>(null);
  const [prefs, setPrefs] = useState({ biometrics: true, notifications: true, haptics: true, offlineSales: true });
  const [signedOut, setSignedOut] = useState(false);
  const timers = useRef<number[]>([]);
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { if (booting) later(() => setBooting(false), 900); }, [booting, later]);

  const notify = useCallback((text: string, tone: "success" | "error" | "info" = "info") => {
    const id = Date.now();
    setToast({ id, text, tone });
    later(() => setToast((t) => (t?.id === id ? null : t)), 2600);
  }, [later]);

  const go = (t: Tab) => { setTab(t); setStack([]); setSheet(null); };
  const push = (r: Route) => setStack((s) => [...s, r]);
  const back = () => (sheet ? setSheet(null) : setStack((s) => s.slice(0, -1)));
  const productById = (id: string) => PRODUCTS.find((p) => p.id === id)!;

  const visibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRODUCTS.filter((p) => {
      if (q && !`${p.name} ${p.generic} ${p.sku} ${p.barcode}`.toLowerCase().includes(q)) return false;
      if (category && p.category !== category) return false;
      if (stockFilter === "low") return p.batches.reduce((s, b) => s + b.qty, 0) <= p.reorder;
      if (stockFilter === "expiring") return p.batches.some((b) => b.qty > 0 && (b.expiry.getTime() - Date.now()) / 86400000 < 90);
      return true;
    });
  }, [query, category, stockFilter]);

  const cartTotal = cart.reduce((s, l) => s + productById(l.productId).price * l.qty, 0);
  const add = (id: string) => {
    const p = productById(id);
    const onHand = p.batches.filter((b) => b.status === "available" && b.expiry.getTime() >= Date.now() - 86400000).reduce((s, b) => s + b.qty, 0);
    const inCart = cart.find((l) => l.productId === id)?.qty ?? 0;
    if (inCart + 1 > onHand) { notify(onHand === 0 ? `${p.name} is out of stock` : `Only ${onHand} ${p.unit}s available`, "error"); return; }
    setCart((c) => (c.some((l) => l.productId === id) ? c.map((l) => (l.productId === id ? { ...l, qty: l.qty + 1 } : l)) : [...c, { productId: id, qty: 1 }]));
    if (p.rx) notify(`${p.name} is prescription-only: link a verified prescription before payment`, "info");
  };
  const setQty = (id: string, q: number) => setCart((c) => (q <= 0 ? c.filter((l) => l.productId !== id) : c.map((l) => (l.productId === id ? { ...l, qty: q } : l))));
  const remove = (id: string) => setCart((c) => c.filter((l) => l.productId !== id));
  const clearCart = () => { setCart([]); setSheet(null); notify("Sale cleared"); };

  const pay = () => {
    if (!cart.length) return;
    if (payMethod === "Cash" && tendered && Number(tendered) < cartTotal) { notify("Amount tendered is less than the total", "error"); return; }
    setCheckout("processing");
    later(() => {
      const number = `KLA-${String(saleSeq++).padStart(6, "0")}`;
      const r: Receipt = {
        number, total: cartTotal, method: payMethod, offline, at: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        lines: cart.map((l) => { const p = productById(l.productId); return { name: p.name, qty: l.qty, total: p.price * l.qty }; }),
      };
      setReceipt(r);
      setSales((s) => [{ id: number, number, time: r.at, items: cart.reduce((a, l) => a + l.qty, 0), total: cartTotal, method: payMethod, status: offline ? "pending_sync" : "completed" }, ...s]);
      setCheckout("idle"); setSheet(null); setCart([]); setTendered("");
      setStack((s) => [...s, { name: "receipt" }]);
      notify(offline ? "Saved offline · will sync automatically" : "Sale completed", "success");
    }, 1100);
  };
  const newSale = () => { setReceipt(null); setStack([]); setTab("pos"); };

  const openScanner = (target: "pos" | "lookup") => { setScanner({ phase: "starting", torch: false, target }); later(() => setScanner((s) => (s && s.phase === "starting" ? { ...s, phase: "scanning" } : s)), 700); };
  const closeScanner = () => setScanner(null);
  const toggleTorch = () => setScanner((s) => (s ? { ...s, torch: !s.torch } : s));
  const simulateScan = (ok = true) => {
    const found = PRODUCTS[Math.floor(Math.random() * 6)]!;
    setScanner((s) => (s ? { ...s, phase: ok ? "found" : "notfound", found: ok ? found : undefined } : s));
    const target = scanner?.target ?? "lookup";
    if (ok) later(() => {
      setScanner(null);
      if (target === "pos") {
        setCart((c) => (c.some((l) => l.productId === found.id) ? c.map((l) => (l.productId === found.id ? { ...l, qty: l.qty + 1 } : l)) : [...c, { productId: found.id, qty: 1 }]));
        notify(`${found.name} added`, "success");
      } else push({ name: "product", id: found.id });
    }, 1100);
  };
  const scanRetry = () => setScanner((s) => (s ? { ...s, phase: "scanning", found: undefined } : s));
  const grantCamera = () => setScanner((s) => (s ? { ...s, phase: "scanning" } : s));

  const refresh = () => { if (refreshing) return; setRefreshing(true); later(() => { setRefreshing(false); notify(offline ? "Offline: showing saved data" : "Up to date", offline ? "error" : "success"); }, 1200); };

  const createPo = (supplier: string, lines: { productId: string; qty: number }[]) => {
    const n = 32 + pos.length - 3;
    const id = `po${Date.now()}`;
    setPos((p) => [{ id, number: `PO-KLA-${String(n).padStart(6, "0")}`, supplier, date: new Date(), expected: new Date(Date.now() + 5 * 86400000), status: "pending_approval", lines: lines.map((l) => ({ ...l, received: 0, cost: Math.round(productById(l.productId).price * 0.55) })) }, ...p]);
    notify("Purchase order submitted for approval", "success");
    return id;
  };
  const approvePo = (id: string) => { setPos((p) => p.map((o) => (o.id === id ? { ...o, status: "approved" } : o))); notify("Purchase order approved", "success"); };
  const receivePo = (id: string) => { setPos((p) => p.map((o) => (o.id === id ? { ...o, status: "received", lines: o.lines.map((l) => ({ ...l, received: l.qty })) } : o))); setSheet(null); notify("Goods received · stock updated", "success"); };

  const api: AppApi = {
    still, tab, stack, route: stack[stack.length - 1] ?? null, sheet, toast,
    go, push, back, openSheet: setSheet, closeSheet: () => setSheet(null), notify,
    products: PRODUCTS, sales, pos, alerts, unread: alerts.filter((a) => !read.has(a.id)).length,
    branch: BRANCHES.find((b) => b.id === branchId)!, setBranch: (id) => { setBranchId(id); setSheet(null); notify(`Switched to ${BRANCHES.find((b) => b.id === id)!.name}`, "success"); },
    offline, setOffline: (v) => { setOffline(v); notify(v ? "You are offline · sales will be saved on this phone" : "Back online · syncing", v ? "error" : "success"); },
    refreshing, refresh, booting,
    query, setQuery, category, setCategory, stockFilter, setStockFilter, visibleProducts,
    cart, add, setQty, remove, clearCart, cartTotal, cartCount: cart.reduce((s, l) => s + l.qty, 0), payMethod, setPayMethod, tendered, setTendered,
    checkout, pay, receipt, newSale,
    scanner, openScanner, closeScanner, toggleTorch, simulateScan, scanRetry, grantCamera, denyCamera: () => setScanner((s) => (s ? { ...s, phase: "denied" } : s)),
    readAlert: (id) => setRead((r) => new Set(r).add(id)), dismissAlert: (id) => { setAlerts((a) => a.filter((x) => x.id !== id)); notify("Alert dismissed"); },
    readAll: () => setRead(new Set(alerts.map((a) => a.id))), read,
    createPo, approvePo, receivePo,
    prefs, setPref: (k, v) => setPrefs((p) => ({ ...p, [k]: v })),
    signedOut, signOut: () => setSignedOut(true), signIn: () => { setSignedOut(false); setBooting(true); },
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id)!;
