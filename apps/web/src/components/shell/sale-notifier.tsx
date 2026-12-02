"use client";
import { useEffect, useRef } from "react";
import { formatMoney } from "@pharmaxis/core";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/toast";

/**
 * Owners and managers see a notification for each sale made by someone else, live (Supabase
 * Realtime; the sales RLS decides who hears about which sales).
 */
export function SaleNotifier({ orgId, userId, branchId, currency, branchNames }: { orgId: string; userId: string; branchId: string | null; currency: string; branchNames: Record<string, string> }) {
  const toast = useToast();
  // Keep the latest toast/branch names without re-subscribing on every render.
  const latest = useRef({ toast, branchNames });
  useEffect(() => { latest.current = { toast, branchNames }; });
  useEffect(() => {
    const supabase = getBrowserSupabase();
    const ch = supabase.channel(`web-sales-${orgId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sales", filter: `org_id=eq.${orgId}` }, (payload) => {
        const s = payload.new as { sale_number: string; total: number; cashier_id: string; branch_id: string };
        if (s.cashier_id === userId || (branchId && s.branch_id !== branchId)) return;
        latest.current.toast.info(`New sale ${s.sale_number} · ${formatMoney(Number(s.total), currency)}`, branchId ? undefined : latest.current.branchNames[s.branch_id]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [orgId, userId, branchId, currency]);
  return null;
}
