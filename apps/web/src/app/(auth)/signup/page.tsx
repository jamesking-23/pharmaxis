import Link from "next/link";
import type { Metadata } from "next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="display text-[2.25rem] leading-tight text-ink">Create your account</h1>
      <p className="mt-1.5 text-sm text-muted">Set up PharmAxis for your pharmacy. If you were invited by your employer, sign up with the invited email address.</p>
      <SignupForm />
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
