"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Printer, Send } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { REPORT_PERIODS, type ReportPeriod } from "@pharmaxis/core";
import { saveBranchHours, saveReportSettings, saveReportSmsPhones, sendReportNow, type DayHours } from "./actions";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // show Monday first
const DEFAULT: Omit<DayHours, "weekday"> = { is_closed: false, opens_at: "08:00", closes_at: "20:00" };

type Row = DayHours & { branch_id: string };

export function HoursEditor({ branches, hours }: { branches: { id: string; name: string }[]; hours: Row[] }) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const initial = useMemo(() => {
    const m = new Map<string, DayHours[]>();
    for (const b of branches) {
      const mine = hours.filter((h) => h.branch_id === b.id);
      m.set(b.id, DAYS.map((_, wd) => mine.find((h) => h.weekday === wd) ?? { weekday: wd, ...DEFAULT, is_closed: wd === 0 }));
    }
    return m;
  }, [branches, hours]);
  const [draft, setDraft] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const days = draft.get(branchId) ?? [];
  const configured = hours.some((h) => h.branch_id === branchId);

  const update = (wd: number, patch: Partial<DayHours>) =>
    setDraft((d) => new Map(d).set(branchId, days.map((x) => (x.weekday === wd ? { ...x, ...patch } : x))));
  const copyMonday = () => {
    const mon = days.find((x) => x.weekday === 1)!;
    setDraft((d) => new Map(d).set(branchId, days.map((x) => (x.weekday >= 1 && x.weekday <= 5 ? { ...mon, weekday: x.weekday } : x))));
  };

  if (!branches.length) return <p className="text-sm text-muted">Add a branch first.</p>;
  return (
    <div className="space-y-3">
      {branches.length > 1 && (
        <Field label="Branch" className="max-w-xs">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
      )}
      {!configured && <p className="text-xs text-warning-700">Not saved yet — showing suggested hours.</p>}
      <div className="divide-y divide-line rounded-lg border border-line">
        {ORDER.map((wd) => {
          const d = days.find((x) => x.weekday === wd)!;
          return (
            <div key={wd} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="w-28 text-sm font-medium">{DAYS[wd]}</span>
              <Checkbox label="Closed" checked={d.is_closed} onChange={(e) => update(wd, { is_closed: e.target.checked })} />
              {!d.is_closed && (
                <span className="flex items-center gap-2 text-sm">
                  <Input type="time" className="w-32" value={d.opens_at} onChange={(e) => update(wd, { opens_at: e.target.value })} aria-label={`${DAYS[wd]} opens`} />
                  <span className="text-muted">to</span>
                  <Input type="time" className="w-32" value={d.closes_at} onChange={(e) => update(wd, { closes_at: e.target.value })} aria-label={`${DAYS[wd]} closes`} invalid={!!d.closes_at && d.closes_at <= d.opens_at} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={copyMonday}>Copy Monday to weekdays</Button>
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              const r = await saveBranchHours(branchId, days);
              if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!);
            })
          }
        >
          Save hours
        </Button>
      </div>
    </div>
  );
}

export function ReportSettingsForm({ enabled, recipients, delay }: { enabled: boolean; recipients: string; delay: number }) {
  const [on, setOn] = useState(enabled);
  const [to, setTo] = useState(recipients);
  const [mins, setMins] = useState(delay);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Checkbox label="Send the end-of-day report automatically" hint="Prepared after the last branch closes, once per day." checked={on} onChange={(e) => setOn(e.target.checked)} />
      </div>
      <Field label="Recipients" hint="Up to 10 email addresses, separated by commas." className="sm:col-span-2">
        <Input value={to} onChange={(e) => setTo(e.target.value)} placeholder="owner@pharmacy.ug, manager@pharmacy.ug" inputMode="email" />
      </Field>
      <Field label="Send after closing" hint="Gives staff time to finish the last sales of the day.">
        <Select value={String(mins)} onChange={(e) => setMins(Number(e.target.value))}>
          {[0, 15, 30, 60, 90, 120].map((m) => <option key={m} value={m}>{m === 0 ? "At closing time" : `${m} minutes`}</option>)}
        </Select>
      </Field>
      <div className="flex items-end justify-end">
        <Button loading={pending} onClick={() => start(async () => { const r = await saveReportSettings(on, to, mins); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })}>
          Save report settings
        </Button>
      </div>
    </div>
  );
}

