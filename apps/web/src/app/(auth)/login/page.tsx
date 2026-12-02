import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { loginNameError } from "@pharmaxis/core";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; mode?: string; expired?: string }> }) {
  const { next, error, mode, expired } = await searchParams;
  const saved = (await cookies()).get("px_staff_login")?.value ?? null;
  const remembered = saved && !loginNameError(saved) ? saved : null;
  return (
    <>
      <h1 className="display text-[2.25rem] leading-tight text-ink">Sign in</h1>
      <p className="mt-1.5 text-sm text-muted">Welcome back. Sign in to your pharmacy workspace.</p>
      {expired && <p className="mt-4 rounded-md bg-gold-50 px-3 py-2 text-sm text-ink ring-1 ring-gold/40">You were signed out after 10 hours without activity. Please sign in again.</p>}
      {error && <p className="mt-4 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</p>}
      <LoginForm next={next} initialMode={mode === "staff" || remembered ? "staff" : "owner"} rememberedStaff={remembered} />
      <p className="mt-6 text-center text-sm text-muted">
        New to PharmAxis?{" "}
        <Link href="/signup" className="font-medium text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
