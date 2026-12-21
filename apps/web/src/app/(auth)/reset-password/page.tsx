import Link from "next/link";
import { isStaffEmail } from "@pharmaxis/core";
import { getServerSupabase } from "@/lib/supabase/server";
import { ResetPasswordForm } from "./form";

export default async function ResetPasswordPage() {
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  const user = data?.user;
  if (user && (user.app_metadata?.system_account === true || isStaffEmail(user.email ?? ""))) {
    return (
      <>
        <h1 className="display text-[2.25rem] leading-tight text-ink">Staff logins have no password</h1>
        <p className="mt-1.5 text-sm text-muted">You sign in with your login name and PIN. Only the pharmacy owner can change your PIN.</p>
        <p className="mt-6 text-sm"><Link href="/dashboard" className="text-brand-700 hover:underline">Back to the dashboard</Link></p>
      </>
    );
  }
  return <ResetPasswordForm />;
}
