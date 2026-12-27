import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/table";
import { Notice } from "@/components/ui/states";
import { fmtDate } from "@/lib/format";
import { isReportPeriod, reportRange } from "@pharmaxis/core";
import { HoursEditor, ReportDownload, ReportSettingsForm, ReportSmsForm, SendReportNow } from "./client";
import { ReportPreview, type DailyReport } from "./preview";

/** Turn the email service's raw error into something an owner can act on. */
function friendlyEmailError(raw: string | null): string {
  if (!raw) return "The email service refused the message.";
  const own = raw.match(/your own email address \(([^)]+)\)/);
  if (/verify a domain/i.test(raw)) {
    return `The email service (Resend) is still in test mode, so it only delivers to ${own ? own[1] : "the address that owns the Resend account"}. To email anyone else, verify your pharmacy's domain in Resend and send from an address on it. Until then, list only ${own ? own[1] : "that address"} as the recipient.`;
  }
  if (/^401|^403/.test(raw)) return "The email service rejected the key or sender. Check the Resend connection on the server.";
  if (/^429/.test(raw)) return "The email service is busy (rate limit). It will try again.";
  return raw.replace(/^\d{3}\s*/, "").slice(0, 200);
}

export const metadata = { title: "Hours & daily report" };

const statusTone = { sent: "success", pending: "info", sending: "info", failed: "danger", skipped_no_provider: "warning", skipped_no_recipients: "warning" } as const;
const statusLabel: Record<string, string> = { sent: "Sent", pending: "Sending", sending: "Sending", failed: "Failed", skipped_no_provider: "Not emailed — no email provider", skipped_no_recipients: "No recipients" };

