"use server";
import { expenseSchema } from "@pharmaxis/core";
import { z } from "zod";
import { callRpc, done, fail, parseForm, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";

export async function recordExpense(_: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parseForm(expenseSchema, formData);
  if (!data) return state!;
  const r = await callRpc("record_expense", {
    p_branch: formData.get("branch_id"), p_expense_date: data.expense_date, p_account: data.account_id, p_amount: data.amount,
    p_payment_method: data.payment_method_id, p_description: data.description, p_payee: data.payee, p_reference: data.reference,
  });
  return r.error ? fail(r.error) : done("Expense recorded", ["/finance/expenses", "/finance"]);
}

export async function voidExpense(id: string, reason: string): Promise<ActionState> {
  const r = await callRpc("void_expense", { p_expense: id, p_reason: reason });
  return r.error ? fail(r.error) : done("Expense voided with a reversing entry", ["/finance/expenses"]);
}

export async function addAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await requireContext();
  const p = z.object({ code: z.string().regex(/^[0-9]{3,6}$/, "3–6 digits"), name: z.string().trim().min(2), account_type: z.enum(["asset", "liability", "equity", "revenue", "expense"]) }).safeParse(Object.fromEntries(formData));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const supabase = await getServerSupabase();
  const { error } = await supabase.from("accounts").insert({ ...p.data, org_id: ctx.org.id, is_expense_category: p.data.account_type === "expense" });
  if (error) return fail(error.code === "23505" ? "That account code already exists." : error.message);
  return done("Account added", ["/finance/accounts"]);
}
