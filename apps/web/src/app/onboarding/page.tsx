import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Circle, ArrowRight } from "lucide-react";
import { getContext } from "@/lib/session";
import { STAFF_EMAIL_DOMAIN } from "@pharmaxis/core";
import { getServerSupabase } from "@/lib/supabase/server";
import { Logo } from "@/components/shell/logo";
import { CreateOrganisationForm, FinishButton, OtherPharmacies } from "./forms";

export const metadata = { title: "Set up your pharmacy" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const ctx = await getContext();
  if (!ctx) redirect("/login?next=/onboarding");
  const { new: creatingAnother } = await searchParams;

  const staffLogin = ctx.user.email.toLowerCase().endsWith(`@${STAFF_EMAIL_DOMAIN}`);
  if (staffLogin && ctx.orgs.length > 0) redirect("/dashboard");
  if (ctx.orgs.length > 0 && creatingAnother === "1") {
    return (
      <Shell others={ctx.orgs.filter((o) => o.id !== ctx.org.id)}>
        <p className="eyebrow">New pharmacy</p>
        <h1 className="display mt-1 text-[2.25rem] leading-tight text-ink">Create another pharmacy</h1>
        <p className="mt-1.5 text-sm text-muted">
          It gets its own staff, branches, stock, sales and settings — completely separate from {ctx.orgs.map((o) => o.name).join(", ")}. You stay
          signed in with the same account and can switch between pharmacies from the top bar.
        </p>
        <CreateOrganisationForm />
        <p className="mt-4 text-center text-sm">
          <Link href="/dashboard" className="text-brand-700 hover:underline">Cancel and go back to {ctx.org.name}</Link>
        </p>
      </Shell>
    );
  }

  if (ctx.orgs.length === 0) {
    return (
      <Shell>
        <p className="eyebrow">Step 1 of 2</p>
        <h1 className="display mt-1 text-[2.25rem] leading-tight text-ink">Tell us about your pharmacy</h1>
        <p className="mt-1.5 text-sm text-muted">This creates your organisation and its first branch. You can add more branches later.</p>
        <CreateOrganisationForm />
      </Shell>
    );
  }
  if (ctx.org.onboarding_completed_at || !ctx.isOwner) redirect("/dashboard");

  const supabase = await getServerSupabase();
  const [products, stock, staff, details] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id),
    supabase.from("batches").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id),
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id),
    supabase.from("organisations").select("legal_name, tax_identification_number, phone").eq("id", ctx.org.id).single(),
  ]);
  const steps = [
    { done: true, title: "Organisation and first branch created", body: `${ctx.org.name} · ${ctx.branches[0]?.name ?? ""}`, href: null },
    { done: !!(details.data?.legal_name || details.data?.tax_identification_number), title: "Complete business details", body: "Legal name, TIN, contact details and receipt header.", href: "/settings" },
    { done: (products.count ?? 0) > 0, title: "Add your products", body: "Import your product list from a spreadsheet (CSV) or add products one by one.", href: "/inventory/import" },
    { done: (stock.count ?? 0) > 0, title: "Record opening stock", body: "Enter batches, expiry dates and costs for stock you already hold.", href: "/inventory/import?tab=stock" },
    { done: (staff.count ?? 0) > 1, title: "Invite your staff", body: "Give pharmacists, cashiers and managers their own sign-in and role.", href: "/staff" },
    { done: false, title: "Register this device for offline sales (optional)", body: "Lets the till keep selling during internet outages.", href: "/settings/devices" },
  ];
  return (
    <Shell wide others={ctx.orgs.filter((o) => o.id !== ctx.org.id)}>
      <p className="eyebrow">Step 2 of 2</p>
      <h1 className="display mt-1 text-[2.25rem] leading-tight text-ink">Get {ctx.org.name} ready</h1>
      <p className="mt-1.5 text-sm text-muted">Complete these at your own pace. You can finish now and come back to any step from Settings.</p>
      <ol className="mt-6 divide-y divide-line rounded-lg border border-line bg-white">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-3 p-4">
            {s.done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-600" /> : <Circle className="mt-0.5 size-5 shrink-0 text-line-strong" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{s.title}</p>
              <p className="mt-0.5 text-sm text-muted">{s.body}</p>
            </div>
            {s.href && (
              <Link href={s.href} className="flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
                {s.done ? "Review" : "Start"} <ArrowRight className="size-3.5" />
              </Link>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-6 flex justify-end">
        <FinishButton />
      </div>
    </Shell>
  );
}

function Shell({ children, wide, others = [] }: { children: React.ReactNode; wide?: boolean; others?: { id: string; name: string }[] }) {
  return (
    <div className="min-h-dvh bg-cloud">
      <header className="flex h-14 items-center gap-2.5 border-b border-line bg-white px-6">
        <Logo className="size-7" />
        <span className="font-semibold tracking-tight">PharmAxis</span>
        <OtherPharmacies orgs={others} />
      </header>
      <main className={wide ? "mx-auto max-w-2xl px-6 py-10" : "mx-auto max-w-lg px-6 py-10"}>{children}</main>
    </div>
  );
}