export default async function DailyReportPage({ searchParams }: { searchParams: Promise<{ date?: string; period?: string }> }) {
  const ctx = await requirePermission("settings.manage");
  const supabase = await getServerSupabase();
  const { date: asked, period: askedPeriod } = await searchParams;
  const period = isReportPeriod(askedPeriod) ? askedPeriod : "day";
  const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: ctx.org.timezone });
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : todayIso;
  const range = reportRange(period, date);
  const { data: todayRow } = await supabase.rpc("period_report", { p_org: ctx.org.id, p_from: range.from, p_to: range.to });
  const label = range.from === range.to ? fmtDate(range.from, ctx.org.timezone) : `${fmtDate(range.from, ctx.org.timezone)} – ${fmtDate(range.to, ctx.org.timezone)}`;
  const [{ data: settings }, { data: hours }, { data: runs }, { data: smsPreview }] = await Promise.all([
    supabase.from("organisation_settings").select("daily_report_enabled, daily_report_recipients, daily_report_delay_minutes, daily_report_sms_phones").eq("org_id", ctx.org.id).single(),
    supabase.from("branch_hours").select("branch_id, weekday, is_closed, opens_at, closes_at").eq("org_id", ctx.org.id),
    supabase.from("daily_report_runs").select("id, report_date, kind, status, recipients, error, sent_at, created_at").eq("org_id", ctx.org.id).order("report_date", { ascending: false }).order("created_at", { ascending: false }).limit(30),
    supabase.rpc("daily_report_sms_preview", { p_org: ctx.org.id }),
  ]);
  const sms = smsPreview as { text: string; chars: number; parts: number } | null;
  const branches = ctx.branches.filter((b) => b.status === "active");
  const report = todayRow as unknown as DailyReport | null;
  return (
    <div className="space-y-4">
      <PageHeader title="Business hours & daily report" description="Set when each branch opens and closes. After the last branch closes, PharmAxis emails a summary of the day to the people you choose." />
      <Card>
        <CardHeader title="Business hours" description={`Times are in ${ctx.org.timezone}. Days marked closed get no report. Without hours, reports are prepared at 20:00.`} />
        <CardBody>
          <HoursEditor
            branches={branches.map((b) => ({ id: b.id, name: b.name }))}
            hours={(hours ?? []).map((h) => ({ branch_id: h.branch_id, weekday: h.weekday, is_closed: h.is_closed, opens_at: h.opens_at?.slice(0, 5) ?? "", closes_at: h.closes_at?.slice(0, 5) ?? "" }))}
          />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="End-of-day email report" description="Every product sold that day with its total and how it was paid, gross profit, payments, sales by staff, and anything that needs attention. Refunds, expenses and goods received appear only on days that have them. Low stock and items expiring within 30 days are listed on the last open day of each week." />
        <CardBody className="space-y-3">
          {(() => {
            // The email key lives on the server, so the last delivery attempt is the only honest signal here.
            const last = (runs ?? []).find((r) => r.status === "sent" || r.status === "skipped_no_provider" || r.status === "failed");
            if (last?.status === "sent") return <Notice tone="success" title="Email delivery is working">The last report was emailed on {fmtDate(last.report_date, ctx.org.timezone)}.</Notice>;
            if (last?.status === "skipped_no_provider") return <Notice tone="warning" title="Email provider not connected">The last report could not be emailed because no email service is connected on the server. Reports are still prepared and can be viewed below.</Notice>;
            if (last?.status === "failed") return <Notice tone="warning" title="The last email failed">{friendlyEmailError(last.error)}</Notice>;
            return <Notice tone="info" title="No report emailed yet">Delivery is confirmed after the first report is sent. Each day&apos;s result appears in the history below.</Notice>;
          })()}
          <ReportSettingsForm enabled={!!settings?.daily_report_enabled} recipients={(settings?.daily_report_recipients ?? []).join(", ")} delay={settings?.daily_report_delay_minutes ?? 30} />
          <SendReportNow to={(settings?.daily_report_recipients ?? []).join(", ")} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="SMS summary" description="A one-line summary of the day by SMS, sent with the scheduled end-of-day report to up to 2 phone numbers. The full report still goes by email." />
        <CardBody className="space-y-3">
          {sms ? (
            <div className="rounded-md border border-line bg-cloud/50 p-3 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Today so far, as it would be sent</p>
              <p className="mt-1 font-mono text-ink" data-testid="sms-preview">{sms.text}</p>
              <p className="mt-1 text-xs text-muted">{sms.chars} characters · {sms.parts === 1 ? "1 SMS" : `${sms.parts} SMS`}</p>
            </div>
          ) : null}
          <Notice tone="info" title="The SMS includes gross profit">Anyone with these numbers sees the day&apos;s sales and gross profit. Messages prepared between 21:00 and 07:00 are sent at 07:00.</Notice>
          <ReportSmsForm phones={settings?.daily_report_sms_phones ?? []} reportOn={!!settings?.daily_report_enabled} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={`Report preview · ${label}`} description="The same layout as the email. Choose a day, week, month or year to see it, download it or print it — no email needed." actions={<ReportDownload date={date} max={todayIso} period={period} />} />
        <CardBody>{report ? <ReportPreview report={report} /> : <p className="text-sm text-muted">No report available.</p>}</CardBody>
      </Card>
      <Card>
        <CardHeader title="Recent reports" />
        <DataTable
          rows={runs ?? []}
          rowKey={(r) => r.id}
          empty="No reports prepared yet. They appear here after closing time once the daily report is turned on."
          columns={[
            { key: "d", header: "Day", cell: (r) => <><a className="font-medium text-brand-700 hover:underline" href={`/settings/daily-report?date=${r.report_date}`}>{fmtDate(r.report_date, ctx.org.timezone)}</a>{r.kind === "on_demand" ? <span className="ml-1 text-xs text-muted">· on request</span> : null}</> },
            { key: "s", header: "Status", cell: (r) => <Badge tone={statusTone[r.status as keyof typeof statusTone] ?? "neutral"}>{statusLabel[r.status] ?? r.status}</Badge> },
            { key: "t", header: "Recipients", cell: (r) => <span className="text-xs">{(r.recipients ?? []).join(", ")}</span> },
            { key: "e", header: "Detail", cell: (r) => <span className="text-xs text-muted">{r.error ? friendlyEmailError(r.error) : (r.sent_at ? `Sent ${new Date(r.sent_at).toLocaleTimeString("en-GB", { timeZone: ctx.org.timezone, hour: "2-digit", minute: "2-digit" })}` : "")}</span> },
          ]}
        />
      </Card>
    </div>
  );
}
