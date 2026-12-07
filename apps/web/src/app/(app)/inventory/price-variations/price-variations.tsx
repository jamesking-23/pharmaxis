"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Percent, TrendingDown, TrendingUp, X } from "lucide-react";
import { adjustPrice, formatMoney, isValidPriceChange } from "@pharmaxis/core";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectFilter, FilterBar } from "@/components/ui/filters";
import { EmptyState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { applyPriceVariation } from "./actions";
import { AutoInfo } from "@/components/ui/info-tip";

interface Row { id: string; sku: string; name: string; base_unit: string; selling_price: number; units: { name: string; selling_price: number }[] }

export function PriceVariations({ products, categories, categoryId, currency }: { products: Row[]; categories: { value: string; label: string }[]; categoryId: string | null; currency: string }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [amount, setAmount] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [pending, startTransition] = useTransition();

  const pct = amount.trim() === "" ? NaN : (direction === "up" ? 1 : -1) * Number(amount);
  const valid = isValidPriceChange(pct);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) : products;
  }, [products, search]);
  const selected = products.filter((p) => !excluded.has(p.id));
  const allVisibleTicked = visible.every((p) => !excluded.has(p.id));
  const money = (n: number) => formatMoney(n, currency);

  const toggle = (id: string) => setExcluded((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleVisible = () => setExcluded((cur) => { const next = new Set(cur); for (const p of visible) { if (allVisibleTicked) next.add(p.id); else next.delete(p.id); } return next; });
  const cancel = () => { setEditing(false); setAmount(""); setExcluded(new Set()); };

  const apply = () => {
    if (!valid || !selected.length) return;
    const label = `${pct > 0 ? "+" : ""}${pct}%`;
    if (!window.confirm(`Change the selling price of ${selected.length} product${selected.length === 1 ? "" : "s"} by ${label}? Strip and box prices change too.`)) return;
    startTransition(async () => {
      const r = await applyPriceVariation({ requestId, pct, productIds: selected.map((p) => p.id), categoryId });
      if (!r.ok) { toast.error("Prices not changed", r.message); return; }
      toast.success(r.message ?? "Prices changed");
      setRequestId(crypto.randomUUID());
      cancel();
      router.refresh();
    });
  };

  return (
    <Card>
      <FilterBar>
        <div className="relative w-full sm:w-72">
          <input className="input" placeholder="Search name or code…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
        </div>
        <SelectFilter param="category" label="Category" allLabel="All categories" options={categories} />
        <div className="ml-auto">
          {!editing ? (
            <Button type="button" onClick={() => setEditing(true)} disabled={!products.length} icon={<Percent className="size-4" />}>Edit for all</Button>
          ) : (
            <Button type="button" variant="ghost" onClick={cancel} icon={<X className="size-4" />}>Cancel</Button>
          )}
        </div>
      </FilterBar>

      {editing && (
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-brand-50/60 px-5 py-4">
          <div>
            <span className="mb-1.5 flex items-start text-sm font-medium text-ink">Change<AutoInfo label="Change" /></span>
            <div role="radiogroup" aria-label="Increase or decrease" className="inline-flex rounded-lg border border-line bg-white p-0.5">
              {([["up", "Increase", TrendingUp], ["down", "Decrease", TrendingDown]] as const).map(([k, label, Icon]) => (
                <button key={k} type="button" role="radio" aria-checked={direction === k} onClick={() => setDirection(k)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${direction === k ? (k === "up" ? "bg-brand-700 text-white" : "bg-danger-600 text-white") : "text-muted hover:text-ink"}`}>
                  <Icon className="size-4" />{label}
                </button>
              ))}
            </div>
          </div>
          <div className="block">
            <span className="mb-1.5 flex items-start text-sm font-medium text-ink"><label htmlFor="pv-percent">By (%)</label><AutoInfo label="Percentage" /></span>
            <input id="pv-percent" className="input w-32" type="number" min="0" step="any" inputMode="decimal" placeholder="e.g. 10" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Percentage" autoFocus />
          </div>
          <p className="min-w-48 flex-1 pb-2 text-sm text-ink-2">
            {selected.length} of {products.length} product{products.length === 1 ? "" : "s"} ticked{categoryId ? " in this category" : ""}. Untick any product the change should not affect.
            {amount.trim() !== "" && !valid && <span className="block text-danger-700">{direction === "down" ? "A decrease must be less than 100%." : "Enter a percentage up to 1000%."}</span>}
          </p>
          <Button type="button" onClick={apply} loading={pending} disabled={!valid || !selected.length}>
            Apply to {selected.length} product{selected.length === 1 ? "" : "s"}
          </Button>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState title={products.length ? "No products match this search" : "No active products"} description={products.length ? undefined : "Products you create appear here."} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                {editing && (
                  <th className="w-10 px-5 py-3">
                    <input type="checkbox" className="size-4 accent-brand-700" checked={allVisibleTicked} onChange={toggleVisible} aria-label={allVisibleTicked ? "Untick all shown" : "Tick all shown"} />
                  </th>
                )}
                <th className={`py-3 font-semibold ${editing ? "pr-4" : "px-5"}`}>Product</th>
                <th className="px-4 py-3 text-right font-semibold">Current price</th>
                {editing && valid && <th className="px-5 py-3 text-right font-semibold">New price</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((p) => {
                const on = !excluded.has(p.id);
                const show = editing && valid && on;
                return (
                  <tr key={p.id} className={editing && !on ? "opacity-55" : undefined}>
                    {editing && (
                      <td className="px-5 py-3 align-top">
                        <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={on} onChange={() => toggle(p.id)} aria-label={`${on ? "Untick" : "Tick"} ${p.name}`} />
                      </td>
                    )}
                    <td className={`py-3 align-top ${editing ? "pr-4" : "px-5"}`}>
                      <span className="font-medium text-ink">{p.name}</span>
                      <span className="block text-xs text-muted">{p.sku}</span>
                    </td>
                    <td className="px-4 py-3 text-right align-top tabular-nums">
                      {money(p.selling_price)} <span className="text-xs text-muted">/ {p.base_unit}</span>
                      {p.units.map((u) => <span key={u.name} className="block text-xs text-muted">{u.name}: {money(u.selling_price)}</span>)}
                    </td>
                    {editing && valid && (
                      <td className="px-5 py-3 text-right align-top font-semibold tabular-nums">
                        {show ? (
                          <>
                            <span className={pct > 0 ? "text-brand-700" : "text-danger-700"}>{money(adjustPrice(p.selling_price, pct, currency))}</span>
                            {p.units.map((u) => <span key={u.name} className="block text-xs font-normal text-ink-2">{u.name}: {money(adjustPrice(u.selling_price, pct, currency))}</span>)}
                          </>
                        ) : <span className="text-xs font-normal text-muted">Unchanged</span>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
