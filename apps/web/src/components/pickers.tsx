"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { searchTerm } from "@/lib/query";

export interface PickedProduct {
  id: string;
  sku: string;
  name: string;
  base_unit: string;
  selling_price: number;
  requires_expiry: boolean;
  initial_batch_number?: string | null;
  initial_expiry_date?: string | null;
  generic_name: string | null;
  strength: string | null;
}

/** Type-ahead product search (name, generic, code or exact barcode). */
export function ProductPicker({ orgId, onPick, placeholder = "Search product or scan barcode…", autoFocus }: { orgId: string; onPick: (p: PickedProduct) => void; placeholder?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickedProduct[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  useEffect(() => {
    const term = searchTerm(q);
    if (!term) return;
    const t = setTimeout(async () => {
      const sb = getBrowserSupabase();
      const cols = "id, sku, name, base_unit, selling_price, requires_expiry, generic_name, strength, initial_batch_number, initial_expiry_date";
      const [byText, byBarcode] = await Promise.all([
        sb.from("products").select(cols).eq("org_id", orgId).eq("status", "active").or(`name.ilike.%${term}%,sku.ilike.%${term}%,generic_name.ilike.%${term}%`).order("name").limit(12),
        sb.from("product_barcodes").select(`products(${cols})`).eq("org_id", orgId).eq("barcode", q.trim()).limit(1),
      ]);
      const fromBarcode = (byBarcode.data ?? []).map((b) => b.products as unknown as PickedProduct).filter(Boolean);
      const merged = [...fromBarcode, ...((byText.data ?? []) as PickedProduct[]).filter((p) => !fromBarcode.some((b) => b.id === p.id))];
      setResults(merged);
      setActive(0);
      setOpen(true);
      if (fromBarcode.length === 1 && byText.data?.length === 0) {
        onPickRef.current(fromBarcode[0]!);
        setQ("");
        setOpen(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [q, orgId]);
  useEffect(() => {
    const h = (e: MouseEvent) => boxRef.current && !boxRef.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const pick = (p: PickedProduct) => {
    onPick(p);
    setQ("");
    setOpen(false);
  };
  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input
        className="input pl-8"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (!open || !results.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); pick(results[active]!); }
          if (e.key === "Escape") setOpen(false);
        }}
        aria-label="Product search"
      />
      {open && searchTerm(q) && (
        <ul className="absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-pop" role="listbox">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted">No active products match “{q}”.</li>
          ) : (
            results.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === active}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left ${i === active ? "bg-brand-50" : "hover:bg-cloud"}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{[p.sku, p.generic_name, p.strength].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

export interface PickedBatch {
  id: string;
  batch_number: string;
  expiry_date: string | null;
  qty_on_hand: number;
  status: string;
}

export function useBatches(productId: string | null, branchId: string | null, includeEmpty = false) {
  const [batches, setBatches] = useState<PickedBatch[]>([]);
  useEffect(() => {
    if (!productId || !branchId) return;
    let q = getBrowserSupabase().from("batches").select("id, batch_number, expiry_date, qty_on_hand, status").eq("product_id", productId).eq("branch_id", branchId).neq("status", "disposed").order("expiry_date", { ascending: true, nullsFirst: false });
    if (!includeEmpty) q = q.gt("qty_on_hand", 0);
    q.then(({ data }) => setBatches(data ?? []));
  }, [productId, branchId, includeEmpty]);
  return batches;
}
