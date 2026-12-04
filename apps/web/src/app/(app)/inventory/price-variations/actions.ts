"use server";
import { revalidatePath } from "next/cache";
import { isValidPriceChange } from "@pharmaxis/core";
import { callRpc, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";

/** Raises or lowers the selling price (base unit and every pack unit) of the ticked products. */
export async function applyPriceVariation(input: { requestId: string; pct: number; productIds: string[]; categoryId: string | null }): Promise<ActionState> {
  const ctx = await requireContext();
  if (!isValidPriceChange(input.pct)) return fail("Enter a change between -99% and +1000%.");
  if (!input.productIds.length) return fail("Tick at least one product to change.");
  const r = await callRpc<{ status: string; updated: number }>("bulk_adjust_prices", {
    p_org: ctx.org.id,
    p_request_id: input.requestId,
    p_pct: input.pct,
    p_product_ids: input.productIds,
    p_category: input.categoryId,
  });
  if (r.error) return fail(r.error);
  revalidatePath("/inventory", "layout");
  revalidatePath("/pos");
  const n = r.data?.updated ?? input.productIds.length;
  return { ok: true, message: `${r.data?.status === "duplicate" ? "Already applied: " : ""}${n} product${n === 1 ? "" : "s"} repriced` };
}
