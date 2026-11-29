import { requireContext } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { AccessDenied } from "@/components/ui/states";
import { ImportPanel } from "./import-panel";

export const metadata = { title: "Import" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireContext();
  const { tab = "products" } = await searchParams;
  const allowed = tab === "products" ? ctx.canAnywhere("products.manage") : ctx.canAnywhere("inventory.receive");
  return (
    <div className="max-w-4xl">
      <PageHeader title="Import data" description="Bring your existing product list and stock into PharmAxis from a spreadsheet saved as CSV." breadcrumbs={[{ label: "Inventory", href: "/inventory" }, { label: "Import" }]} />
      <LinkTabs active={tab} tabs={[{ key: "products", label: "1. Products", href: "?tab=products" }, { key: "stock", label: "2. Opening stock", href: "?tab=stock" }]} />
      {!allowed ? (
        <AccessDenied permission={tab === "products" ? "products.manage" : "inventory.receive"} />
      ) : (
        <ImportPanel kind={tab === "stock" ? "stock" : "products"} branches={ctx.branches} defaultBranch={ctx.workingBranch?.id ?? ""} />
      )}
    </div>
  );
}
