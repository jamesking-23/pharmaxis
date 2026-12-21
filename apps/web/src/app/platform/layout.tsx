import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/shell/logo";
import { requirePlatformAdmin } from "@/lib/platform";

export const metadata = { title: { default: "PharmAxis console", template: "%s · PharmAxis console" }, robots: { index: false } };

/** PharmAxis owner console: every pharmacy's access and activity. Platform admins only (404 for others). */
export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return (
    <div className="min-h-dvh bg-cloud">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/platform" className="flex items-center gap-2 font-semibold">
            <Logo className="size-7" variant="emerald" />
            PharmAxis console
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link href="/platform" className="text-ink-2 hover:text-ink">Pharmacies</Link>
            <Link href="/platform/settings" className="text-ink-2 hover:text-ink">Settings</Link>
          </nav>
          <Link href="/dashboard" className="ml-auto flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Back to the app
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
