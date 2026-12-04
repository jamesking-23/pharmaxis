import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-warning-50 text-warning-700">
          <WifiOff className="size-6" />
        </div>
        <h1 className="display text-2xl">You&apos;re offline</h1>
        <p className="mt-2 text-sm text-muted">
          This page has not been opened on this device yet, so there is no saved copy. Pages you have opened before still work offline. The Point of Sale keeps selling offline and syncs automatically when the connection returns.
        </p>
        <Link href="/pos" className="mt-5 inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
          Open Point of Sale
        </Link>
      </div>
    </main>
  );
}
