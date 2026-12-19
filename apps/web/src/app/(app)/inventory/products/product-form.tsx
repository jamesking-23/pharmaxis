"use client";
import { BarcodeInput } from "@/components/barcode-scanner";
import { ActionForm } from "@/components/ui/action-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";
import { useEffect, useState } from "react";
import { buildPackLadder, formatMoney, helpFor, isAmountExpression, markupFromPrice, parseAmountExpression, priceFromMarkup, SELL_FORMS } from "@pharmaxis/core";
import { DateInput } from "@/components/ui/date-input";
import { AutoInfo } from "@/components/ui/info-tip";
import { CategorySelect } from "./category-select";

const todayIso = () => new Date().toLocaleDateString("en-CA");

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
  min_selling_price?: number | null;
  reorder_level?: number;
  reorder_quantity?: number;
  initial_batch_number?: string | null;
  initial_expiry_date?: string | null;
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
  stockBranches = [],
  defaultBranch,
  stock,
  barcodes = [],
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
  /** Branches where this user may put stock in (new products only); empty hides the stock section. */
  stockBranches?: Option[];
  defaultBranch?: string;
  /** Edit only: batches with stock that this user may change, and the product's pack sizes. */
  stock?: StockEditInfo;
  /** Edit only: the product's barcodes, which can be corrected or removed here. */
  barcodes?: { id: string; barcode: string; unit_name: string | null }[];
}) {
  const v = initial ?? {};
  const isNew = !initial;
  const [sell, setSell] = useState<SellInfo>({ unit: "tablet", unitLabel: "tablets", packs: [{ name: "Strip", factor: 10 }, { name: "Box", factor: 100 }] });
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
                <Field label="Category" htmlFor="category_id" required error={e.category_id} hint="Not listed? Pick “+ New category…”">
                  <CategorySelect categories={categories} defaultValue={v.category_id} invalid={!!e.category_id} />
                </Field>
                <Field label="Brand" htmlFor="brand_id">
                  <Select id="brand_id" name="brand_id" defaultValue={v.brand_id ?? ""}>
                    <option value="">—</option>
                    {brands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                {isNew && (
                  <Field label="Strength" htmlFor="strength">
                    <Input id="strength" name="strength" placeholder="e.g. 500mg, 250mg/5ml" />
                  </Field>
                )}
                {isNew && (
                  <Field label="Barcode" htmlFor="barcode" error={e.barcode} hint="Scan or type. More barcodes can be added later.">
                    <BarcodeInput id="barcode" name="barcode" invalid={!!e.barcode} />
                  </Field>
                )}
              </CardBody>
            </Card>

            {isNew ? (
              <SoldAndPriced canSeeCost={canSeeCost} currency={currency} errors={e} onSell={setSell} />
            ) : (
              <>
                <Card>
                  <CardHeader title="Form, strength and units" description="Stock is counted in whole base units (tablets, capsules, bottles). Manage strips and boxes under Pack units on the product page." />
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
                    <Field label="Pack description" htmlFor="pack_size_description">
                      <Input id="pack_size_description" name="pack_size_description" defaultValue={v.pack_size_description ?? ""} placeholder="e.g. 10 x 10 blister" />
                    </Field>
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Pricing" />
                  <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <PricingFields initialPrice={v.selling_price} initialCost={v.default_purchase_price ?? null} canSeeCost={canSeeCost} currency={currency} error={e.selling_price} />
                  </CardBody>
                </Card>
              </>
            )}

            <Card>
              <CardHeader title="Stock control" />
              <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Lowest selling price" info="Sellers can agree a lower price with a customer at the till, but never below this (per base unit). Leave blank and the purchase cost is the limit. Owners are not limited." htmlFor="min_selling_price" error={e.min_selling_price} hint={`Per base unit, ${currency}. Optional`}>
                  <Input id="min_selling_price" name="min_selling_price" type="number" min="0" step="any" inputMode="decimal" defaultValue={v.min_selling_price ?? ""} placeholder="Purchase cost" invalid={!!e.min_selling_price} />
                </Field>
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
                {!isNew && (
                  <div className="flex items-end pb-2">
                    <Checkbox name="requires_expiry" defaultChecked={v.requires_expiry ?? true} label="Batches require an expiry date" hint="Recommended for all medicines" />
                  </div>
                )}
                <Field label="Notes" htmlFor="notes" className="sm:col-span-2">
                  <Textarea id="notes" name="notes" defaultValue={v.notes ?? ""} rows={2} />
                </Field>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Batch and expiry" description="The batch number and expiry date printed on the pack. They are filled in for you when this product's stock is received." />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <Field label="Batch number" htmlFor="initial_batch_number" error={e.initial_batch_number}>
                  <Input id="initial_batch_number" name="initial_batch_number" defaultValue={v.initial_batch_number ?? ""} className="font-mono uppercase placeholder:normal-case" placeholder="e.g. BN2025-118" />
                </Field>
                <Field label="Expiry date" htmlFor="initial_expiry_date" error={e.initial_expiry_date}>
                  <DateInput id="initial_expiry_date" name="initial_expiry_date" defaultValue={v.initial_expiry_date ?? ""} min={isNew ? todayIso() : undefined} aria-label="Expiry date" invalid={!!e.initial_expiry_date} />
                </Field>
              </CardBody>
            </Card>

            {!isNew ? (
              <Card>
                <CardHeader title="Barcodes" description="Correct a barcode, clear it to remove it, or add a new one. Scanning any of them at the till finds this product." />
                <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {barcodes.map((b) => (
                    <Field key={b.id} label={b.unit_name ? `Barcode (${b.unit_name})` : "Barcode"} htmlFor={`barcode_edit.${b.id}`} error={e[`barcode_edit.${b.id}`]}>
                      <BarcodeInput id={`barcode_edit.${b.id}`} name={`barcode_edit.${b.id}`} defaultValue={b.barcode} placeholder="Cleared: removed on save" invalid={!!e[`barcode_edit.${b.id}`]} />
                    </Field>
                  ))}
                  <Field label="Add a barcode" htmlFor="barcode" error={e.barcode} hint="Scan or type">
                    <BarcodeInput id="barcode" name="barcode" invalid={!!e.barcode} />
                  </Field>
                </CardBody>
              </Card>
            ) : null}

            {!isNew && stock ? <StockOnHandEditor stock={stock} branches={stockBranches} defaultBranch={defaultBranch} errors={e} requiresExpiry={v.requires_expiry ?? true} /> : null}
            {isNew && stockBranches.length > 0 ? <StockBeingAdded sell={sell} branches={stockBranches} defaultBranch={defaultBranch} errors={e} canSeeCost={canSeeCost} /> : null}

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
function PricingFields({ initialPrice, initialCost, canSeeCost, currency, error, unit = "base unit", onPrice }: { initialPrice?: number; initialCost: number | null; canSeeCost: boolean; currency: string; error?: string; unit?: string; onPrice?: (price: number | null) => void }) {
  const [mode, setMode] = useState<"price" | "profit">("price");
  const [price, setPrice] = useState(initialPrice != null ? String(initialPrice) : "");
  const [cost, setCost] = useState(initialCost != null ? String(initialCost) : "");
  const [pct, setPct] = useState("");
  const costNum = parseAmountExpression(cost) ?? NaN;
  const costCalc = isAmountExpression(cost);
  const report = (v: string) => { setPrice(v); onPrice?.(v.trim() === "" ? null : Number(v)); };
  const recompute = (c: string, p: string) => {
    const cv = parseAmountExpression(c);
    const next = cv != null && p.trim() ? priceFromMarkup(cv, Number(p), currency) : null;
    report(next != null ? String(next) : "");
  };
  const currentProfit = Number.isFinite(costNum) && price.trim() ? markupFromPrice(costNum, Number(price)) : null;
  const choose = (m: "price" | "profit") => {
    setMode(m);
    if (m === "profit" && currentProfit != null && currentProfit >= 0) setPct(String(currentProfit));
  };
  return (
    <>
      <div className="sm:col-span-2 lg:col-span-4">
        <span className="mb-1.5 flex items-start text-sm font-medium text-ink">Set the selling price by<AutoInfo label="Set the selling price by" /></span>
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
        <Field label={unit === "base unit" ? "Default purchase price" : `Purchase price per ${unit}`} info={helpFor("Default purchase price")} htmlFor="default_purchase_price" required={mode === "profit"} hint={costCalc ? `= ${formatMoney(costNum, currency)} per ${unit}` : cost.trim() && !Number.isFinite(costNum) ? undefined : "Type the price, or box price / units per box (e.g. 22000/12)"}
          error={cost.trim() && !Number.isFinite(costNum) ? "Enter a number, or box price / units (e.g. 22000/12)" : undefined}>
          <Input id="default_purchase_price" type="text" inputMode="decimal" value={cost} placeholder="e.g. 1500 or 22000/12" invalid={!!cost.trim() && !Number.isFinite(costNum)}
            onChange={(ev) => { setCost(ev.target.value); if (mode === "profit") recompute(ev.target.value, pct); }} />
          <input type="hidden" name="default_purchase_price" value={Number.isFinite(costNum) ? String(costNum) : ""} />
        </Field>
      )}
      {mode === "profit" && (
        <Field label="Profit %" htmlFor="profit_pct" hint="Added on top of the purchase price">
          <Input id="profit_pct" type="number" min="0" step="any" inputMode="decimal" value={pct} placeholder="e.g. 30"
            onChange={(ev) => { setPct(ev.target.value); recompute(cost, ev.target.value); }} />
        </Field>
      )}
      <Field label={unit === "base unit" ? "Selling price per base unit" : `Price per ${unit}`} info={helpFor("Selling price per base unit")} htmlFor="selling_price" required error={error}
        hint={mode === "profit" ? (price ? `Worked out: ${formatMoney(Number(price), currency)}` : "Enter the purchase price and profit %") : currentProfit != null ? `Profit ${currentProfit}% on the purchase price` : undefined}>
        <Input id="selling_price" name="selling_price" type="number" min="0" step="any" inputMode="decimal" value={price} readOnly={mode === "profit"}
          className={mode === "profit" ? "bg-cloud" : undefined} onChange={(ev) => report(ev.target.value)} invalid={!!error} />
      </Field>
    </>
  );
}

