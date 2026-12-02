import { requireContext } from "@/lib/session";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { AccessDenied } from "@/components/ui/states";
import { ImportPanel } from "./import-panel";
import { StockListImport } from "./stock-list";

export const metadata = { title: "Import" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireContext();
  const { tab = "list" } = await searchParams;
  const allowed = tab === "stock" ? ctx.canAnywhere("inventory.receive") : ctx.canAnywhere("products.manage");
  return (
    <div className="max-w-4xl">
      <PageHeader title="Import data" description="Bring your existing product list and stock into PharmAxis from a spreadsheet saved as CSV." breadcrumbs={[{ label: "Inventory", href: "/inventory" }, { label: "Import" }]} />
      <LinkTabs active={tab} tabs={[{ key: "list", label: "Stock list (recommended)", href: "?tab=list" }, { key: "products", label: "Products only (advanced)", href: "?tab=products" }, { key: "stock", label: "Batches only (advanced)", href: "?tab=stock" }]} />
      {!allowed ? (
        <AccessDenied permission={tab === "stock" ? "inventory.receive" : "products.manage"} />
      ) : (
        tab === "list" ? <StockListImport branches={ctx.branches.filter((b) => ctx.can("inventory.receive", b.id))} defaultBranch={ctx.workingBranch?.id ?? ""} />
          : <ImportPanel kind={tab === "stock" ? "stock" : "products"} branches={ctx.branches} defaultBranch={ctx.workingBranch?.id ?? ""} />
      )}
    </div>
  );
}
