"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";
import { useState } from "react";
import { formatMoney, markupFromPrice, priceFromMarkup } from "@pharmaxis/core";

type Option = { id: string; name: string };
export interface ProductFormValues {
  sku?: string;
  name?: string;
  generic_name?: string | null;
  kind?: string;
  category_id?: string | null;
  brand_id?: string | null;
  tax_rate_id?: string | null;
  active_ingredients?: string | null;
  strength?: string | null;
  dosage_form?: string | null;
  base_unit?: string;
  pack_size_description?: string | null;
  prescription_class?: string;
  requires_expiry?: boolean;
  selling_price?: number;
  default_purchase_price?: number | null;
  reorder_level?: number;
  reorder_quantity?: number;
  notes?: string | null;
}

export function ProductForm({
  action,
  initial,
  categories,
  brands,
  dosageForms,
  taxRates,
  canSeeCost,
  currency,
  cancelHref,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  initial?: ProductFormValues;
  categories: Option[];
  brands: Option[];
  dosageForms: string[];
  taxRates: (Option & { rate_pct: number })[];
  canSeeCost: boolean;
  currency: string;
  cancelHref: string;
}) {
  const v = initial ?? {};
  const isNew = !initial;
  return (
    <ActionForm action={action} className="space-y-4">
      {(s, pending) => {
        const e = s.fieldErrors ?? {};
        return (
          <>
            <Card>
              <CardHeader title="Identification" description="How the product is found at the counter and on reports." />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Product name" htmlFor="name" required error={e.name} className="lg:col-span-2">
                  <Input id="name" name="name" defaultValue={v.name} placeholder="e.g. Panadol Extra 500mg tablets" autoFocus={isNew} invalid={!!e.name} />
                </Field>
                <Field label="Product code (SKU)" htmlFor="sku" required={!isNew} error={e.sku} hint={isNew ? "Leave blank to create one automatically" : "Unique within your organisation"}>
                  <Input id="sku" name="sku" defaultValue={v.sku} className="font-mono" invalid={!!e.sku} placeholder={isNew ? "Automatic" : undefined} />
                </Field>
                <Field label="Generic name" htmlFor="generic_name" error={e.generic_name}>
                  <Input id="generic_name" name="generic_name" defaultValue={v.generic_name ?? ""} placeholder="e.g. Paracetamol" />
                </Field>
                <Field label="Active ingredients" htmlFor="active_ingredients" className="lg:col-span-2">
                  <Input id="active_ingredients" name="active_ingredients" defaultValue={v.active_ingredients ?? ""} placeholder="e.g. Paracetamol 500mg, Caffeine 65mg" />
                </Field>
                <Field label="Product type" htmlFor="kind">
                  <Select id="kind" name="kind" defaultValue={v.kind ?? "medicine"}>
                    <option value="medicine">Medicine</option>
                    <option value="medical_device">Medical device</option>
                    <option value="supplement">Supplement</option>
                    <option value="cosmetic">Cosmetic / personal care</option>
                    <option value="consumable">Consumable</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                <Field label="Category" htmlFor="category_id">
                  <Select id="category_id" name="category_id" defaultValue={v.category_id ?? ""}>
                    <option value="">Uncategorised</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Brand" htmlFor="brand_id">
                  <Select id="brand_id" name="brand_id" defaultValue={v.brand_id ?? ""}>
                    <option value="">—</option>
                    {brands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                {isNew && (
                  <Field label="Barcode" htmlFor="barcode" error={e.barcode} hint="Scan or type. More barcodes can be added later.">
                    <Input id="barcode" name="barcode" className="font-mono" />
                  </Field>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Form, strength and units" description="Stock is counted in whole base units (tablets, capsules, bottles). Strips and boxes are worked out at the till." />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Strength" htmlFor="strength">
                  <Input id="strength" name="strength" defaultValue={v.strength ?? ""} placeholder="e.g. 500mg, 250mg/5ml" />
                </Field>
                <Field label="Dosage form" htmlFor="dosage_form">
                  <Input id="dosage_form" name="dosage_form" defaultValue={v.dosage_form ?? ""} list="dosage-forms" />
                  <datalist id="dosage-forms">{dosageForms.map((d) => <option key={d} value={d} />)}</datalist>
                </Field>
                <Field label="Base unit" htmlFor="base_unit" required error={e.base_unit} hint="Smallest unit sold">
                  <Input id="base_unit" name="base_unit" defaultValue={v.base_unit ?? "tablet"} />
                </Field>
                {isNew ? (
                  <>
                    <Field label="Base units per strip" htmlFor="per_strip" hint="Leave empty if not sold in strips">
                      <Input id="per_strip" name="per_strip" type="number" min="2" step="1" placeholder="e.g. 10" />
                    </Field>
                    <Field label="Strips per box" htmlFor="strips_per_box" hint="Or units per box if no strips">
                      <Input id="strips_per_box" name="strips_per_box" type="number" min="1" step="1" placeholder="e.g. 10" />
                    </Field>
                    <Field label="Strip price" htmlFor="strip_price" hint="Empty = unit price × units">
                      <Input id="strip_price" name="strip_price" type="number" min="0" step="any" />
                    </Field>
                    <Field label="Box price" htmlFor="box_price" hint="Set lower for a bulk discount">
                      <Input id="box_price" name="box_price" type="number" min="0" step="any" />
                    </Field>
                  </>
                ) : (
                  <Field label="Pack description" htmlFor="pack_size_description" hint="Manage strips and boxes under Pack units on the product page">
                    <Input id="pack_size_description" name="pack_size_description" defaultValue={v.pack_size_description ?? ""} placeholder="e.g. 10 x 10 blister" />
                  </Field>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Pricing and stock control" />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <PricingFields initialPrice={v.selling_price} initialCost={v.default_purchase_price ?? null} canSeeCost={canSeeCost} currency={currency} error={e.selling_price} />
                <Field label="Reorder level" htmlFor="reorder_level" hint="Alert when sellable stock falls to this">
                  <Input id="reorder_level" name="reorder_level" type="number" min="0" step="1" defaultValue={v.reorder_level ?? 0} />
                </Field>
                <Field label="Reorder quantity" htmlFor="reorder_quantity">
                  <Input id="reorder_quantity" name="reorder_quantity" type="number" min="0" step="1" defaultValue={v.reorder_quantity ?? 0} />
                </Field>
                <Field label="Tax rate" htmlFor="tax_rate_id" hint={taxRates.length ? undefined : "No tax rates configured (Settings → Tax)"}>
                  <Select id="tax_rate_id" name="tax_rate_id" defaultValue={v.tax_rate_id ?? ""} disabled={!taxRates.length}>
                    <option value="">No tax</option>
                    {taxRates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.rate_pct}%)</option>)}
                  </Select>
                </Field>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Dispensing controls" description="Classifications are business configuration. Confirm legal classifications against current NDA guidance." />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <Field label="Classification" htmlFor="prescription_class">
                  <Select id="prescription_class" name="prescription_class" defaultValue={v.prescription_class ?? "none"}>
                    <option value="none">Unrestricted (general sale)</option>
                    <option value="pharmacy_only">Pharmacy only</option>
                    <option value="prescription_only">Prescription only — requires a verified prescription</option>
                    <option value="controlled">Controlled — requires a verified prescription</option>
                  </Select>
                </Field>
                <div className="flex items-end pb-2">
                  <Checkbox name="requires_expiry" defaultChecked={v.requires_expiry ?? true} label="Batches require an expiry date" hint="Recommended for all medicines" />
                </div>
                <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
                  <Textarea id="notes" name="notes" defaultValue={v.notes ?? ""} rows={2} />
                </Field>
              </CardBody>
            </Card>

            <div className="flex justify-end gap-2">
              <LinkButton href={cancelHref}>Cancel</LinkButton>
              <Button type="submit" loading={pending}>{isNew ? "Create product" : "Save changes"}</Button>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}

/**
 * Selling price, typed directly or worked out from a profit % on the purchase price
 * (selling price = purchase price × (1 + profit % / 100)). The form always submits the price.
 */
function PricingFields({ initialPrice, initialCost, canSeeCost, currency, error }: { initialPrice?: number; initialCost: number | null; canSeeCost: boolean; currency: string; error?: string }) {
  const [mode, setMode] = useState<"price" | "profit">("price");
  const [price, setPrice] = useState(initialPrice != null ? String(initialPrice) : "");
  const [cost, setCost] = useState(initialCost != null ? String(initialCost) : "");
  const [pct, setPct] = useState("");
  const costNum = Number(cost);
  const recompute = (c: string, p: string) => {
    const next = c.trim() && p.trim() ? priceFromMarkup(Number(c), Number(p), currency) : null;
    setPrice(next != null ? String(next) : "");
  };
  const currentProfit = cost.trim() && price.trim() ? markupFromPrice(costNum, Number(price)) : null;
  const choose = (m: "price" | "profit") => {
    setMode(m);
    if (m === "profit" && currentProfit != null && currentProfit >= 0) setPct(String(currentProfit));
  };
  return (
    <>
      <div className="sm:col-span-2 lg:col-span-4">
        <span className="mb-1.5 block text-sm font-medium text-ink">Set the selling price by</span>
        <div role="radiogroup" aria-label="Set the selling price by" className="inline-flex rounded-lg border border-line p-0.5">
          {([["price", "Typing the price"], ["profit", "Profit %"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} disabled={k === "profit" && !canSeeCost} onClick={() => choose(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === k ? "bg-brand-700 text-white" : "text-muted hover:text-ink"} disabled:cursor-not-allowed disabled:opacity-50`}>
              {label}
            </button>
          ))}
        </div>
        {!canSeeCost && <p className="mt-1 text-xs text-muted">Profit % needs the purchase price, which your role cannot see.</p>}
      </div>
      {canSeeCost && (
        <Field label="Default purchase price" htmlFor="default_purchase_price" required={mode === "profit"} hint="Guide only — actual cost comes from each batch">
          <Input id="default_purchase_price" name="default_purchase_price" type="number" min="0" step="any" inputMode="decimal" value={cost}
            onChange={(ev) => { setCost(ev.target.value); if (mode === "profit") recompute(ev.target.value, pct); }} />
        </Field>
      )}
      {mode === "profit" && (
        <Field label="Profit %" htmlFor="profit_pct" hint="Added on top of the purchase price">
          <Input id="profit_pct" type="number" min="0" step="any" inputMode="decimal" value={pct} placeholder="e.g. 30"
            onChange={(ev) => { setPct(ev.target.value); recompute(cost, ev.target.value); }} />
        </Field>
      )}
      <Field label="Selling price per base unit" htmlFor="selling_price" required error={error}
        hint={mode === "profit" ? (price ? `Worked out: ${formatMoney(Number(price), currency)}` : "Enter the purchase price and profit %") : currentProfit != null ? `Profit ${currentProfit}% on the purchase price` : undefined}>
        <Input id="selling_price" name="selling_price" type="number" min="0" step="any" inputMode="decimal" value={price} readOnly={mode === "profit"}
          className={mode === "profit" ? "bg-cloud" : undefined} onChange={(ev) => setPrice(ev.target.value)} invalid={!!error} />
      </Field>
    </>
  );
}
