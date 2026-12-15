"use client";
import { fmtDate } from "@/lib/format";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, Banknote, CheckCircle2, Clock, CreditCard, Landmark, Printer, RefreshCw, Smartphone, Trash2, X } from "lucide-react";
import { formatMoney, parseDbError, validatePayments } from "@pharmaxis/core";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { Modal, Drawer } from "@/components/ui/modal";
import { Notice } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { searchTerm } from "@/lib/query";
import { getMeta, setMeta, type HeldCart, type LocalPaymentMethod, type LocalProduct, type LocalReceipt, type PosDb } from "@/pos/db";
import { retryOp } from "@/pos/engine";
import type { usePosEngine } from "./use-pos-engine";

// ============================================================ payment
export interface PaymentDraft {
  payments: { method: LocalPaymentMethod; amount: number; tendered: number; reference: string }[];
  change: number;
}

const ICON: Record<string, typeof Banknote> = { cash: Banknote, mobile_money: Smartphone, bank_transfer: Landmark, card: CreditCard, credit: Clock, other: CreditCard };

export function PaymentModal({ total, currency, methods, cashAllowed, sessionMissing, online, completing, onClose, onComplete }: {
  total: number; currency: string; methods: LocalPaymentMethod[]; cashAllowed: boolean; sessionMissing: boolean; online: boolean; completing: boolean;
  onClose: () => void; onComplete: (d: PaymentDraft) => void;
}) {
  const money = (n: number) => formatMoney(n, currency);
  const cash = methods.find((m) => m.kind === "cash");
  const [lines, setLines] = useState<PaymentDraft["payments"]>(() => (cash && cashAllowed ? [{ method: cash, amount: total, tendered: total, reference: "" }] : []));
  const paid = lines.reduce((s, l) => s + l.amount, 0);
  const remaining = Math.round((total - paid) * 100) / 100;
  const v = validatePayments(total, lines.map((l) => ({ kind: l.method.kind, amount: l.amount, tendered: l.method.kind === "cash" ? l.tendered : undefined, reference: l.reference, requiresReference: l.method.requires_reference })));
  const add = (m: LocalPaymentMethod) => {
    if (m.kind === "cash" && !cashAllowed) return;
    setLines((ls) => {
      const amt = Math.max(0, Math.round((total - ls.reduce((s, l) => s + l.amount, 0)) * 100) / 100);
      if (ls.length === 1 && ls[0]!.amount === total && !ls[0]!.reference) return [{ method: m, amount: total, tendered: total, reference: "" }];
      return [...ls, { method: m, amount: amt, tendered: amt, reference: "" }];
    });
  };
  const upd = (i: number, patch: Partial<PaymentDraft["payments"][number]>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const quick = useMemo(() => {
    const steps = [1000, 5000, 10000, 20000, 50000];
    const set = new Set<number>([total]);
    for (const s of steps) set.add(Math.ceil(total / s) * s);
    return [...set].filter((x) => x >= total).sort((a, b) => a - b).slice(0, 5);
  }, [total]);
  const cashIdx = lines.findIndex((l) => l.method.kind === "cash");
  // Enter completes the sale (it used to press whichever button had focus, often the close button).
  // Buttons inside the payment area (methods, quick amounts) and Back keep their own Enter.
  const contentRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ ok: false, completing: false, complete: () => {} });
  useEffect(() => { latest.current = { ok: v.ok, completing, complete: () => onComplete({ payments: lines, change: v.change }) }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing) return;
      const el = document.activeElement as HTMLElement | null;
      if (el?.closest("[data-enter-native]") || (el?.tagName === "BUTTON" && contentRef.current?.contains(el))) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const cur = latest.current;
      if (cur.ok && !cur.completing) cur.complete();
    };
    window.addEventListener("keydown", onKey, true);
    // Start in the first field (cash received / reference) instead of the close button.
    const t = setTimeout(() => contentRef.current?.querySelector<HTMLInputElement>("input[autofocus], input")?.focus(), 50);
    return () => { window.removeEventListener("keydown", onKey, true); clearTimeout(t); };
  }, []);
  return (
    <Modal open onClose={onClose} title="Take payment" description={online ? undefined : "Offline: payment is recorded on this terminal and synced later."} size="lg"
      footer={
        <>
          <span data-enter-native className="contents"><Button variant="secondary" onClick={onClose} disabled={completing}>Back</Button></span>
          <Button size="lg" onClick={() => onComplete({ payments: lines, change: v.change })} disabled={!v.ok} loading={completing}>Complete sale (Enter)</Button>
        </>
      }>
      <div ref={contentRef} className="grid gap-5 md:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="eyebrow">Amount due</p>
          <p className="mt-1 text-[2.25rem] font-extrabold leading-10 tracking-tight tabular">{money(total)}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {methods.map((m) => {
              const Icon = ICON[m.kind] ?? CreditCard;
              const disabled = m.kind === "cash" && !cashAllowed;
              return (
                <button key={m.id} onClick={() => add(m)} disabled={disabled} className={cn("flex items-center gap-2 rounded-md border px-3 py-2.5 text-left text-sm font-medium transition-colors", disabled ? "cursor-not-allowed border-line opacity-40" : "border-line-strong hover:border-brand-600 hover:bg-brand-50")}>
                  <Icon className="size-4 text-brand-700" /> {m.name}
                </button>
              );
            })}
          </div>
          {sessionMissing && !cashAllowed && <p className="mt-3 text-xs text-warning-700">Cash is unavailable until you open a cash session.</p>}
          <p className="mt-3 text-2xs text-muted">Mobile money and card payments are recorded manually with their transaction reference. They are not verified with the provider.</p>
        </div>
        <div className="space-y-3">
          {lines.length === 0 && <p className="rounded-md bg-cloud p-4 text-sm text-muted">Choose a payment method.</p>}
          {lines.map((l, i) => (
            <div key={i} className="rounded-md border border-line p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{l.method.name}</span>
                <button onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="text-faint hover:text-danger-700" aria-label="Remove payment"><X className="size-4" /></button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Field label="Amount"><Input type="number" min={0} step="any" value={l.amount} onChange={(e) => upd(i, { amount: Math.max(0, Number(e.target.value)), tendered: Math.max(l.tendered, Number(e.target.value)) })} /></Field>
                {l.method.kind === "cash" ? (
                  <Field label="Cash received"><Input type="number" min={0} step="any" value={l.tendered} onChange={(e) => upd(i, { tendered: Math.max(0, Number(e.target.value)) })} autoFocus /></Field>
                ) : (
                  <Field label={`${l.method.kind === "mobile_money" ? "Mobile money transaction ID" : l.method.kind === "card" ? "Card approval code" : "Transaction ID"}${l.method.requires_reference ? " *" : ""}`}><Input value={l.reference} onChange={(e) => upd(i, { reference: e.target.value })} placeholder={l.method.kind === "mobile_money" ? "From the customer's SMS, e.g. 51234567890" : ""} aria-required={l.method.requires_reference} autoFocus /></Field>
                )}
              </div>
              {l.method.kind === "cash" && i === cashIdx && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {quick.map((q) => <button key={q} onClick={() => upd(i, { tendered: q })} className="rounded border border-line-strong px-2 py-1 text-xs font-medium hover:border-brand-600">{money(q)}</button>)}
                </div>
              )}
            </div>
          ))}
          <dl className="space-y-1 rounded-md bg-cloud p-3 text-sm">
            <div className="flex justify-between"><dt>Paid</dt><dd className="tabular">{money(paid)}</dd></div>
            {remaining !== 0 && <div className={cn("flex justify-between font-semibold", remaining > 0 ? "text-danger-700" : "text-warning-700")}><dt>{remaining > 0 ? "Remaining" : "Over by"}</dt><dd className="tabular">{money(Math.abs(remaining))}</dd></div>}
            {v.change > 0 && <div className="flex justify-between text-lg font-semibold text-success-700"><dt>Change</dt><dd className="tabular">{money(v.change)}</dd></div>}
          </dl>
          {!v.ok && lines.length > 0 && <p className="text-xs text-danger-700">{v.errors[0]}</p>}
        </div>
      </div>
    </Modal>
  );
}

