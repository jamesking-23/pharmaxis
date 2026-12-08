import { redirect } from "next/navigation";
import { getContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { Suspense } from "react";
import { HELP_TOURS } from "@pharmaxis/core/help-center";
import { TourRunner } from "@/components/help/tour-runner";
import { PosApp, type PosContext } from "./pos-app";

export const metadata = { title: "Point of Sale" };

/**
 * Full-screen POS. The page only provides identity and permissions; the POS itself
 * runs from IndexedDB so it keeps selling (and survives reloads) without a network.
 */
export default async function PosPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const ctx = await getContext();
  if (!ctx) redirect("/login?next=/pos");
  if (ctx.orgs.length === 0) redirect("/onboarding");
  const sp = await searchParams;
  const sellable = ctx.branches.filter((b) => ctx.can("sales.create", b.id));
  if (sellable.length === 0) redirect("/dashboard?denied=sales.create");
  const branch = sellable.find((b) => b.id === sp.branch) ?? sellable.find((b) => b.id === ctx.workingBranch?.id) ?? sellable[0]!;
  const supabase = await getServerSupabase();
  const { data: b } = await supabase.from("branches").select("address, phone").eq("id", branch.id).single();
  const can = (p: Parameters<typeof ctx.can>[0]) => ctx.can(p, branch.id);
  const context: PosContext = {
    org: { id: ctx.org.id, name: ctx.org.name, currency: ctx.org.currency_code, timezone: ctx.org.timezone },
    branch: { id: branch.id, name: branch.name, code: branch.code, address: b?.address ?? null, phone: b?.phone ?? null },
    branches: sellable.map((x) => ({ id: x.id, name: x.name })),
    user: { id: ctx.user.id, name: ctx.user.fullName || ctx.user.email },
    perms: {
      discount: can("sales.discount"),
      overridePrice: can("sales.override_price"),
      credit: can("sales.credit"),
      dispense: can("dispensing.dispense"),
      manageSession: can("cash.manage_session"),
      manageDevices: can("devices.manage"),
      manageCustomers: ctx.canAnywhere("customers.manage"),
      viewCustomers: ctx.canAnywhere("customers.view"),
      viewPrescriptions: can("patients.view"),
      viewSales: can("sales.view"),
      isOwner: ctx.isOwner,
    },
  };
  const tours = HELP_TOURS.filter((t) => (t.needs ?? []).every((p) => ctx.canAnywhere(p as Parameters<typeof ctx.canAnywhere>[0]))).map((t) => t.id);
  return (
    <>
      <PosApp context={context} />
      <Suspense fallback={null}><TourRunner allowed={tours} /></Suspense>
    </>
  );
}
