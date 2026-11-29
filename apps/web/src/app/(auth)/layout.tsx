import { Logo } from "@/components/shell/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <Logo className="size-8" />
          <span className="text-lg font-semibold tracking-tight">PharmAxis</span>
        </div>
        <div className="max-w-md">
          <p className="text-3xl font-semibold leading-tight tracking-tight">Run smarter. Control better. Grow stronger.</p>
          <p className="mt-4 text-sm leading-6 text-white/65">
            Sales, batch inventory, purchasing, dispensing, finance and regulatory records — in one reliable platform built for pharmacies.
          </p>
          <ul className="mt-8 space-y-2.5 text-sm text-white/75">
            {["First-expiry-first-out stock control", "Point of sale that keeps working offline", "Every transaction traceable and auditable"].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="size-1.5 rounded-full bg-teal-500" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/40">© {new Date().getFullYear()} PharmAxis</p>
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Logo className="size-8" />
            <span className="text-lg font-semibold tracking-tight">PharmAxis</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