type FormChoice = (typeof SELL_FORMS)[number]["unit"] | "other";
const n = (v: string) => (v.trim() === "" ? null : Number(v));

/**
 * New product: "How is it sold?" (the same choices as the Android app), the pack ladder it implies,
 * and the prices for the base unit, strip and box.
 */
function SoldAndPriced({ canSeeCost, currency, errors, onSell }: { canSeeCost: boolean; currency: string; errors: Record<string, string | undefined>; onSell: (s: SellInfo) => void }) {
  const [choice, setChoice] = useState<FormChoice>("tablet");
  const [customUnit, setCustomUnit] = useState("");
  const [customForm, setCustomForm] = useState("");
  const [perStrip, setPerStrip] = useState("10");
  const [stripsPerBox, setStripsPerBox] = useState("10");
  const [price, setPrice] = useState<number | null>(null);
  const [requiresExpiry, setRequiresExpiry] = useState(true);
  const form = SELL_FORMS.find((f) => f.unit === choice);
  const unit = form ? form.unit : customUnit.trim().toLowerCase() || "unit";
  const packs = form ? form.packs : true;
  const ladder = packs ? buildPackLadder(n(perStrip) ? { perStrip: n(perStrip), stripsPerBox: n(stripsPerBox) } : { perBox: n(stripsPerBox) }) : [];
  const strip = ladder.find((u) => u.name === "Strip");
  const box = ladder.find((u) => u.name === "Box");
  const money = (v: number) => formatMoney(v, currency);
  const suggest = (factor: number) => (price != null && price > 0 ? Math.round(price * factor * 100) / 100 : null);
  const plural = (w: string) => (/s$/.test(w) ? w : `${w}s`);
  const pick = (c: FormChoice) => { setChoice(c); const f = SELL_FORMS.find((x) => x.unit === c); setRequiresExpiry(f ? f.expiry : true); };
  const unitLabel = form && form.packs ? form.label.toLowerCase() : plural(unit);
  const ladderKey = ladder.map((u) => `${u.name}:${u.factor}`).join(",");
  useEffect(() => {
    onSell({ unit, unitLabel, packs: ladderKey ? ladderKey.split(",").map((x) => { const [name, f] = x.split(":"); return { name: name!, factor: Number(f) }; }) : [] });
  }, [unit, unitLabel, ladderKey, onSell]);

  return (
    <Card>
      <CardHeader title="How is it sold?" description="Stock is counted in the smallest unit. Larger packs (strips, boxes) are worked out for you at the till." />
      <CardBody className="space-y-4">
        <div role="radiogroup" aria-label="How is it sold?" className="flex flex-wrap gap-2">
          {[...SELL_FORMS.map((f) => [f.unit, f.label] as const), ["other", "Other…"] as const].map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={choice === k} onClick={() => pick(k)}
              className={`h-9 rounded-lg border px-3.5 text-sm font-semibold ${choice === k ? "border-brand-700 bg-brand-700 text-paper" : "border-line-strong bg-white text-ink hover:border-brand-600/60"}`}>
              {label}
            </button>
          ))}
        </div>
        <input type="hidden" name="base_unit" value={unit} />
        <input type="hidden" name="dosage_form" value={form ? form.dosageForm : customForm} />
        {choice === "other" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Base unit" htmlFor="custom_unit" required error={errors.base_unit} hint="The smallest unit you sell, e.g. ml, pair, roll">
              <Input id="custom_unit" value={customUnit} onChange={(ev) => setCustomUnit(ev.target.value)} placeholder="e.g. roll" />
            </Field>
            <Field label="Dosage form" htmlFor="custom_form">
              <Input id="custom_form" value={customForm} onChange={(ev) => setCustomForm(ev.target.value)} placeholder="e.g. Bandage" />
            </Field>
          </div>
        )}
        {packs && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`${form ? form.label : plural(unit)} per strip`} info={helpFor("Base units per strip")} htmlFor="per_strip" hint="Leave empty if not sold in strips">
                <Input id="per_strip" name="per_strip" type="number" min="2" step="1" value={perStrip} onChange={(ev) => setPerStrip(ev.target.value)} />
              </Field>
              <Field label={n(perStrip) ? "Strips per box" : `${form ? form.label : plural(unit)} per box`} info={helpFor("Strips per box")} htmlFor="strips_per_box" hint="Leave empty if not sold in boxes">
                <Input id="strips_per_box" name="strips_per_box" type="number" min="1" step="1" value={stripsPerBox} onChange={(ev) => setStripsPerBox(ev.target.value)} />
              </Field>
            </div>
            <p className="rounded-lg bg-brand-50 px-3.5 py-2.5 text-sm font-semibold text-brand-800" aria-live="polite">
              {box && strip ? `1 Box = ${box.factor / strip.factor} Strips = ${box.factor} ${plural(unit)}` : strip ? `1 Strip = ${strip.factor} ${plural(unit)}` : box ? `1 Box = ${box.factor} ${plural(unit)}` : `Sold per ${unit} only`}
            </p>
          </>
        )}
        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <PricingFields initialCost={null} canSeeCost={canSeeCost} currency={currency} error={errors.selling_price} unit={unit} onPrice={setPrice} />
          {strip && (
            <Field label="Price per strip" htmlFor="strip_price" hint={suggest(strip.factor) != null ? `Empty = ${money(suggest(strip.factor)!)}` : "Empty = unit price × units"}>
              <Input id="strip_price" name="strip_price" type="number" min="0" step="any" inputMode="decimal" placeholder={suggest(strip.factor) != null ? String(suggest(strip.factor)) : "auto"} />
            </Field>
          )}
          {box && (
            <Field label="Price per box" htmlFor="box_price" hint="Set lower to give a bulk discount">
              <Input id="box_price" name="box_price" type="number" min="0" step="any" inputMode="decimal" placeholder={suggest(box.factor) != null ? String(suggest(box.factor)) : "auto"} />
            </Field>
          )}
        </div>
        <Checkbox name="requires_expiry" checked={requiresExpiry} onChange={(ev) => setRequiresExpiry(ev.target.checked)} label="Batches require an expiry date" hint="Recommended for all medicines; devices usually have none" />
      </CardBody>
    </Card>
  );
}

