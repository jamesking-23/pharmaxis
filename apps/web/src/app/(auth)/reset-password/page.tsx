"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { updatePassword } from "../actions";

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="display text-[2.25rem] leading-tight text-ink">Choose a new password</h1>
      <p className="mt-1.5 text-sm text-muted">Other signed-in sessions will be signed out.</p>
      <ActionForm action={updatePassword} className="mt-6 space-y-4">
        {(s, pending) => (
          <>
            <Field label="New password" htmlFor="password" error={s.fieldErrors?.password}>
              <PasswordInput id="password" name="password" autoComplete="new-password" required autoFocus showRules invalid={!!s.fieldErrors?.password} />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={s.fieldErrors?.confirm}>
              <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required invalid={!!s.fieldErrors?.confirm} />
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
