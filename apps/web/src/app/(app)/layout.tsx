import { redirect } from "next/navigation";
import { hasPermissionAnywhere } from "@pharmaxis/core";
import { requireContext } from "@/lib/session";
import { NAV } from "@/components/shell/nav";
import { Sidebar, type VisibleNavItem } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  if (!ctx.org.onboarding_completed_at && ctx.isOwner) redirect("/onboarding");

  const visible = (perms: string[] | undefined) => !perms || perms.some((p) => hasPermissionAnywhere(ctx.grants, p as never));
  const nav: VisibleNavItem[] = NAV.filter((n) => visible(n.any)).map((n) => ({
    href: n.href,
    label: n.label,
    icon: n.icon,
    children: n.children?.filter((c) => visible(c.any)).map(({ href, label }) => ({ href, label })),
  }));

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={nav} orgName={ctx.org.name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={ctx.user}
          orgs={ctx.orgs.map((o) => ({ id: o.id, name: o.name, isOwner: o.is_owner }))}
          orgId={ctx.org.id}
          branches={ctx.branches}
          branchId={ctx.branch?.id ?? null}
          allowAllBranches={ctx.isOwner || ctx.grants.some((g) => g.branch_id === null)}
        />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