/** The 2 phone numbers for the daily SMS summary. */
export function ReportSmsForm({ phones, reportOn }: { phones: string[]; reportOn: boolean }) {
  const [a, setA] = useState(phones[0] ?? "");
  const [b, setB] = useState(phones[1] ?? "");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone number 1" htmlFor="sms_phone_1" hint="Ugandan number, e.g. 0772 123456">
          <Input id="sms_phone_1" value={a} onChange={(e) => setA(e.target.value)} placeholder="0772 123456" inputMode="tel" autoComplete="tel" />
        </Field>
        <Field label="Phone number 2 (optional)" htmlFor="sms_phone_2" hint="Leave empty for one number only">
          <Input id="sms_phone_2" value={b} onChange={(e) => setB(e.target.value)} placeholder="0701 123456" inputMode="tel" />
        </Field>
      </div>
      {!reportOn && (a.trim() || b.trim()) ? <p className="text-xs text-warning-700">Turn on the end-of-day report above: the SMS is sent when the daily report is prepared.</p> : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {phones.length ? <Button variant="secondary" disabled={pending} onClick={() => start(async () => { const r = await saveReportSmsPhones([]); if (r.ok) { setA(""); setB(""); toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })}>Stop SMS summary</Button> : null}
        <Button loading={pending} onClick={() => start(async () => { const r = await saveReportSmsPhones([a, b]); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); })}>Save phone numbers</Button>
      </div>
    </div>
  );
}

/** Email today's report so far, now, instead of waiting for closing time. */
export function SendReportNow({ to }: { to: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<"today" | "yesterday" | null>(null);
  const toast = useToast();
  const send = (day: "today" | "yesterday") => { setWhich(day); start(async () => { const r = await sendReportNow(day); if (r.ok) { toast.success(r.message!); router.refresh(); } else toast.error(r.message!); }); };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-cloud/50 p-3">
      <div className="min-w-0 text-sm">
        <p className="font-medium text-ink">Want to see it now?</p>
        <p className="text-muted">Emails the report to {to || "you"}: today&apos;s so far, or yesterday&apos;s full day (useful after midnight). The usual report is still sent after closing.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button data-testid="send-report-now" variant="secondary" icon={<Send className="size-4" />} loading={pending && which === "today"} disabled={pending}
          onClick={() => send("today")}>
          Send today so far
        </Button>
        <Button data-testid="send-report-yesterday" variant="secondary" icon={<Send className="size-4" />} loading={pending && which === "yesterday"} disabled={pending}
          onClick={() => send("yesterday")}>
          Send yesterday&apos;s report
        </Button>
      </div>
    </div>
  );
}

/** Pick a day for the preview and download that day's report at any time. */
/** Pick a day, week, month or year to preview, download or print. Week = Monday to Sunday around the chosen date. */
export function ReportDownload({ date, max, period }: { date: string; max: string; period: ReportPeriod }) {
  const router = useRouter();
  const q = `period=${period}&date=${encodeURIComponent(date)}`;
  const go = (p: ReportPeriod, d: string) => router.push(`/settings/daily-report?period=${p}&date=${d}`);
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Select aria-label="Report period" data-testid="report-period" value={period} className="w-auto" onChange={(e) => go(e.target.value as ReportPeriod, date)}>
        {REPORT_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </Select>
      <DateInput aria-label="Report day" value={date} max={max} className="w-40" onChange={(e) => { if (e.target.value) go(period, e.target.value); }} />
      <a href={`/settings/daily-report/download?${q}`} download className={buttonClass("secondary", "sm")}><Download className="size-4" aria-hidden />Download</a>
      <a href={`/settings/daily-report/download?${q}&view=1`} target="_blank" rel="noopener" className={buttonClass("ghost", "sm")}><Printer className="size-4" aria-hidden />Print / save as PDF</a>
    </div>
  );
}
