import "server-only";
import { notFound, redirect } from "next/navigation";
import { getServerSupabase } from "./supabase/server";

/** Signed-in PharmAxis platform admin, or 404 for everyone else (the console's existence is not advertised). */
export async function requirePlatformAdmin(next = "/platform") {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!(await isPlatformAdmin())) notFound();
  return { user, supabase };
}

export async function isPlatformAdmin(): Promise<boolean> {
  const supabase = await getServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from("platform_staff").select("role").eq("user_id", user.id).maybeSingle();
  return data?.role === "admin";
}

export interface PlatformPharmacy {
  id: string;
  name: string;
  currency_code: string;
  access_status: "trial" | "active" | "suspended";
  state: "trial" | "active" | "pending_payment" | "suspended";
  trial_ends_at: string | null;
  paid_until: string | null;
  suspended_reason: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  last_activity_at: string | null;
  sales_7d: number;
  sales_7d_total: number;
  sales_30d: number;
  sales_30d_total: number;
  branches: number;
  users: number;
  products: number;
}

export async function listPharmacies(): Promise<PlatformPharmacy[]> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("platform_list_pharmacies");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PlatformPharmacy[]).map((r) => ({
    ...r,
    sales_7d: Number(r.sales_7d),
    sales_7d_total: Number(r.sales_7d_total),
    sales_30d: Number(r.sales_30d),
    sales_30d_total: Number(r.sales_30d_total),
    branches: Number(r.branches),
    users: Number(r.users),
    products: Number(r.products),
  }));
}

/** When the pharmacy's current access ends (null = lifetime or not applicable). */
export function accessEnd(p: Pick<PlatformPharmacy, "access_status" | "trial_ends_at" | "paid_until">): string | null {
  return p.access_status === "trial" ? p.trial_ends_at : p.access_status === "active" ? p.paid_until : null;
}

export const STATE_LABEL: Record<PlatformPharmacy["state"], string> = {
  trial: "Trial",
  active: "Active",
  pending_payment: "Pending payment",
  suspended: "On hold",
};
