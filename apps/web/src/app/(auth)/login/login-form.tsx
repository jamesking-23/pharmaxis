"use client";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { signIn } from "../actions";

export function LoginForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signIn} className="mt-6 space-y-4">
      {(s, pending) => (
        <>
          <input type="hidden" name="next" value={next ?? ""} />
          <Field label="Email" htmlFor="email" error={s.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required autoFocus invalid={!!s.fieldErrors?.email} />
          </Field>
          <Field
            label={
              <span className="flex justify-between">
                Password
                <Link href="/forgot-password" className="font-normal text-brand-700 hover:underline">
                  Forgot password?
                </Link>
              </span>
            }
            htmlFor="password"
            error={s.fieldErrors?.password}
          >
            <PasswordInput id="password" name="password" autoComplete="current-password" required invalid={!!s.fieldErrors?.password} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={pending}>
            Sign in
          </Button>
        </>
      )}
    </ActionForm>
  );
}
