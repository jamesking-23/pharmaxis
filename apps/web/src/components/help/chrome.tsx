import Link from "next/link";
import { BookOpen, Headset, LifeBuoy, ListChecks, ShieldCheck, Wrench } from "lucide-react";
import { cn } from "@/components/ui/cn";

const TABS = [
  { key: "home", href: "/help", label: "Help home", icon: BookOpen },
  { key: "troubleshooting", href: "/help/troubleshooting", label: "Troubleshooting", icon: Wrench },
  { key: "requests", href: "/help/requests", label: "My requests", icon: ListChecks },
  { key: "contact", href: "/help/contact", label: "Contact support", icon: Headset },
] as const;

/** Sub-navigation shared by every Help & Support page. */
export function HelpNav({ active, staff, openCount }: { active: string; staff?: boolean; openCount?: number }) {
  const tabs = staff ? [...TABS, { key: "admin", href: "/help/admin", label: "Support console", icon: ShieldCheck } as const] : TABS;
  return (
    <nav aria-label="Help & Support" className="no-print mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => {
        const Icon = t.icon;
        return (
          <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
            className={cn("-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active === t.key ? "border-gold-500 text-brand-700" : "border-transparent text-muted hover:text-ink")}>
            <Icon className="size-4" aria-hidden />{t.label}
            {t.key === "requests" && openCount ? <span className="ml-0.5 rounded-full bg-gold-100 px-1.5 text-2xs font-bold text-gold-800">{openCount}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** The emerald band at the top of Help pages. */
export function HelpHero({ eyebrow = "Help & Support", title, children, className }: { eyebrow?: string; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("page-enter relative z-10 mb-6 rounded-2xl bg-forest-900 px-5 py-8 text-ivory shadow-pop sm:px-10 sm:py-10", className)}>
      {/* Decoration is clipped on its own layer so search results can drop below the band. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div className="absolute -right-16 -top-20 size-72 rounded-full bg-gold-500/10 blur-2xl" />
        <div className="absolute -bottom-24 left-1/3 size-72 rounded-full bg-brand-500/20 blur-3xl" />
        <LifeBuoy className="absolute right-6 top-6 hidden size-24 text-gold-500/15 sm:block" strokeWidth={1.2} />
      </div>
      <p className="relative text-xs font-bold uppercase tracking-[0.18em] text-gold-300">{eyebrow}</p>
      <h1 className="display relative mt-2 text-[2.1rem] leading-tight text-white sm:text-[2.6rem]">{title}</h1>
      <div className="relative">{children}</div>
    </section>
  );
}
