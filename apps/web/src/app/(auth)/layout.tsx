import { Logo } from "@/components/shell/logo";

/** Sign-in, sign-up and password screens: the website's emerald-and-gold hero on the left, the form on ivory. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-forest-900 bg-[radial-gradient(70%_60%_at_50%_40%,#145040,transparent_70%)] p-12 text-ivory lg:flex">
        <div className="pointer-events-none absolute inset-6 border border-gold-500/20" aria-hidden>
          <div className="absolute inset-1.5 border border-gold-500/10" />
        </div>
        <div className="relative flex items-center gap-2.5">
          <Logo className="size-8" />
          <span className="display text-2xl">PharmAxis</span>
        </div>
        <div className="relative max-w-lg">
          <svg viewBox="0 0 400 400" className="mb-8 size-36" aria-hidden>
            <circle cx="200" cy="200" r="180" fill="none" stroke="rgb(201 168 92 / 0.25)" />
            <circle cx="200" cy="200" r="150" fill="none" stroke="rgb(201 168 92 / 0.18)" strokeDasharray="2 6" />
            <g transform="rotate(-22 200 200)" fill="none" stroke="#c9a85c" strokeWidth="2.5">
              <rect x="80" y="160" width="240" height="80" rx="40" />
              <line x1="200" y1="160" x2="200" y2="240" />
            </g>
          </svg>
          <p className="eyebrow !text-gold-500">Pharmacy management</p>
          <p className="display mt-3 text-[3.25rem] leading-[1.02]">
            <em className="text-gold-300">Complete control</em>
            <br />
            of your pharmacy.
          </p>
          <p className="mt-5 max-w-md text-sm leading-6 text-ivory/65">
            Sales, batch inventory, purchasing, dispensing and finance in one platform, on the web and on Android.
          </p>
        </div>
        <p className="relative text-xs text-ivory/40">© {new Date().getFullYear()} PharmAxis</p>
      </aside>
      <main className="flex items-center justify-center bg-paper px-6 py-12">
        <div className="page-enter w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Logo className="size-8" variant="emerald" />
            <span className="display text-2xl">PharmAxis</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
