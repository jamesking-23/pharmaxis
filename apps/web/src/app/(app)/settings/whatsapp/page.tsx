import { requirePermission } from "@/lib/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/table";
import { Notice } from "@/components/ui/states";
import { fmtDate } from "@/lib/format";
import { LinkButton } from "@/components/ui/button";
import { AddWhatsappNumber, RemoveWhatsappNumber, SendWelcomeButton } from "./client";

export const metadata = { title: "WhatsApp" };

interface NumberRow { id: string; phone_e164: string; contact_name: string | null; opted_in_at: string | null; welcome_sent_at: string | null; last_message_at: string | null }

export default async function WhatsappSettingsPage() {
  const ctx = await requirePermission("settings.manage");
  const supabase = await getServerSupabase();
  const { data } = await supabase
    .from("organisation_whatsapp_numbers")
    .select("id, phone_e164, contact_name, opted_in_at, welcome_sent_at, last_message_at")
    .eq("org_id", ctx.org.id)
    .eq("status", "active")
    .order("created_at");
  const rows: NumberRow[] = data ?? [];
  const configured = !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_NUMBER_ID;
  // The bot's own number as people dial it, e.g. "+1 555 170 7015" (not secret).
  const botNumber = process.env.WHATSAPP_DISPLAY_NUMBER?.trim() ?? "";
  const botDigits = botNumber.replace(/\D/g, "");
  const pendingWelcome = rows.some((r) => !r.welcome_sent_at);
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="WhatsApp stock bot" description="Registered numbers can check low stock, expiring items, today's sales and more on WhatsApp — just by tapping menu options. No typing, no app needed." />
      {!configured && (
        <Notice tone="warning" title="WhatsApp is not connected yet">Numbers can be saved now; messages are sent once your PharmAxis administrator connects the WhatsApp Business account.</Notice>
      )}
      <Card>
        <CardHeader title="Add a number" description="Use the personal WhatsApp number of the owner or pharmacist who should get the reports." />
        <CardBody><AddWhatsappNumber /></CardBody>
      </Card>
      {botDigits && (
        <Card>
          <CardHeader
            title="Open the bot"
            description="After adding a number, open WhatsApp on that phone and send any message to the PharmAxis bot — the stock menu comes straight back. No welcome message needed."
            actions={<LinkButton href={`https://wa.me/${botDigits}?text=${encodeURIComponent("Menu")}`} target="_blank" rel="noopener noreferrer">Open WhatsApp chat</LinkButton>}
          />
          <CardBody>
            <p className="text-sm">Bot number: <span className="font-medium tabular-nums">{botNumber}</span> — save it as a contact, e.g. “PharmAxis”.</p>
            <p className="mt-1 text-xs text-muted">On a computer, the button opens WhatsApp Web or shows a code to scan with your phone.</p>
          </CardBody>
        </Card>
      )}
      <Card>
        <CardHeader
          title="Registered numbers"
          description="Optional: send the welcome message so the number gets a greeting with an “Open Stock Menu” button. This needs an approved message template in WhatsApp Manager."
          actions={rows.length ? <SendWelcomeButton orgId={ctx.org.id} label={pendingWelcome ? "Send welcome message" : "Resend welcome"} resend={!pendingWelcome} /> : undefined}
        />
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          empty="No numbers yet. Add one above."
          columns={[
            { key: "phone", header: "Number", cell: (r) => <div><div className="font-medium tabular-nums">{r.phone_e164}</div>{r.contact_name && <div className="text-xs text-muted">{r.contact_name}</div>}</div> },
            { key: "welcome", header: "Welcome message", cell: (r) => (r.welcome_sent_at ? <Badge tone="success">Sent {fmtDate(r.welcome_sent_at, ctx.org.timezone)}</Badge> : <Badge tone="warning">Not sent</Badge>) },
            { key: "last", header: "Last used", cell: (r) => (r.last_message_at ? fmtDate(r.last_message_at, ctx.org.timezone) : <span className="text-muted">Never</span>) },
            { key: "actions", header: "", className: "text-right", cell: (r) => <RemoveWhatsappNumber id={r.id} phone={r.phone_e164} /> },
          ]}
        />
      </Card>
      <Card>
        <CardHeader title="What the bot can show" />
        <CardBody>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {["Low stock (at or below reorder level)", "Expiring within 30 days", "Expired items still in stock", "Out of stock", "Today's summary", "Top sellers (7 days)", "Sales this week", "Recent sales", "Pending approvals", "Open cash sessions"].map((x) => <li key={x} className="flex gap-2"><span className="text-emerald-600">•</span>{x}</li>)}
          </ul>
          <p className="mt-3 text-xs text-muted">Cost prices are never sent over WhatsApp. A number registered with several pharmacies can switch between them in the menu.</p>
        </CardBody>
      </Card>
    </div>
  );
}
