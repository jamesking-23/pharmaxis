import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="display text-[2.25rem] leading-tight text-ink">Sign in</h1>
      <p className="mt-1.5 text-sm text-muted">Welcome back. Sign in to your pharmacy workspace.</p>
      {error && <p className="mt-4 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700">{error}</p>}
      <LoginForm next={next} />
      <p className="mt-6 text-center text-sm text-muted">
        New to PharmAxis?{" "}
        <Link href="/signup" className="font-medium text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
