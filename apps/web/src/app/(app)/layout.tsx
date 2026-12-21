import { FestiveStyles } from "@/components/festive/styles";
import { Suspense } from "react";
import { accessBanner, hasPermissionAnywhere } from "@pharmaxis/core";
import { HELP_TOURS } from "@pharmaxis/core/help-center";
import { TourRunner } from "@/components/help/tour-runner";
import { requireContext } from "@/lib/session";
import { NAV } from "@/components/shell/nav";
import { Sidebar, type VisibleNavItem } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { SaleNotifier } from "@/components/shell/sale-notifier";
import { OfflineBanner } from "@/components/sw-register";
import { HolidayThemeSync } from "@/components/holiday";
import { AccessBanner } from "@/components/shell/access-banner";
import { getOrgAccess } from "@/lib/access";
import { isPlatformAdmin } from "@/lib/platform";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  const [access, platformAdmin] = await Promise.all([getOrgAccess(ctx.org.id), isPlatformAdmin()]);
  // Unfinished setup sends owners to the checklist from the dashboard only, so its "Start" links can open the pages they point to.

  const visible = (perms: string[] | undefined) => !perms || perms.some((p) => hasPermissionAnywhere(ctx.grants, p as never));
  const nav: VisibleNavItem[] = NAV.filter((n) => visible(n.any)).map((n) => ({
    href: n.href,
    label: n.label,
    icon: n.icon,
    children: n.children?.filter((c) => visible(c.any)).map(({ href, label }) => ({ href, label })),
  }));

  return (
    <div className="relative isolate flex min-h-dvh">
      <FestiveStyles />
      <div className="festive-sky" aria-hidden />
      <Sidebar items={nav} orgName={ctx.org.name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={ctx.user}
          orgs={ctx.orgs.map((o) => ({ id: o.id, name: o.name, isOwner: o.is_owner }))}
          orgId={ctx.org.id}
          branches={ctx.branches}
          branchId={ctx.branch?.id ?? null}
          allowAllBranches={ctx.isOwner || ctx.grants.some((g) => g.branch_id === null)}
          platformAdmin={platformAdmin}
        />
        <OfflineBanner />
        <AccessBanner banner={accessBanner(access, ctx.org.timezone)} />
        <HolidayThemeSync />
        {(ctx.canAnywhere("reports.view") || ctx.canAnywhere("finance.view")) && (
          <SaleNotifier orgId={ctx.org.id} userId={ctx.user.id} branchId={ctx.branch?.id ?? null} currency={ctx.org.currency_code} branchNames={Object.fromEntries(ctx.branches.map((b) => [b.id, b.name]))} />
        )}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
        <Suspense fallback={null}><TourRunner allowed={HELP_TOURS.filter((t) => (t.needs ?? []).every((p) => ctx.canAnywhere(p as Parameters<typeof ctx.canAnywhere>[0]))).map((t) => t.id)} /></Suspense>
      </div>
    </div>
  );
}
