"use client";
import Link from "next/link";
import { useState } from "react";
import { STAFF_EMAIL_DOMAIN } from "@pharmaxis/core";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/components/ui/cn";
import { forgetStaffLogin, signIn, signInStaff } from "../actions";

export function LoginForm({ next, initialMode = "owner", rememberedStaff = null }: { next?: string; initialMode?: "owner" | "staff"; rememberedStaff?: string | null }) {
  const [mode, setMode] = useState<"owner" | "staff">(initialMode);
  return (
    <div className="mt-6">
      <div role="tablist" aria-label="Sign-in type" className="grid grid-cols-2 gap-1 rounded-full bg-paper p-1 ring-1 ring-line">
        {([["owner", "Email & password"], ["staff", "Login as staff"]] as const).map(([m, label]) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={cn("h-9 rounded-full text-sm font-semibold transition-colors", mode === m ? "bg-brand-700 text-white shadow-sm" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
      {mode === "owner" ? <OwnerForm next={next} /> : <StaffForm next={next} rememberedLogin={rememberedStaff} />}
    </div>
  );
}

function OwnerForm({ next }: { next?: string }) {
  return (
    <ActionForm action={signIn} className="mt-5 space-y-4">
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

function StaffForm({ next, rememberedLogin }: { next?: string; rememberedLogin: string | null }) {
  const [login, setLogin] = useState("");
  const [remembered, setRemembered] = useState<string | null>(rememberedLogin);
  const name = login.replace(new RegExp(`@${STAFF_EMAIL_DOMAIN.replace(".", "\\.")}$`, "i"), "");
  return (
    <ActionForm action={signInStaff} className="mt-5 space-y-4">
      {(s, pending) => (
        <>
          <input type="hidden" name="next" value={next ?? ""} />
          {remembered ? (
            <div className="flex items-center justify-between rounded-xl bg-ivory px-4 py-3 ring-1 ring-gold/40">
              <span><span className="block text-xs text-muted">Signing in as</span><span className="code font-semibold">{remembered}@{STAFF_EMAIL_DOMAIN}</span></span>
              <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => { setRemembered(null); setLogin(""); void forgetStaffLogin(); }}>Not you?</button>
              <input type="hidden" name="login" value={remembered} />
            </div>
          ) : (
            <Field label="Staff login" htmlFor="login" error={s.fieldErrors?.login} hint="Given to you by your administrator">
              <div className="flex items-stretch">
                <Input id="login" name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus value={name} onChange={(e) => setLogin(e.target.value)} className="code rounded-r-none" invalid={!!s.fieldErrors?.login} />
                <span className="code flex items-center rounded-r-lg border border-l-0 border-line bg-paper px-2.5 text-sm text-muted" aria-hidden="true">@{STAFF_EMAIL_DOMAIN}</span>
              </div>
            </Field>
          )}
          <Field label="PIN" htmlFor="pin" error={s.fieldErrors?.pin}>
            <Input id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="current-password" required autoFocus={!!remembered} className="code tracking-[0.6em]" invalid={!!s.fieldErrors?.pin} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={pending}>
            Sign in
          </Button>
          <p className="text-center text-xs text-muted">Forgot your PIN? Ask your administrator to set a new one.</p>
        </>
      )}
    </ActionForm>
  );
}
