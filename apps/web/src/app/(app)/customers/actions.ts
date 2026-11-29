"use server";
import { customerSchema, prescriptionSchema } from "@pharmaxis/core";
import { callRpc, done, fail, parseForm, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function saveCustomer(id: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const fd = new FormData();
  formData.forEach((v, k) => fd.set(k, v));
  fd.set("allow_credit", formData.get("allow_credit") === "on" ? "true" : "");
  const { data, state } = parseForm(customerSchema, fd);
  if (!data) return state!;
  const supabase = await getServerSupabase();
  if (id) {
    const { error } = await supabase.from("customers").update(data).eq("id", id);
    if (error) return fail(error.message);
    return { ok: true, message: "Customer updated", redirectTo: `/customers/${id}` };
  }
  const { data: ins, error } = await supabase.from("customers").insert({ ...data, org_id: ctx.org.id, created_by: ctx.user.id }).select("id").single();
  if (error) return fail(error.message);
  return { ok: true, message: "Customer created", redirectTo: `/customers/${ins.id}` };
}

export async function recordCustomerPayment(customerId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const amount = Number(formData.get("amount"));
  if (!(amount > 0)) return { ok: false, fieldErrors: { amount: "Enter an amount" } };
  const r = await callRpc("record_customer_payment", { p_branch: formData.get("branch_id"), p_customer: customerId, p_amount: amount, p_payment_method: formData.get("payment_method_id"), p_reference: formData.get("reference") || null });
  return r.error ? fail(r.error) : done("Payment recorded", [`/customers/${customerId}`]);
}

export async function createPrescription(branchId: string, input: unknown): Promise<ActionState> {
  const parsed = prescriptionSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const r = await callRpc<string>("create_prescription", { p: { ...parsed.data, branch_id: branchId } });
  return r.error ? fail(r.error) : { ok: true, message: "Prescription recorded", redirectTo: `/prescriptions/${r.data}` };
}

export async function verifyPrescription(id: string, notes: string): Promise<ActionState> {
  const r = await callRpc("verify_prescription", { p_id: id, p_notes: notes || null });
  return r.error ? fail(r.error) : done("Prescription verified — it can now be dispensed at the POS", [`/prescriptions/${id}`]);
}

export async function closePrescription(id: string, cancel: boolean, reason: string): Promise<ActionState> {
  const r = await callRpc("close_prescription", { p_id: id, p_cancel: cancel, p_reason: reason });
  return r.error ? fail(r.error) : done(cancel ? "Prescription cancelled" : "Prescription closed", [`/prescriptions/${id}`]);
}

export async function mapPrescriptionItem(itemId: string, productId: string, prescriptionId: string): Promise<ActionState> {
  // Allowed only while the prescription is still awaiting verification (enforced in the RPC).
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("map_prescription_item", { p_item: itemId, p_product: productId });
  if (error) return fail(error.message);
  return done("Item linked to product", [`/prescriptions/${prescriptionId}`]);
}
