"use client";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { requestPasswordReset } from "../actions";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="display text-[2.25rem] leading-tight text-ink">Reset your password</h1>
      <p className="mt-1.5 text-sm text-muted">We&apos;ll email you a secure link to choose a new password.</p>
      <ActionForm action={requestPasswordReset} className="mt-6 space-y-4">
        {(s, pending) =>
          s.ok ? (
            <Notice tone="success">{s.message}</Notice>
          ) : (
            <>
              <Field label="Email" htmlFor="email" error={s.fieldErrors?.email}>
                <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
              </Field>
              <Button type="submit" className="w-full" size="lg" loading={pending}>
                Send reset link
              </Button>
            </>
          )
        }
      </ActionForm>
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-medium text-brand-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
