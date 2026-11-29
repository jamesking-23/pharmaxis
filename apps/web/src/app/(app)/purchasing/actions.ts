"use server";
import { revalidatePath } from "next/cache";
import { supplierSchema } from "@pharmaxis/core";
import { callRpc, done, fail, parseForm, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function saveSupplier(supplierId: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const { data, state } = parseForm(supplierSchema, formData);
  if (!data) return state!;
  const supabase = await getServerSupabase();
  if (supplierId) {
    const { error } = await supabase.from("suppliers").update(data).eq("id", supplierId);
    if (error) return fail(error.code === "23505" ? "A supplier with this name already exists." : error.message);
    revalidatePath(`/purchasing/suppliers/${supplierId}`);
    return { ok: true, message: "Supplier updated", redirectTo: `/purchasing/suppliers/${supplierId}` };
  }
  const { data: ins, error } = await supabase.from("suppliers").insert({ ...data, org_id: ctx.org.id }).select("id").single();
  if (error) return fail(error.code === "23505" ? "A supplier with this name already exists." : error.message);
  return { ok: true, message: "Supplier created", redirectTo: `/purchasing/suppliers/${ins.id}` };
}

export async function setSupplierStatus(id: string, active: boolean): Promise<ActionState> {
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("suppliers").update({ status: active ? "active" : "inactive" }).eq("id", id);
  if (error) return fail(error.message);
  return done(active ? "Supplier reactivated" : "Supplier deactivated", [`/purchasing/suppliers/${id}`]);
}

type PoLine = { product_id: string; qty_ordered: number; unit_cost_estimate: number; note?: string };
export async function savePurchaseOrder(id: string | null, branchId: string, supplierId: string, expected: string | null, notes: string, lines: PoLine[], submit: boolean): Promise<ActionState> {
  if (!supplierId) return fail("Choose a supplier");
  if (lines.length === 0) return fail("Add at least one product");
  if (lines.some((l) => !(l.qty_ordered > 0))) return fail("Every line needs a quantity greater than zero");
  const res = await callRpc<string>("save_purchase_order", { p_id: id, p_branch: branchId, p_supplier: supplierId, p_expected_date: expected || null, p_notes: notes || null, p_lines: lines });
  if (res.error) return fail(res.error);
  if (submit) {
    const s = await callRpc("submit_purchase_order", { p_id: res.data });
    if (s.error) return fail(`Saved as draft, but could not submit: ${s.error}`);
  }
  revalidatePath("/purchasing/orders");
  return { ok: true, message: submit ? "Purchase order submitted for approval" : "Draft saved", redirectTo: `/purchasing/orders/${res.data}` };
}

export async function submitPurchaseOrder(id: string): Promise<ActionState> {
  const r = await callRpc("submit_purchase_order", { p_id: id });
  return r.error ? fail(r.error) : done("Submitted for approval", [`/purchasing/orders/${id}`]);
}

export async function decidePurchaseOrder(id: string, approve: boolean, notes: string): Promise<ActionState> {
  const r = await callRpc("decide_purchase_order", { p_id: id, p_approve: approve, p_notes: notes || null });
  return r.error ? fail(r.error) : done(approve ? "Purchase order approved" : "Returned to draft", [`/purchasing/orders/${id}`]);
}

export async function cancelPurchaseOrder(id: string, reason: string): Promise<ActionState> {
  const r = await callRpc("cancel_purchase_order", { p_id: id, p_reason: reason });
  return r.error ? fail(r.error) : done("Purchase order closed", [`/purchasing/orders/${id}`]);
}

export interface ReceiptLineInput {
  po_line_id?: string | null;
  product_id: string;
  batch_number: string;
  expiry_date: string | null;
  manufacture_date?: string | null;
  qty_received: number;
  qty_free: number;
  unit_cost: number;
  discrepancy_note?: string | null;
}

export async function saveGoodsReceipt(
  id: string | null,
  header: { branch_id: string; supplier_id: string; po_id: string | null; invoice_number: string; invoice_date: string; received_date: string; notes: string },
  lines: ReceiptLineInput[],
  post: boolean,
): Promise<ActionState> {
  if (!header.supplier_id) return fail("Choose a supplier");
  if (lines.length === 0) return fail("Add at least one line");
  for (const l of lines) {
    if (!l.batch_number.trim()) return fail("Every line needs a batch number");
    if (!(l.qty_received > 0)) return fail("Every line needs a received quantity");
  }
  const res = await callRpc<string>("save_goods_receipt", {
    p_id: id,
    p_branch: header.branch_id,
    p_supplier: header.supplier_id,
    p_po: header.po_id,
    p_invoice_number: header.invoice_number || null,
    p_invoice_date: header.invoice_date || null,
    p_received_date: header.received_date,
    p_notes: header.notes || null,
    p_lines: lines,
  });
  if (res.error) return fail(res.error);
  if (post) {
    const p = await callRpc("post_goods_receipt", { p_id: res.data });
    if (p.error) return { ok: false, message: `Saved as draft, but posting failed: ${p.error}`, redirectTo: `/purchasing/receipts/${res.data}` };
  }
  revalidatePath("/purchasing/receipts");
  revalidatePath("/inventory", "layout");
  return { ok: true, message: post ? "Goods received — stock and payables updated" : "Draft receipt saved", redirectTo: `/purchasing/receipts/${res.data}` };
}

export async function postGoodsReceipt(id: string): Promise<ActionState> {
  const r = await callRpc("post_goods_receipt", { p_id: id });
  return r.error ? fail(r.error) : done("Goods receipt posted — stock updated", [`/purchasing/receipts/${id}`, "/inventory"]);
}

export async function cancelGoodsReceipt(id: string): Promise<ActionState> {
  const r = await callRpc("cancel_goods_receipt", { p_id: id });
  return r.error ? fail(r.error) : done("Draft receipt cancelled", [`/purchasing/receipts/${id}`]);
}

export async function recordSupplierPayment(supplierId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const f = Object.fromEntries(formData) as Record<string, string>;
  const amount = Number(f.amount);
  if (!(amount > 0)) return { ok: false, fieldErrors: { amount: "Enter an amount" } };
  const r = await callRpc("record_supplier_payment", {
    p_branch: f.branch_id,
    p_supplier: supplierId,
    p_amount: amount,
    p_payment_method: f.payment_method_id,
    p_payment_date: f.payment_date,
    p_reference: f.reference || null,
    p_invoice: f.invoice_id || null,
    p_notes: f.notes || null,
  });
  return r.error ? fail(r.error) : done("Payment recorded", [`/purchasing/suppliers/${supplierId}`, "/purchasing/payables"]);
}

export async function createPurchaseReturn(branchId: string, supplierId: string, reason: string, lines: { batch_id: string; qty: number }[], invoiceId: string | null): Promise<ActionState> {
  if (!reason.trim()) return fail("Enter a reason");
  if (lines.length === 0) return fail("Choose at least one batch");
  const r = await callRpc<string>("create_purchase_return", { p_branch: branchId, p_supplier: supplierId, p_reason: reason, p_lines: lines, p_invoice: invoiceId });
  return r.error ? fail(r.error) : done("Return to supplier recorded", [`/purchasing/suppliers/${supplierId}`, "/inventory"]);
}
