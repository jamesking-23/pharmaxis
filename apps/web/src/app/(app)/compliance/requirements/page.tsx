import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { Badge, humanize } from "@/components/ui/badge";
import { Notice } from "@/components/ui/states";
import { RequirementButton } from "./client";

export const metadata = { title: "Regulatory requirements" };
const TONE = { confirmed_legal: "success", business_policy: "info", recommended_practice: "brand", awaiting_verification: "warning" } as const;

export default async function RequirementsPage() {
  const ctx = await requirePermission("compliance.view");
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("regulatory_requirements").select("*, verifier:verified_by(full_name)").eq("org_id", ctx.org.id).order("classification").order("code");
  const canManage = ctx.can("compliance.manage", null);
  return (
    <>
      <PageHeader title="Regulatory requirements register" description="Each rule is classified so no one mistakes a business policy or an unverified assumption for a legal requirement." actions={canManage && <RequirementButton />} />
      <div className="mb-4"><Notice tone="warning" title="Nothing here is pre-confirmed as law">PharmAxis ships with no requirement marked “confirmed legal”. Mark an item confirmed only after checking it against an authoritative Ugandan source (e.g. the NDA Act and regulations, Pharmaceutical Society of Uganda guidance), and cite the source.</Notice></div>
      <Card>
        <DataTable rows={data ?? []} rowKey={(r) => r.id} columns={[
          { key: "c", header: "Code", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: "t", header: "Requirement", cell: (r) => <span><span className="font-medium">{r.title}</span><span className="block max-w-xl text-xs text-muted">{r.description}</span></span> },
          { key: "k", header: "Classification", cell: (r) => <Badge tone={TONE[r.classification as keyof typeof TONE]}>{humanize(r.classification)}</Badge> },
          { key: "s", header: "Source", cell: (r) => <span className="text-xs">{r.source_reference ?? "—"}{r.verified_at && <span className="block text-muted">Verified {fmtDate(r.verified_at, ctx.org.timezone)} by {(r.verifier as unknown as { full_name: string } | null)?.full_name}</span>}</span> },
          ...(canManage ? [{ key: "e", header: "", cell: (r: { id: string; code: string; title: string; description: string; classification: string; source_reference: string | null }) => <RequirementButton initial={r} /> }] : []),
        ]} />
      </Card>
    </>
  );
}
