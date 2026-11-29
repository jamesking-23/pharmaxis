"use server";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";

export async function refundSale(input: { sale_id: string; kind: "refund" | "reversal"; reason: string; payment_method_id: string; items: { sale_item_id: string; base_qty: number }[] }): Promise<ActionState> {
  if (!input.reason.trim()) return fail("A reason is required");
  const r = await callRpc<{ refund_number: string; total: number }>("refund_sale", { p: { ...input, client_refund_id: crypto.randomUUID(), items: input.kind === "reversal" ? [] : input.items } });
  if (r.error) return fail(r.error);
  return done(`${input.kind === "reversal" ? "Reversal" : "Refund"} ${r.data!.refund_number} recorded`, [`/sales/${input.sale_id}`, "/sales"]);
}
