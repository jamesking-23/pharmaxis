import { redirect } from "next/navigation";
import { getContext } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { Suspense } from "react";
import { HELP_TOURS } from "@pharmaxis/core/help-center";
import { TourRunner } from "@/components/help/tour-runner";
import Link from "next/link";
import { Lock } from "lucide-react";
import { accessBanner } from "@pharmaxis/core";
import { getOrgAccess } from "@/lib/access";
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
  const banner = accessBanner(await getOrgAccess(ctx.org.id), ctx.org.timezone);
  if (banner?.blocked) return <PosBlocked title={banner.title} body={banner.body} payment={banner.payment} />;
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

/** The till is closed while the pharmacy is read-only (trial or subscription ended, or on hold). */
function PosBlocked({ title, body, payment }: { title: string; body: string; payment: string | null }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-cloud p-6">
      <div role="alert" data-testid="pos-blocked" className="w-full max-w-md rounded-2xl border border-danger-600/30 bg-paper p-6 text-center shadow-sm">
        <Lock className="mx-auto size-8 text-danger-600" />
        <h1 className="mt-3 text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{body}</p>
        {payment && (
          <p className="mt-4 whitespace-pre-line rounded-lg bg-cloud p-3 text-left text-sm">
            <strong className="font-semibold">How to pay:</strong> {payment}
          </p>
        )}
        <Link href="/dashboard" className="mt-5 inline-block text-sm font-medium text-brand-700 underline">
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}
