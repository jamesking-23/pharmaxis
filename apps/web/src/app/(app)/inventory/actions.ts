"use server";
import { revalidatePath } from "next/cache";
import { buildPackLadder, productSchema, parseCsvObjects, parseDbError, parseStockList, PRESCRIPTION_CLASSES, PRODUCT_KINDS } from "@pharmaxis/core";
import { z } from "zod";
import { callRpc, done, fail, parseForm, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

// ---------------------------------------------------------------- products
export async function saveProduct(productId: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const { data, state } = parseForm(productSchema, formData);
  if (!data) return state!;
  const supabase = await getServerSupabase();
  const { barcode, ...fields } = data;
  const row = { ...fields, org_id: ctx.org.id };
  const id = productId;
  if (!productId) {
    // New product: product, pack units (Strip / Box) and barcode in one database transaction.
    const numOf = (k: string) => { const v = String(formData.get(k) ?? "").trim(); return v === "" ? null : Number(v); };
    const perStrip = numOf("per_strip"); const second = numOf("strips_per_box");
    const ladder = buildPackLadder(perStrip ? { perStrip, stripsPerBox: second } : { perBox: second });
    const units = ladder.map((u) => { const price = numOf(u.name === "Strip" ? "strip_price" : "box_price"); return { name: u.name, factor: u.factor, ...(price != null ? { selling_price: price } : {}) }; });
    // Stock being added now, counted in base units, strips or boxes → base units (opening stock, same transaction).
    const qtyRaw = String(formData.get("stock_qty") ?? "").trim();
    let stock: { branch_id: string; qty: number } | null = null;
    if (qtyRaw !== "") {
      const qty = Number(qtyRaw);
      if (!Number.isInteger(qty) || qty < 0) return { ok: false, message: "Enter the stock quantity as a whole number.", fieldErrors: { stock_qty: "Whole number, 0 or more" } };
      const countedIn = String(formData.get("stock_unit") ?? "unit");
      const factor = countedIn === "unit" ? 1 : ladder.find((u) => u.name === countedIn)?.factor;
      if (!factor) return { ok: false, message: "Choose what the quantity is counted in.", fieldErrors: { stock_qty: "Choose units, strips or boxes" } };
      const branchId = String(formData.get("stock_branch_id") ?? "");
      if (qty > 0) {
        if (!branchId) return { ok: false, message: "Choose the branch the stock is in.", fieldErrors: { stock_qty: "Choose a branch" } };
        stock = { branch_id: branchId, qty: qty * factor };
      }
    }
    const { data: newId, error } = await supabase.rpc("create_product_with_stock", { p_org: ctx.org.id, p_product: { ...fields, barcode: barcode ?? null }, p_units: units, p_stock: stock });
    if (error) return fail(error.code === "23505" && !/barcode/.test(error.message) ? "Another product already uses this product code." : parseDbError(error).message);
    revalidatePath("/inventory", "layout");
    return { ok: true, message: stock ? `Product created with ${stock.qty} ${fields.base_unit ?? "units"} in stock` : "Product created", redirectTo: `/inventory/products/${newId}` };
  }
  {
    // A cleared lowest selling price removes it (blank otherwise means "unchanged").
    const update = String(formData.get("min_selling_price") ?? "").trim() === "" ? { ...row, min_selling_price: null } : row;
    const { error } = await supabase.from("products").update(update).eq("id", productId).eq("org_id", ctx.org.id);
    if (error) return fail(error.code === "23505" ? "Another product already uses this product code." : error.message);
  }
  // Stock edits (quantities, batch numbers, expiry dates, more stock) — one database transaction.
  const stockResult = await saveStockEdits(productId, formData);
  if (stockResult && !stockResult.ok) {
    revalidatePath("/inventory", "layout");
    return { ...stockResult, message: `Product details saved, but the stock was not changed: ${stockResult.message}` };
  }
  // Barcode corrections: a changed value replaces the barcode, a cleared one removes it.
  const edits = [...formData.entries()].filter(([k]) => k.startsWith("barcode_edit.")).map(([k, val]) => ({ id: k.slice("barcode_edit.".length), value: String(val).trim() }));
  if (edits.length) {
    const { data: current } = await supabase.from("product_barcodes").select("id, barcode").eq("product_id", productId).eq("org_id", ctx.org.id);
    const before = new Map((current ?? []).map((b) => [b.id, b.barcode]));
    for (const edit of edits) {
      const was = before.get(edit.id);
      if (was === undefined || was === edit.value) continue;
      if (edit.value.length > 64) return { ok: false, message: "A barcode can be at most 64 characters.", fieldErrors: { [`barcode_edit.${edit.id}`]: "Too long" } };
      const { error } = edit.value === ""
        ? await supabase.from("product_barcodes").delete().eq("id", edit.id).eq("org_id", ctx.org.id)
        : await supabase.from("product_barcodes").update({ barcode: edit.value }).eq("id", edit.id).eq("org_id", ctx.org.id);
      if (error) {
        revalidatePath("/inventory", "layout");
        const message = error.code === "23505" ? `Barcode ${edit.value} already belongs to another product.` : parseDbError(error).message;
        return { ok: false, message: `Product details saved, but a barcode was not changed: ${message}`, fieldErrors: { [`barcode_edit.${edit.id}`]: message } };
      }
    }
  }
  if (barcode) {
    const { error } = await supabase.from("product_barcodes").upsert({ org_id: ctx.org.id, product_id: id!, barcode }, { onConflict: "org_id,barcode", ignoreDuplicates: true });
    if (error) return fail(error.message);
    const { data: owner } = await supabase.from("product_barcodes").select("product_id").eq("org_id", ctx.org.id).eq("barcode", barcode).single();
    if (owner && owner.product_id !== id) return fail(`Barcode ${barcode} already belongs to another product.`);
  }
  revalidatePath("/inventory", "layout");
  return { ok: true, message: stockResult?.message ? `Product updated. ${stockResult.message}` : productId ? "Product updated" : "Product created", redirectTo: `/inventory/products/${id}` };
}

/** Reads the edit form's stock fields and applies the changes through edit_product_stock. */
async function saveStockEdits(productId: string, formData: FormData): Promise<ActionState | null> {
  const lines: { batch_id: string; qty?: number; was?: number; batch_number?: string; expiry_date?: string | null }[] = [];
  const ids = new Set<string>();
  for (const k of formData.keys()) { const m = /^batch\.([0-9a-f-]{36})\.was$/.exec(k); if (m) ids.add(m[1]!); }
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  for (const id of ids) {
    const line: (typeof lines)[number] = { batch_id: id };
    const qtyRaw = get(`batch.${id}.qty`);
    const was = Number(get(`batch.${id}.was`));
    if (qtyRaw !== "") {
      const qty = Number(qtyRaw);
      if (!Number.isInteger(qty) || qty < 0) return { ok: false, message: "Quantities must be whole numbers, 0 or more." };
      if (qty !== was) Object.assign(line, { qty, was });
    }
    if (formData.has(`batch.${id}.batch_number`)) {
      const num = get(`batch.${id}.batch_number`).toUpperCase();
      if (num && num !== get(`batch.${id}.orig_number`)) line.batch_number = num;
    }
    if (formData.has(`batch.${id}.expiry_date`)) {
      const exp = get(`batch.${id}.expiry_date`);
      if (exp !== get(`batch.${id}.orig_expiry`)) line.expiry_date = exp || null;
    }
    if (Object.keys(line).length > 1) lines.push(line);
  }
  let add: { branch_id: string; qty: number; batch_number: string | null; expiry_date: string | null } | null = null;
  const addRaw = get("add_qty");
  if (addRaw !== "") {
    const n = Number(addRaw);
    if (!Number.isInteger(n) || n < 0) return { ok: false, message: "Enter the quantity to add as a whole number.", fieldErrors: { add_qty: "Whole number, 0 or more" } };
    if (n > 0) {
      const supabase = await getServerSupabase();
      const unit = get("add_unit") || "unit";
      let factor = 1;
      if (unit !== "unit") {
        const { data: u } = await supabase.from("product_units").select("factor").eq("product_id", productId).eq("name", unit).maybeSingle();
        if (!u) return { ok: false, message: "Choose what the quantity is counted in.", fieldErrors: { add_qty: "Choose units, strips or boxes" } };
        factor = u.factor;
      }
      if (!get("add_branch_id")) return { ok: false, message: "Choose the branch the stock is in.", fieldErrors: { add_qty: "Choose a branch" } };
      add = { branch_id: get("add_branch_id"), qty: n * factor, batch_number: get("add_batch_number").toUpperCase() || null, expiry_date: get("add_expiry_date") || null };
    }
  }
  if (!lines.length && !add) return null;
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("edit_product_stock", { p_product: productId, p_batches: lines, p_add: add, p_note: get("stock_note") || undefined });
  if (error) return { ok: false, message: parseDbError(error).message };
  const r = data as { posted: number; pending: number; details_changed: number; added: number };
  const parts = [
    r.posted ? "Stock quantities updated." : "",
    r.pending ? "The quantity change was sent for approval (Inventory → Adjustments)." : "",
    r.details_changed ? "Batch details updated." : "",
    r.added ? `${r.added} added to stock.` : "",
  ].filter(Boolean);
  return { ok: true, message: parts.join(" ") };
}

export async function addPackUnit(productId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const parsed = z
    .object({ name: z.string().trim().min(1).max(40), factor: z.coerce.number().int().min(2, "A pack holds at least 2 base units"), selling_price: z.coerce.number().min(0), barcode: z.string().trim().max(64).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const supabase = await getServerSupabase();
  const { data: unit, error } = await supabase
    .from("product_units")
    .insert({ org_id: ctx.org.id, product_id: productId, name: parsed.data.name, factor: parsed.data.factor, selling_price: parsed.data.selling_price })
    .select("id")
    .single();
  if (error) return fail(error.code === "23505" ? "A pack unit with this name exists." : error.message);
  if (parsed.data.barcode) {
    const { error: be } = await supabase.from("product_barcodes").insert({ org_id: ctx.org.id, product_id: productId, unit_id: unit.id, barcode: parsed.data.barcode });
    if (be) return fail(be.code === "23505" ? "That barcode is already in use." : be.message);
  }
  return done("Pack unit added", [`/inventory/products/${productId}`]);
}

export async function removeBarcode(barcodeId: string, productId: string): Promise<ActionState> {
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("product_barcodes").delete().eq("id", barcodeId);
  if (error) return fail(error.message);
  return done("Barcode removed", [`/inventory/products/${productId}`]);
}

export async function setProductStatus(productId: string, active: boolean): Promise<ActionState> {
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("products").update({ status: active ? "active" : "inactive" }).eq("id", productId);
  if (error) return fail(error.message);
  return done(active ? "Product reactivated" : "Product deactivated", [`/inventory/products/${productId}`]);
}

export async function createCategory(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1) return fail("Enter a category name");
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("product_categories").insert({ org_id: ctx.org.id, name });
  if (error) return fail(error.code === "23505" ? "That category already exists." : error.message);
  return done("Category added", ["/inventory/products"]);
}

// ---------------------------------------------------------------- imports
const importProductRow = z.object({
  sku: z.string().trim().min(1),
  name: z.string().trim().min(2),
  generic_name: z.string().trim().optional(),
  category: z.string().trim().optional(),
  strength: z.string().trim().optional(),
  dosage_form: z.string().trim().optional(),
  base_unit: z.string().trim().optional(),
  selling_price: z.coerce.number().min(0),
  purchase_price: z.coerce.number().min(0).optional(),
  reorder_level: z.coerce.number().int().min(0).optional(),
  barcode: z.string().trim().optional(),
  prescription_class: z.enum(PRESCRIPTION_CLASSES).optional(),
  kind: z.enum(PRODUCT_KINDS).optional(),
});

export async function importProducts(csv: string): Promise<ActionState & { created?: number; errors?: string[] }> {
  const ctx = await requireContext();
  if (!ctx.canAnywhere("products.manage")) return fail("You do not have permission to manage products.");
  const rows = parseCsvObjects(csv);
  if (rows.length === 0) return fail("The file has no data rows.");
  if (rows.length > 5000) return fail("Import at most 5,000 products per file.");
  const errors: string[] = [];
  const valid: z.infer<typeof importProductRow>[] = [];
  rows.forEach((r, i) => {
    const clean = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== ""));
    const p = importProductRow.safeParse(clean);
    if (!p.success) errors.push(`Row ${i + 2}: ${p.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
    else valid.push(p.data);
  });
  if (errors.length) return { ok: false, message: `${errors.length} row(s) have errors. Nothing was imported.`, errors: errors.slice(0, 50) };

  const supabase = await getServerSupabase();
  const categoryNames = [...new Set(valid.map((v) => v.category).filter(Boolean) as string[])];
  if (categoryNames.length) {
    await supabase.from("product_categories").upsert(categoryNames.map((name) => ({ org_id: ctx.org.id, name })), { onConflict: "org_id,name", ignoreDuplicates: true });
  }
  const { data: cats } = await supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id);
  const catId = new Map((cats ?? []).map((c) => [c.name, c.id]));
  const { data: inserted, error } = await supabase
    .from("products")
    .upsert(
      valid.map((v) => ({
        org_id: ctx.org.id,
        sku: v.sku,
        name: v.name,
        generic_name: v.generic_name ?? null,
        category_id: v.category ? catId.get(v.category) ?? null : null,
        strength: v.strength ?? null,
        dosage_form: v.dosage_form ?? null,
        base_unit: v.base_unit ?? "unit",
        selling_price: v.selling_price,
        default_purchase_price: v.purchase_price ?? null,
        reorder_level: v.reorder_level ?? 0,
        prescription_class: v.prescription_class ?? "none",
        kind: v.kind ?? "medicine",
        requires_expiry: (v.kind ?? "medicine") === "medicine",
        created_by: ctx.user.id,
      })),
      { onConflict: "org_id,sku" },
    )
    .select("id, sku");
  if (error) return fail(error.message);
  const skuToId = new Map((inserted ?? []).map((p) => [p.sku, p.id]));
  const barcodes = valid.filter((v) => v.barcode).map((v) => ({ org_id: ctx.org.id, product_id: skuToId.get(v.sku)!, barcode: v.barcode! }));
  if (barcodes.length) await supabase.from("product_barcodes").upsert(barcodes, { onConflict: "org_id,barcode", ignoreDuplicates: true });
  revalidatePath("/inventory", "layout");
  return { ok: true, message: `${inserted?.length ?? 0} products imported or updated.`, created: inserted?.length ?? 0 };
}

const openingRow = z.object({
  sku: z.string().trim().min(1),
  batch_number: z.string().trim().min(1),
  expiry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expiry_date must be YYYY-MM-DD").optional(),
  quantity: z.coerce.number().int().positive(),
  unit_cost: z.coerce.number().min(0),
});

export async function importOpeningStock(branchId: string, csv: string): Promise<ActionState & { errors?: string[] }> {
  await requireContext();
  const rows = parseCsvObjects(csv);
  if (rows.length === 0) return fail("The file has no data rows.");
  const supabase = await getServerSupabase();
  const errors: string[] = [];
  const parsed = rows.map((r, i) => {
    const p = openingRow.safeParse(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== "")));
    if (!p.success) errors.push(`Row ${i + 2}: ${p.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
    return p.data;
  });
  const skus = [...new Set(parsed.filter(Boolean).map((p) => p!.sku))];
  const { data: prods } = await supabase.from("products").select("id, sku").in("sku", skus);
  const skuToId = new Map((prods ?? []).map((p) => [p.sku, p.id]));
  parsed.forEach((p, i) => p && !skuToId.has(p.sku) && errors.push(`Row ${i + 2}: unknown product code ${p.sku}`));
  if (errors.length) return { ok: false, message: `${errors.length} row(s) have errors. Nothing was imported.`, errors: errors.slice(0, 50) };
  const lines = parsed.map((p) => ({ product_id: skuToId.get(p!.sku), batch_number: p!.batch_number, expiry_date: p!.expiry_date ?? null, qty: p!.quantity, unit_cost: p!.unit_cost }));
  const res = await callRpc<number>("post_opening_stock", { p_branch: branchId, p_lines: lines });
  if (res.error) return fail(res.error);
  revalidatePath("/inventory", "layout");
  return { ok: true, message: `${res.data} opening batches recorded.` };
}

// ---------------------------------------------------------------- batches
export async function setBatchStatus(batchId: string, status: "available" | "quarantined" | "recalled" | "damaged", reason: string): Promise<ActionState> {
  const res = await callRpc("set_batch_status", { p_batch: batchId, p_status: status, p_reason: reason });
  if (res.error) return fail(res.error);
  return done(`Batch marked ${status}`, [`/inventory/batches/${batchId}`, "/inventory"]);
}

export async function recallBatchNumber(productId: string, batchNumber: string, reason: string): Promise<ActionState> {
  const res = await callRpc<number>("recall_batch_number", { p_product: productId, p_batch_number: batchNumber, p_reason: reason });
  if (res.error) return fail(res.error);
  return done(`Recalled in ${res.data} batch record(s) across branches`, [`/inventory/products/${productId}`]);
}

export async function disposeStock(batchId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const f = Object.fromEntries(formData) as Record<string, string>;
  const res = await callRpc("dispose_stock", {
    p_batch: batchId,
    p_qty: Number(f.qty),
    p_reason: f.reason,
    p_method: f.method,
    p_witness: f.witness || null,
    p_authority_reference: f.authority_reference || null,
  });
  if (res.error) return fail(res.error);
  return done("Disposal recorded", [`/inventory/batches/${batchId}`, "/compliance"]);
}

// ---------------------------------------------------------------- adjustments
export async function requestAdjustment(branchId: string, notes: string, lines: { batch_id: string; qty_change: number; reason_code: string; note?: string }[]): Promise<ActionState> {
  if (lines.length === 0) return fail("Add at least one line");
  const res = await callRpc<string>("request_stock_adjustment", { p_branch: branchId, p_notes: notes || null, p_lines: lines });
  if (res.error) return fail(res.error);
  return done("Adjustment submitted", ["/inventory/adjustments"], { redirectTo: `/inventory/adjustments/${res.data}` });
}

export async function decideAdjustment(id: string, approve: boolean, notes: string): Promise<ActionState> {
  const res = await callRpc("decide_stock_adjustment", { p_id: id, p_approve: approve, p_notes: notes || null });
  if (res.error) return fail(res.error);
  return done(approve ? "Adjustment approved and posted" : "Adjustment rejected", [`/inventory/adjustments/${id}`, "/inventory/adjustments"]);
}

// ---------------------------------------------------------------- transfers
export async function createTransfer(fromBranch: string, toBranch: string, notes: string, lines: { product_id: string; qty: number }[]): Promise<ActionState> {
  if (lines.length === 0) return fail("Add at least one product");
  const res = await callRpc<string>("create_stock_transfer", { p_from: fromBranch, p_to: toBranch, p_notes: notes || null, p_lines: lines });
  if (res.error) return fail(res.error);
  return done("Transfer created", ["/inventory/transfers"], { redirectTo: `/inventory/transfers/${res.data}` });
}

export async function dispatchTransfer(id: string): Promise<ActionState> {
  const res = await callRpc("dispatch_stock_transfer", { p_id: id });
  if (res.error) return fail(res.error);
  return done("Transfer dispatched — stock is in transit", [`/inventory/transfers/${id}`]);
}

export async function receiveTransfer(id: string, items: { item_id: string; qty_received: number }[]): Promise<ActionState> {
  const res = await callRpc("receive_stock_transfer", { p_id: id, p_items: items });
  if (res.error) return fail(res.error);
  return done("Transfer received", [`/inventory/transfers/${id}`]);
}

export async function cancelTransfer(id: string): Promise<ActionState> {
  const res = await callRpc("cancel_stock_transfer", { p_id: id });
  if (res.error) return fail(res.error);
  return done("Transfer cancelled", [`/inventory/transfers/${id}`]);
}

// ---------------------------------------------------------------- stocktakes
export async function startStocktake(_: ActionState, formData: FormData): Promise<ActionState> {
  const branch = String(formData.get("branch_id") ?? "");
  const res = await callRpc<string>("start_stocktake", { p_branch: branch, p_title: String(formData.get("title") ?? ""), p_category: (formData.get("category_id") as string) || null });
  if (res.error) return fail(res.error);
  return done("Stocktake started", ["/inventory/stocktakes"], { redirectTo: `/inventory/stocktakes/${res.data}` });
}

export async function saveCounts(id: string, counts: { line_id: string; counted_qty: number; note?: string }[]): Promise<ActionState> {
  const res = await callRpc("record_stocktake_counts", { p_id: id, p_counts: counts });
  if (res.error) return fail(res.error);
  return done(`${counts.length} count(s) saved`, [`/inventory/stocktakes/${id}`]);
}

export async function submitStocktake(id: string): Promise<ActionState> {
  const res = await callRpc("submit_stocktake", { p_id: id });
  if (res.error) return fail(res.error);
  return done("Stocktake submitted for approval", [`/inventory/stocktakes/${id}`]);
}

export async function approveStocktake(id: string): Promise<ActionState> {
  const res = await callRpc("approve_stocktake", { p_id: id });
  if (res.error) return fail(res.error);
  return done("Variances posted to the stock ledger", [`/inventory/stocktakes/${id}`]);
}

export async function cancelStocktake(id: string): Promise<ActionState> {
  const res = await callRpc("cancel_stocktake", { p_id: id });
  if (res.error) return fail(res.error);
  return done("Stocktake cancelled", [`/inventory/stocktakes/${id}`]);
}

// ---------------------------------------------------------------- sync conflicts
export async function resolveConflict(id: string, dismiss: boolean, notes: string): Promise<ActionState> {
  const res = await callRpc("resolve_sync_conflict", { p_id: id, p_dismiss: dismiss, p_notes: notes });
  if (res.error) return fail(res.error);
  return done(dismiss ? "Conflict dismissed" : "Conflict resolved", ["/inventory/conflicts"]);
}

/**
 * One-file "stock list" import (products + packs + opening stock). Rows whose product already
 * exists (same barcode, or same name and strength) only add stock. Product creation runs through
 * create_product (one transaction per product); stock is posted as one opening-balance batch.
 */
export async function importStockList(branchId: string, csv: string): Promise<ActionState & { created?: number; matched?: number; stocked?: number; errors?: string[] }> {
  const ctx = await requireContext();
  const { rows, errors } = parseStockList(csv);
  if (errors.length) return { ok: false, message: `${errors.length} row(s) need fixing. Nothing was imported.`, errors: errors.slice(0, 60) };
  if (rows.length === 0) return fail("No products found in the file.");
  if (rows.length > 3000) return fail("Import at most 3,000 rows per file.");
  const needsStock = rows.some((r) => r.stock);
  if (needsStock && !branchId) return fail("Choose the branch the stock is at.");
  if (needsStock && !ctx.can("inventory.receive", branchId)) return fail("You do not have permission to add stock at this branch.");
  const supabase = await getServerSupabase();
  const cats = [...new Set(rows.map((r) => r.category).filter(Boolean) as string[])];
  if (cats.length) await supabase.from("product_categories").upsert(cats.map((name) => ({ org_id: ctx.org.id, name })), { onConflict: "org_id,name", ignoreDuplicates: true });
  const [{ data: catRows }, { data: existing }, { data: codes }] = await Promise.all([
    supabase.from("product_categories").select("id, name").eq("org_id", ctx.org.id),
    supabase.from("products").select("id, name, strength").eq("org_id", ctx.org.id),
    supabase.from("product_barcodes").select("product_id, barcode").eq("org_id", ctx.org.id),
  ]);
  const catId = new Map((catRows ?? []).map((c) => [c.name, c.id]));
  const byCode = new Map((codes ?? []).map((c) => [c.barcode, c.product_id]));
  const key = (name: string, strength?: string | null) => `${name.trim().toLowerCase()}|${(strength ?? "").trim().toLowerCase()}`;
  const byName = new Map((existing ?? []).map((p) => [key(p.name, p.strength), p.id]));
  let created = 0; let matched = 0;
  const stockLines: { product_id: string; batch_number: string; expiry_date: string | null; qty: number; unit_cost: number }[] = [];
  const failures: string[] = [];
  for (const r of rows) {
    let id = (r.barcode && byCode.get(r.barcode)) || byName.get(key(r.name, r.strength));
    if (id) matched++;
    else {
      const { data, error } = await supabase.rpc("create_product", {
        p_org: ctx.org.id,
        p_product: { name: r.name, generic_name: r.generic_name ?? null, strength: r.strength ?? null, base_unit: r.base_unit, selling_price: r.selling_price, prescription_class: r.prescription_class, reorder_level: r.reorder_level, barcode: r.barcode ?? null, category_id: r.category ? catId.get(r.category) ?? null : null },
        p_units: r.units.map((u) => ({ name: u.name, factor: u.factor, ...(u.selling_price != null ? { selling_price: u.selling_price } : {}) })),
      });
      if (error) { failures.push(`Row ${r.line} (${r.name}): ${parseDbError(error).message}`); continue; }
      id = data as string; created++;
      byName.set(key(r.name, r.strength), id);
      if (r.barcode) byCode.set(r.barcode, id);
    }
    if (r.stock) stockLines.push({ product_id: id, batch_number: r.stock.batch_number, expiry_date: r.stock.expiry_date, qty: r.stock.qty_base, unit_cost: r.stock.unit_cost_base });
  }
  if (stockLines.length) {
    const { error } = await supabase.rpc("post_opening_stock", { p_branch: branchId, p_lines: stockLines });
    if (error) return { ok: false, message: `${created} product(s) created, but the stock could not be added: ${parseDbError(error).message}`, created, matched, errors: failures };
  }
  revalidatePath("/inventory", "layout");
  return {
    ok: failures.length === 0,
    message: `${created} new product(s), ${matched} existing, ${stockLines.length} stock line(s) added.${failures.length ? ` ${failures.length} row(s) failed.` : ""}`,
    created, matched, stocked: stockLines.length, errors: failures,
  };
}
