import { notFound } from "next/navigation";
import { HELP_MODULES, MANUAL_ARTICLES } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { canEditHelp, getManagedRows, getPlatformRole } from "@/lib/help";
import { PageHeader } from "@/components/ui/page-header";
import { ArticleEditor, type EditorValues } from "./editor";

export const metadata = { title: "Edit help article · Help" };

export default async function EditArticle({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, , role] = await Promise.all([params, requireContext(), getPlatformRole()]);
  if (!canEditHelp(role)) notFound();
  const isNew = slug === "new";
  const row = isNew ? undefined : (await getManagedRows()).find((r) => r.slug === slug);
  const base = isNew ? undefined : MANUAL_ARTICLES.find((a) => a.slug === slug);
  if (!isNew && !row && !base) notFound();
  const values: EditorValues = {
    slug: isNew ? "" : slug,
    module: row?.module ?? base?.module ?? "getting-started",
    kind: row?.kind ?? "article",
    title: row?.title ?? base?.title ?? "",
    summary: row?.summary ?? base?.summary ?? "",
    body: row?.body ?? "",
    steps: (row?.steps ?? []).join("\n"),
    keywords: (row?.keywords ?? []).join(", "),
    status: row?.status ?? "published",
    outdatedNote: row?.outdated_note ?? "",
  };
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader info={false}
        breadcrumbs={[{ label: "Help", href: "/help" }, { label: "Support console", href: "/help/admin?tab=content" }, { label: isNew ? "New article" : values.title }]}
        title={isNew ? "New help article" : `Edit: ${values.title}`}
        description={base ? `Built from manual section ${base.manual}. Leave the body empty to keep the manual's text and screenshots, and change only the title, summary, keywords or status.` : "A help article written by the PharmAxis team. It appears in search and in its module."} />
      <ArticleEditor isNew={isNew} fromManual={!!base} values={values} modules={HELP_MODULES.map((m) => ({ id: m.id, title: m.title }))} />
    </div>
  );
}