// ============================================================ receipt
export function ReceiptModal({ receipt, onClose }: { receipt: LocalReceipt; onClose: () => void }) {
  const r = receipt.print;
  const money = (n: number) => formatMoney(n, r.currency, { withCode: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Enter" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <Modal open onClose={onClose} title={receipt.origin === "offline" ? "Sale saved offline" : "Sale completed"} size="md"
      footer={<><Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Print receipt</Button><Button onClick={onClose}>New sale (Enter)</Button></>}>
      <div className="mb-4 flex items-center gap-3">
        {receipt.origin === "offline" ? <Clock className="size-8 text-warning-600" /> : <CheckCircle2 className="size-8 text-success-600" />}
        <div>
          <p className="text-2xl font-extrabold tracking-tight tabular">{formatMoney(r.total, r.currency)}</p>
          <p className="text-sm text-muted">{r.change > 0 ? <>Change due: <span className="font-semibold text-ink">{formatMoney(r.change, r.currency)}</span></> : "No change due"}</p>
        </div>
      </div>
      {receipt.origin === "offline" && <Notice tone="warning">Saved on this terminal as {r.number}. It will be sent to the server automatically when the connection returns.</Notice>}
      <ReceiptPaper r={r} money={money} className="mx-auto mt-4 w-[300px] rounded border border-dashed border-line-strong p-4" />
      {/* The printed copy lives directly under <body>, outside the dialog, so the dialog's scrolling,
          centring and animation cannot clip or move it. Only it is printed, from the top-left of the page. */}
      {typeof document !== "undefined" && createPortal(<div id="print-receipt"><ReceiptPaper r={r} money={money} /></div>, document.body)}
      <style>{`#print-receipt { display: none; }
@media print {
  body > *:not(#print-receipt) { display: none !important; }
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  #print-receipt { display: block !important; width: 72mm; margin: 0; padding: 0; }
  @page { margin: 4mm; }
}`}</style>
    </Modal>
  );
}

function ReceiptPaper({ r, money, className }: { r: LocalReceipt["print"]; money: (n: number) => string; className?: string }) {
  return (
    <div className={cn("bg-white font-mono text-[11px] leading-[1.45] text-black", className)}>
      <p className="text-center text-[13px] font-bold">{r.orgName}</p>
      {r.slogan && <p className="text-center italic">{r.slogan}</p>}
      <p className="text-center">{r.branchName}</p>
      {r.branchAddress && <p className="text-center">{r.branchAddress}</p>}
      {r.header && <p className="mt-1 whitespace-pre-line text-center">{r.header}</p>}
      <p className="mt-2 border-t border-dashed border-black pt-1">Receipt: {r.number}</p>
      <p>{new Date(r.at).toLocaleString("en-GB")}</p>
      <p>Cashier: {r.cashier}</p>
      {r.customer && <p>Customer: {r.customer}</p>}
      <div className="mt-1 border-t border-dashed border-black pt-1">
        {r.lines.map((l, i) => (
          <div key={i} className="mb-0.5">
            <p>{l.name}</p>
            <p className="flex justify-between"><span>{l.qty} {l.unit} x {money(l.price)}{l.discount ? ` -${money(l.discount)}` : ""}</span><span>{money(l.total)}</span></p>
          </div>
        ))}
      </div>
      <div className="mt-1 border-t border-dashed border-black pt-1">
        <p className="flex justify-between"><span>Subtotal</span><span>{money(r.subtotal)}</span></p>
        {r.discount > 0 && <p className="flex justify-between"><span>Discount</span><span>-{money(r.discount)}</span></p>}
        {r.tax > 0 && <p className="flex justify-between"><span>Tax incl.</span><span>{money(r.tax)}</span></p>}
        <p className="flex justify-between text-[13px] font-bold"><span>TOTAL {r.currency}</span><span>{money(r.total)}</span></p>
        {r.payments.map((p, i) => <p key={i} className="flex justify-between"><span>{p.name}{p.reference ? ` (${p.reference})` : ""}</span><span>{money(p.amount)}</span></p>)}
        {r.change > 0 && <p className="flex justify-between"><span>Change</span><span>{money(r.change)}</span></p>}
      </div>
      {r.offline && <p className="mt-1 text-center">* Recorded offline — pending sync *</p>}
      {r.footer && <p className="mt-2 whitespace-pre-line border-t border-dashed border-black pt-1 text-center">{r.footer}</p>}
    </div>
  );
}

// ============================================================ customers
export function CustomerPicker({ online, orgId, canCreate, canView, db, onClose, onPick }: {
  online: boolean; orgId: string; canCreate: boolean; canView: boolean; db: PosDb; onClose: () => void;
  onPick: (c: { id: string; name: string; phone: string | null; allow_credit?: boolean }) => void;
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<{ id: string; full_name: string; phone: string | null; allow_credit: boolean }[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "" });
  const toast = useToast();
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!online || !canView) {
        setRows((await getMeta<typeof rows>(db, "recent_customers")) ?? []);
        return;
      }
      const term = searchTerm(q);
      let query = getBrowserSupabase().from("customers").select("id, full_name, phone, allow_credit").eq("org_id", orgId).eq("status", "active").order("full_name").limit(20);
      if (term) query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
      const { data } = await query;
      setRows(data ?? []);
    }, 200);
    return () => clearTimeout(t);
  }, [q, online, canView, orgId, db]);
  const pick = async (c: { id: string; full_name: string; phone: string | null; allow_credit: boolean }) => {
    const recent = ((await getMeta<typeof rows>(db, "recent_customers")) ?? []).filter((r) => r.id !== c.id);
    await setMeta(db, "recent_customers", [c, ...recent].slice(0, 30));
    onPick({ id: c.id, name: c.full_name, phone: c.phone, allow_credit: c.allow_credit });
  };
  const create = async () => {
    const { data, error } = await getBrowserSupabase().from("customers").insert({ org_id: orgId, full_name: form.name.trim(), phone: form.phone.trim() || null }).select("id, full_name, phone, allow_credit").single();
    if (error) return toast.error("Could not create customer", parseDbError(error).message);
    await pick(data);
  };
  return (
    <Modal open onClose={onClose} title="Customer" size="md">
      {!online && <div className="mb-3"><Notice tone="warning">Offline: showing recently used customers only.</Notice></div>}
      {creating ? (
        <div className="space-y-3">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} type="tel" /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCreating(false)}>Back</Button><Button onClick={create} disabled={form.name.trim().length < 2}>Create and select</Button></div>
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone…" autoFocus disabled={!online} />
            {online && canCreate && <Button variant="secondary" onClick={() => { setCreating(true); setForm({ name: q, phone: "" }); }}>New</Button>}
          </div>
          <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto rounded-md border border-line">
            {rows.length === 0 ? <li className="p-4 text-center text-sm text-muted">No customers found</li> : rows.map((c) => (
              <li key={c.id}><button className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-cloud" onClick={() => pick(c)}><span className="text-sm font-medium">{c.full_name}</span><span className="text-xs text-muted">{c.phone}</span></button></li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

// ============================================================ prescriptions
export function RxPicker({ product, customer, canView, onClose, onPick }: {
  product: LocalProduct; customer: { id: string; name: string } | null; canView: boolean; onClose: () => void;
  onPick: (item: { id: string; label: string }, customer: { id: string; name: string; phone: string | null } | null) => void;
}) {
  const [fetched, setRows] = useState<{ id: string; qty_prescribed: number; qty_dispensed: number; dosage_instructions: string; prescriptions: { id: string; prescription_number: string; prescriber_name: string; prescription_date: string; customers: { id: string; full_name: string; phone: string | null } } }[] | null>(null);
  useEffect(() => {
    if (!canView) return;
    let q = getBrowserSupabase()
      .from("prescription_items")
      .select("id, qty_prescribed, qty_dispensed, dosage_instructions, prescriptions!inner(id, prescription_number, prescriber_name, prescription_date, status, customer_id, customers(id, full_name, phone))")
      .eq("product_id", product.id)
      .in("prescriptions.status", ["verified", "partially_dispensed"])
      .limit(30);
    if (customer) q = q.eq("prescriptions.customer_id", customer.id);
    q.then(({ data }) => setRows(((data ?? []) as unknown as NonNullable<typeof fetched>).filter((r) => r.qty_dispensed < r.qty_prescribed)));
  }, [product.id, customer, canView]);
  const rows = canView ? fetched : [];
  return (
    <Modal open onClose={onClose} title={`Prescription required: ${product.name}`} description="Select the verified prescription item being dispensed. Each dispensing is recorded in the register." size="lg">
      {rows === null ? <p className="text-sm text-muted">Loading prescriptions…</p> : rows.length === 0 ? (
        <Notice tone="warning" title="No verified prescription found">
          {customer ? `${customer.name} has no verified prescription with remaining quantity for this product. ` : "No verified prescriptions with remaining quantity were found. "}
          Record and verify the prescription under Customers &amp; Rx → Prescriptions first.
        </Notice>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {rows.map((r) => (
            <li key={r.id}>
              <button className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-cloud" onClick={() => onPick({ id: r.id, label: `${r.prescriptions.prescription_number} · ${r.prescriptions.prescriber_name}` }, { id: r.prescriptions.customers.id, name: r.prescriptions.customers.full_name, phone: r.prescriptions.customers.phone })}>
                <span>
                  <span className="block text-sm font-medium">{r.prescriptions.customers.full_name} · {r.prescriptions.prescription_number}</span>
                  <span className="block text-xs text-muted">{r.prescriptions.prescriber_name} · {fmtDate(r.prescriptions.prescription_date)} · {r.dosage_instructions}</span>
                </span>
                <Badge tone="brand">{r.qty_prescribed - r.qty_dispensed} remaining</Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

// ============================================================ held sales
export function HeldDrawer({ db, currency, onClose, onResume }: { db: PosDb; currency: string; onClose: () => void; onResume: (h: HeldCart) => void }) {
  const held = useLiveQuery(() => db.held.orderBy("held_at").reverse().toArray(), [db]) ?? [];
  return (
    <Drawer open onClose={onClose} title={`Held sales (${held.length})`}>
      {held.length === 0 ? <p className="text-sm text-muted">No held sales. Press F8 to hold the current sale.</p> : (
        <ul className="space-y-2">
          {held.map((h) => (
            <li key={h.id} className="rounded-md border border-line p-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium">{h.label}</p>
                  <p className="text-xs text-muted">{h.lines.length} item(s) · {formatMoney(h.lines.reduce((s, l) => s + l.unit_price * l.quantity - l.discount_amount, 0), currency)} · {new Date(h.held_at).toLocaleTimeString("en-GB")}</p>
                </div>
                <button onClick={() => confirm("Delete this held sale?") && db.held.delete(h.id)} className="text-faint hover:text-danger-700" aria-label="Delete held sale"><Trash2 className="size-4" /></button>
              </div>
              <Button size="sm" className="mt-2" onClick={() => onResume(h)}>Resume</Button>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}

// ============================================================ sync & device
export function SyncDrawer({ engine, perms, branch, onClose }: { engine: ReturnType<typeof usePosEngine>; perms: { manageDevices: boolean }; branch: { id: string; name: string }; onClose: () => void }) {
  const ops = useLiveQuery(() => engine.db.outbox.orderBy("created_at").reverse().limit(100).toArray(), [engine.db]) ?? [];
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState("Counter 1");
  const toast = useToast();
  const register = async () => {
    setRegistering(true);
    const { data, error } = await getBrowserSupabase().rpc("register_device", { p_branch: branch.id, p_name: name, p_platform: "pwa", p_user_agent: navigator.userAgent.slice(0, 200) });
    setRegistering(false);
    if (error) return toast.error("Registration failed", parseDbError(error).message);
    const d = data as unknown as { id: string; code: string; name: string; offline_allocation_pct: number };
    await engine.setDevice({ id: d.id, code: d.code, name: d.name, offline_allocation_pct: Number(d.offline_allocation_pct) });
    toast.success("Terminal registered", `${d.name} (${d.code}) can now sell offline.`);
    void engine.sync({ snapshot: true, force: true });
  };
  const fmtBytes = (n?: number) => (n == null ? "—" : n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${(n / 1e6).toFixed(1)} MB`);
  return (
    <Drawer open onClose={onClose} title="Synchronisation">
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Connection" value={engine.online ? "Online" : "Offline"} tone={engine.online ? "ok" : "warn"} />
          <Stat label="Pending sync" value={String(engine.pending)} tone={engine.pending ? "warn" : "ok"} />
          <Stat label="Failed" value={String(engine.rejected)} tone={engine.rejected ? "bad" : "ok"} />
          <Stat label="Last successful sync" value={engine.lastSync ? new Date(engine.lastSync).toLocaleTimeString("en-GB") : "—"} />
          <Stat label="Product data downloaded" value={engine.snapshotAt ? new Date(engine.snapshotAt).toLocaleString("en-GB") : "Never"} />
          <Stat label="Storage" value={engine.storage?.persisted ? "Persistent" : "Best effort"} tone={engine.storage?.persisted ? "ok" : "warn"} sub={`${fmtBytes(engine.storage?.usage)} used`} />
        </div>
        {!engine.storage?.persisted && <Notice tone="warning">The browser has not granted persistent storage. Install PharmAxis as an app (browser menu → Install) and avoid clearing site data, so offline sales cannot be evicted.</Notice>}
        <div className="flex gap-2">
          <Button size="sm" icon={<RefreshCw className={cn("size-3.5", engine.syncing && "animate-spin")} />} onClick={() => engine.sync({ force: true })} disabled={engine.syncing}>Sync now</Button>
          <Button size="sm" variant="secondary" onClick={() => engine.sync({ snapshot: true, force: true })} disabled={engine.syncing || !engine.online}>Refresh product data</Button>
        </div>

        <div className="rounded-md border border-line p-3">
          <p className="font-semibold">This terminal</p>
          {engine.device ? (
            <p className="mt-1 text-muted">{engine.device.name} · code {engine.device.code} · offline allocation {engine.device.offline_allocation_pct}%</p>
          ) : perms.manageDevices ? (
            <div className="mt-2 space-y-2">
              <p className="text-muted">Terminals register themselves automatically when they sync. If this one was revoked, you can register it again here.</p>
              <div className="flex gap-2"><Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Terminal name" /><Button onClick={register} loading={registering} disabled={!engine.online}>Register</Button></div>
            </div>
          ) : (
            <p className="mt-1 text-warning-700">{engine.online ? "Not registered yet. This terminal registers itself automatically on its next sync, unless a manager has revoked it." : "Not registered yet. It registers itself automatically once it is back online."}</p>
          )}
        </div>

        <div>
          <p className="mb-2 font-semibold">Offline transactions on this terminal</p>
          {ops.length === 0 ? <p className="text-muted">None.</p> : (
            <ul className="divide-y divide-line rounded-md border border-line">
              {ops.map((op) => {
                const p = op.payload as { receipt_number?: string; payments?: { amount: number }[] };
                return (
                  <li key={op.op_id} className="px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs">{p.receipt_number ?? op.op_id.slice(0, 8)}</span>
                      <StatusBadge status={op.status === "duplicate" ? "applied" : op.status === "syncing" ? "pending" : op.status} label={op.status === "duplicate" ? "Synced" : undefined} />
                    </div>
                    <p className="text-xs text-muted">{new Date(op.created_at).toLocaleString("en-GB")} · {(p.payments ?? []).reduce((s, x) => s + x.amount, 0).toLocaleString()} · attempts {op.attempts}</p>
                    {op.last_error && <p className="mt-0.5 flex items-start gap-1 text-xs text-danger-700"><AlertTriangle className="mt-0.5 size-3 shrink-0" />{op.last_error}</p>}
                    {op.status === "rejected" && <Button size="sm" variant="secondary" className="mt-1" onClick={async () => { await retryOp(engine.db, op.op_id); void engine.sync({ force: true }); }}>Retry</Button>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Drawer>
  );
}

function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: "ok" | "warn" | "bad"; sub?: string }) {
  return (
    <div className="rounded-md border border-line p-2.5">
      <p className="text-2xs font-bold uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={cn("mt-0.5 font-semibold", tone === "warn" && "text-warning-700", tone === "bad" && "text-danger-700", tone === "ok" && "text-success-700")}>{value}</p>
      {sub && <p className="text-2xs text-muted">{sub}</p>}
    </div>
  );
}

// ============================================================ cash session
export interface PosSession { id: string; session_number: string; opening_float: number; auto_opened: boolean }

export function SessionControls({ online, session, canManage, branchId, deviceId, currency, onChange }: {
  online: boolean; session: PosSession | null; canManage: boolean; branchId: string; deviceId: string | null; currency: string; onChange: (closed?: boolean) => void;
}) {
  const [mode, setMode] = useState<null | "open" | "close" | "float">(null);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ expected_cash: number; counted_cash: number; variance: number } | null>(null);
  const toast = useToast();
  if (!canManage) return null;
  const submit = async () => {
    setBusy(true);
    const sb = getBrowserSupabase();
    const { data, error } = mode === "open"
      ? await sb.rpc("open_cash_session", { p_branch: branchId, p_opening_float: Number(amount || 0), p_device: deviceId as string })
      : mode === "float"
        ? await sb.rpc("set_cash_session_float", { p_session: session!.id, p_opening_float: Number(amount || 0) })
        : await sb.rpc("close_cash_session", { p_session: session!.id, p_counted_cash: Number(amount || 0), p_notes: notes || undefined });
    setBusy(false);
    if (error) return toast.error("Cash session", parseDbError(error).message);
    if (mode === "close") setResult(data as never);
    else { toast.success(mode === "float" ? "Starting cash updated" : "Cash session opened"); setMode(null); }
    setAmount("");
    onChange(mode === "close");
  };
  return (
    <>
      <button disabled={!online} onClick={() => { setResult(null); setMode(session ? "close" : "open"); }} className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium disabled:opacity-50", session ? "hover:bg-white/10" : "bg-brand-600 hover:bg-brand-700")} title={online ? undefined : "Cash sessions are opened and closed online"}>
        <Banknote className="size-3.5" /> <span className="hidden sm:inline">{session ? session.session_number : "Open cash session"}</span>
      </button>
      <Modal open={!!mode} onClose={() => setMode(null)} title={mode === "open" ? "Open cash session" : mode === "float" ? `Starting cash for ${session?.session_number ?? "session"}` : `Close ${session?.session_number ?? "session"}`} size="sm"
        footer={result ? <Button onClick={() => setMode(null)}>Done</Button> : <><Button variant="secondary" onClick={() => setMode(null)}>Cancel</Button><Button loading={busy} onClick={submit}>{mode === "open" ? "Open session" : mode === "float" ? "Save" : "Close session"}</Button></>}>
        {result ? (
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt>Expected cash</dt><dd className="tabular">{formatMoney(result.expected_cash, currency)}</dd></div>
            <div className="flex justify-between"><dt>Counted cash</dt><dd className="tabular">{formatMoney(result.counted_cash, currency)}</dd></div>
            <div className={cn("flex justify-between font-semibold", result.variance === 0 ? "text-success-700" : "text-danger-700")}><dt>Variance</dt><dd className="tabular">{formatMoney(result.variance, currency)}</dd></div>
          </dl>
        ) : (
          <div className="space-y-3">
            {mode === "close" && session && (
              <p className="rounded-md bg-cloud px-3 py-2 text-xs text-muted">
                {session.auto_opened ? "Opened automatically" : "Opened"} with {formatMoney(session.opening_float, currency)} starting cash.{" "}
                <button type="button" className="font-semibold text-brand-700 underline" onClick={() => { setAmount(String(session.opening_float || "")); setMode("float"); }}>Change starting cash</button>
              </p>
            )}
            <Field label={mode === "open" ? "Opening float (cash in drawer)" : mode === "float" ? "Cash that was in the drawer when the session started" : "Counted cash in drawer"} required><Input type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
            {mode === "float" && <p className="text-xs text-muted">Sessions open automatically with 0. Enter the float you started with so the closing count balances. The change is recorded in the audit log.</p>}
            {mode === "close" && <Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>}
            {mode === "close" && <p className="text-xs text-muted">Count the cash before seeing the expected figure. Any variance is recorded and posted.</p>}
          </div>
        )}
      </Modal>
    </>
  );
}

// ============================================================ camera barcode scanning
export function CameraScanner({ onClose, onDetect }: { onClose: () => void; onDetect: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    (async () => {
      try {
        const Detector = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "data_matrix"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) return onDetect(codes[0].rawValue);
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Camera unavailable");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDetect]);
  return (
    <Modal open onClose={onClose} title="Scan barcode" size="md">
      {err ? <Notice tone="danger">{err}</Notice> : <video ref={video} className="aspect-video w-full rounded-md bg-black object-cover" muted playsInline />}
    </Modal>
  );
}
