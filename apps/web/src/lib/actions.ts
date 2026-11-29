import "server-only";
import { revalidatePath } from "next/cache";
import { parseDbError, fieldErrors } from "@pharmaxis/core";
import type { ZodType } from "zod";
import type { ActionState } from "./action-state";
import { getServerSupabase } from "./supabase/server";

export type { ActionState };

/** Runs a database RPC as the signed-in user and converts errors to friendly messages. */
export async function callRpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<{ data?: T; error?: string; token?: string }> {
  const supabase = await getServerSupabase();
  const { data, error } = await (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ data: T; error: { message: string } | null }>)(fn, args);
  if (error) {
    const friendly = parseDbError(error);
    return { error: friendly.detail && friendly.token !== "unknown" ? `${friendly.message} (${friendly.detail})` : friendly.message, token: friendly.token };
  }
  return { data };
}

export function formObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

export function parseForm<T>(schema: ZodType<T>, formData: FormData): { data?: T; state?: ActionState } {
  const result = schema.safeParse(formObject(formData));
  if (!result.success) return { state: { ok: false, message: "Please correct the highlighted fields.", fieldErrors: fieldErrors(result.error) } };
  return { data: result.data };
}

export function done(message: string, paths: string[] = [], extra: Partial<ActionState> = {}): ActionState {
  for (const p of paths) revalidatePath(p);
  return { ok: true, message, ...extra };
}

export function fail(message: string): ActionState {
  return { ok: false, message };
}
