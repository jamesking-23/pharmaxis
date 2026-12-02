# Staff logins (system email + PIN)

An administrator (permission `staff.manage`) creates a staff login instead of sending an email invitation:

1. **Add staff** (web → Staff & permissions): full name, e.g. *Tracy Namutebi*. The login is suggested from the
   first name (`tracy`); the administrator may change the name part, never the domain: `tracy@pharmaxis.com`.
   Availability is checked as they type; if taken, add the surname initial (`tracyn`).
2. The administrator chooses a role and branch and sets a **6-digit PIN** (no repeated or sequential digits).
3. The staff member chooses **Login as staff** on the web or Android app and enters the login and PIN.
   The device remembers the login (web: httpOnly cookie, Android: Keystore), so later only the PIN is needed.
4. Forgotten PIN or lockout → administrator uses **Reset PIN** on the staff row (this also clears the lockout).

Email + password invitations remain available (**Invite by email**) for people who should use their own address.

## Session timeouts
| Where | Rule |
|---|---|
| Web (all users) | Signed out after **10 hours** without activity (`px_last_seen` cookie checked in `src/proxy.ts`). |
| Android, staff PIN sessions | Signed out after **5 minutes** without a touch, including time in the background. The login is kept, so only the PIN is needed. Unsynced offline sales are kept. |
| Android, email/password users | Unchanged (session persists until sign-out). |

Constants: `WEB_IDLE_TIMEOUT_MS`, `MOBILE_STAFF_IDLE_TIMEOUT_MS` in `packages/core/src/staff.ts`.

## How it works
- Migration `20261202000014_staff_system_accounts.sql`: `staff_credentials` (bcrypt PIN hash, attempt counter,
  lockout; no client access), `prepare_staff_account`, `provision_staff_account`, `reset_staff_pin`,
  `list_staff_logins`, `staff_login_available` (all `SECURITY DEFINER` with `app.require_permission`), and
  `verify_staff_pin` (service role only): **5 wrong PINs lock the login for 15 minutes**; every failure, lockout
  and PIN login is written to `audit_events`.
- Edge Function `supabase/functions/staff-auth` (deployed with `verify_jwt = false`):
  - `create`: runs `prepare_staff_account` as the administrator, creates the Auth user with the service role
    (random 48-character password nobody knows, `email_confirm: true`, `app_metadata.system_account = true`),
    then `provision_staff_account` as the administrator. It never sends an email.
  - `login`: `verify_staff_pin`, then issues a normal Supabase session without sending email
    (admin `generateLink` → `verifyOtp`). The PIN is never stored or sent to Supabase Auth.
- An administrator can only provision a brand-new system account (created < 10 minutes ago, flagged by the
  service role, no memberships) — never attach or set a PIN on someone else's account.
- Web refuses `@pharmaxis.com` addresses for sign-up, password reset and email+password sign-in.

## Important: the `pharmaxis.com` domain
`pharmaxis.com` is registered to someone else (checked on 2026-12-01). The logins work without any mailbox,
but Supabase Auth can still be asked (through its public API) to send a password-reset or magic-link email to
`tracy@pharmaxis.com` once an email provider is configured — that email would go to the domain's owner.
Before configuring an email provider, either:
- switch the staff domain to one you own (change `STAFF_EMAIL_DOMAIN` in `packages/core/src/staff.ts` and
  `app.staff_email_domain()` in a new migration), or
- add an Auth **Send Email hook** that drops emails addressed to the staff domain.

## Deploying
1. Apply the migration to the cloud project (see DEPLOYMENT.md → Applying migrations).
2. Deploy the function: `supabase functions deploy staff-auth --no-verify-jwt` (the service role key and URL are
   provided to functions automatically; no new secrets).
3. Web and Android call `${SUPABASE_URL}/functions/v1/staff-auth` (override: `STAFF_AUTH_URL` /
   `EXPO_PUBLIC_STAFF_AUTH_URL`).