type SellInfo = { unit: string; unitLabel: string; packs: { name: string; factor: number }[] };

/** New products: the quantity already on the shelf, counted in units, strips or boxes. Posted as opening stock with the batch and expiry below. */
function StockBeingAdded({ sell, branches, defaultBranch, errors, canSeeCost }: { sell: SellInfo; branches: Option[]; defaultBranch?: string; errors: Record<string, string | undefined>; canSeeCost: boolean }) {
  const [qty, setQty] = useState("");
  const [countedIn, setCountedIn] = useState("unit");
  const pack = sell.packs.find((p) => p.name === countedIn);
  const factor = pack?.factor ?? 1;
  const q = Number(qty);
  const total = qty !== "" && Number.isFinite(q) && q > 0 ? q * factor : 0;
  const plural = (w: string) => (/s$/.test(w) ? w : `${w}s`);
  const branchDefault = branches.some((b) => b.id === defaultBranch) ? defaultBranch : branches[0]?.id;
  return (
    <Card>
      <CardHeader title="Stock being added" description="How much of this product you are putting on the shelf now. Leave empty to add stock later by receiving goods." />
      <CardBody className="grid gap-4 sm:grid-cols-3">
        <Field label="Quantity" htmlFor="stock_qty" error={errors.stock_qty}>
          <Input id="stock_qty" name="stock_qty" type="number" min="0" step="1" inputMode="numeric" value={qty} onChange={(ev) => setQty(ev.target.value)} placeholder="e.g. 5" />
        </Field>
        <Field label="Counted in" htmlFor="stock_unit">
          <Select id="stock_unit" name="stock_unit" value={pack ? countedIn : "unit"} onChange={(ev) => setCountedIn(ev.target.value)}>
            <option value="unit">{sell.unitLabel}</option>
            {sell.packs.map((p) => <option key={p.name} value={p.name}>{plural(p.name.toLowerCase())} ({p.factor} {sell.unitLabel} each)</option>)}
          </Select>
        </Field>
        {branches.length > 1 ? (
          <Field label="Branch" htmlFor="stock_branch_id">
            <Select id="stock_branch_id" name="stock_branch_id" defaultValue={branchDefault}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        ) : <input type="hidden" name="stock_branch_id" value={branchDefault ?? ""} />}
        <p className="text-sm text-muted sm:col-span-3" aria-live="polite">
          {total > 0
            ? <>Adds <strong className="text-ink">{total.toLocaleString()} {sell.unitLabel}</strong> to stock{branches.length === 1 ? ` at ${branches[0]!.name}` : ""}, with the batch number and expiry date above.{canSeeCost ? " Valued at the purchase price above." : ""}</>
            : "No stock will be added now."}
        </p>
      </CardBody>
    </Card>
  );
}

