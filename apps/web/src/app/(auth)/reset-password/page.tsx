"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { updatePassword } from "../actions";

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-1.5 text-sm text-muted">Other signed-in sessions will be signed out.</p>
      <ActionForm action={updatePassword} className="mt-6 space-y-4">
        {(s, pending) => (
          <>
            <Field label="New password" htmlFor="password" error={s.fieldErrors?.password} hint="At least 10 characters, with a letter and a number.">
              <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={s.fieldErrors?.confirm}>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
            </Field>
            <Button type="submit" className="w-full" size="lg" loading={pending}>
              Update password
            </Button>
          </>
        )}
      </ActionForm>
    </>
  );
}
