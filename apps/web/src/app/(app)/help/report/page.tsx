import { HELP_MODULES, helpModuleForRoute } from "@pharmaxis/core/help-center";
import { requireContext } from "@/lib/session";
import { getHelpArticles, getPlatformRole, canSupport } from "@/lib/help";
import { HelpNav } from "@/components/help/chrome";
import { PageHeader } from "@/components/ui/page-header";
import { ReportForm } from "./report-form";

export const metadata = { title: "Report a problem · Help" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ module?: string; article?: string; subject?: string; from?: string; category?: string }> }) {
  const [sp, ctx, articles, role] = await Promise.all([searchParams, requireContext(), getHelpArticles(), getPlatformRole()]);
  const from = sp.from && sp.from.startsWith("/") && !sp.from.startsWith("//") ? sp.from : null;
  const article = articles.find((a) => a.slug === sp.article);
  const moduleId = HELP_MODULES.some((m) => m.id === sp.module) ? sp.module! : (from ? helpModuleForRoute(from)?.id : undefined) ?? article?.module ?? "";
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader breadcrumbs={[{ label: "Help", href: "/help" }, { label: "Report a problem" }]} title="Report a problem" info={false}
        description="Tell us what happened. You will see everything that will be sent before you send it, and get a reference number to follow it up." />
      <HelpNav active="requests" staff={canSupport(role) || role === "editor"} />
      <ReportForm
        orgName={ctx.org.name}
        userEmail={ctx.user.email.endsWith("@pharmaxis.com") ? null : ctx.user.email}
        initial={{ module: moduleId, subject: sp.subject ?? (article ? `Question about “${article.title}”` : ""), from, category: sp.category ?? "" }}
      />
    </div>
  );
}