export type StockEditInfo = {
  unitLabel: string;
  packs: { name: string; factor: number }[];
  batches: { id: string; branch: string; batch_number: string; expiry_date: string | null; qty_on_hand: number; canAdjust: boolean; canEditDetails: boolean }[];
};

/** Edit product: change each batch's quantity, batch number and expiry, and add more stock. */
function StockOnHandEditor({ stock, branches, defaultBranch, errors, requiresExpiry }: { stock: StockEditInfo; branches: Option[]; defaultBranch?: string; errors: Record<string, string | undefined>; requiresExpiry: boolean }) {
  const [qty, setQty] = useState("");
  const [countedIn, setCountedIn] = useState("unit");
  const factor = stock.packs.find((p) => p.name === countedIn)?.factor ?? 1;
  const q = Number(qty);
  const total = qty !== "" && Number.isInteger(q) && q > 0 ? q * factor : 0;
  const plural = (w: string) => (/s$/.test(w) ? w : `${w}s`);
  const branchDefault = branches.some((b) => b.id === defaultBranch) ? defaultBranch : branches[0]?.id;
  const ladder = stock.packs.length ? ` (${stock.packs.map((p) => `1 ${p.name.toLowerCase()} = ${p.factor}`).join(", ")})` : "";
  return (
    <Card>
      <CardHeader title="Stock" description={`Quantities are in ${stock.unitLabel}${ladder}. A changed quantity is saved as a stock adjustment (count correction), so the history and stock value stay correct.`} />
      <CardBody className="space-y-4">
        {stock.batches.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-muted"><th className="pb-2 pr-3 font-medium">Batch number</th><th className="pb-2 pr-3 font-medium">Expiry date</th><th className="pb-2 pr-3 font-medium">Quantity ({stock.unitLabel})</th><th className="pb-2 font-medium">Branch</th></tr></thead>
              <tbody>
                {stock.batches.map((b) => (
                  <tr key={b.id} className="align-top">
                    <td className="py-1 pr-3">
                      <input type="hidden" name={`batch.${b.id}.was`} value={b.qty_on_hand} />
                      <input type="hidden" name={`batch.${b.id}.orig_number`} value={b.batch_number} />
                      <input type="hidden" name={`batch.${b.id}.orig_expiry`} value={b.expiry_date ?? ""} />
                      <Input name={`batch.${b.id}.batch_number`} defaultValue={b.batch_number} aria-label={`Batch number of ${b.batch_number}`} className="font-mono uppercase" readOnly={!b.canEditDetails} />
                    </td>
                    <td className="py-1 pr-3"><DateInput name={`batch.${b.id}.expiry_date`} defaultValue={b.expiry_date ?? ""} aria-label={`Expiry date of ${b.batch_number}`} disabled={!b.canEditDetails} /></td>
                    <td className="py-1 pr-3"><Input name={`batch.${b.id}.qty`} type="number" min="0" step="1" inputMode="numeric" defaultValue={b.qty_on_hand} aria-label={`Quantity of ${b.batch_number}`} readOnly={!b.canAdjust} /></td>
                    <td className="py-3 text-muted">{b.branch}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-muted">No stock on hand in your branches.</p>}
        {stock.batches.some((b) => b.canAdjust) ? (
          <Field label="Reason for the change" htmlFor="stock_note" hint="Optional. Saved with the adjustment.">
            <Input id="stock_note" name="stock_note" placeholder="e.g. Recount on shelf" />
          </Field>
        ) : null}
        {branches.length ? (
          <div className="space-y-3 border-t border-line pt-4">
            <p className="font-medium text-ink">Add more stock</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Quantity" htmlFor="add_qty" error={errors.add_qty}>
                <Input id="add_qty" name="add_qty" type="number" min="0" step="1" inputMode="numeric" value={qty} onChange={(ev) => setQty(ev.target.value)} placeholder="e.g. 5" />
              </Field>
              <Field label="Counted in" htmlFor="add_unit">
                <Select id="add_unit" name="add_unit" value={countedIn} onChange={(ev) => setCountedIn(ev.target.value)}>
                  <option value="unit">{stock.unitLabel}</option>
                  {stock.packs.map((p) => <option key={p.name} value={p.name}>{plural(p.name.toLowerCase())} ({p.factor} {stock.unitLabel} each)</option>)}
                </Select>
              </Field>
              {branches.length > 1 ? (
                <Field label="Branch" htmlFor="add_branch_id">
                  <Select id="add_branch_id" name="add_branch_id" defaultValue={branchDefault}>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                </Field>
              ) : <input type="hidden" name="add_branch_id" value={branchDefault ?? ""} />}
              <Field label="Batch number" htmlFor="add_batch_number">
                <Input id="add_batch_number" name="add_batch_number" className="font-mono uppercase placeholder:normal-case" placeholder="As printed on the pack" />
              </Field>
              <Field label="Expiry date" htmlFor="add_expiry_date" required={requiresExpiry && total > 0} error={errors.add_expiry_date}>
                <DateInput id="add_expiry_date" name="add_expiry_date" aria-label="Expiry date of the stock being added" />
              </Field>
            </div>
            <p className="text-sm text-muted" aria-live="polite">{total > 0 ? <>Adds <strong className="text-ink">{total.toLocaleString()} {stock.unitLabel}</strong> as a new batch.</> : "No new stock will be added."}</p>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
