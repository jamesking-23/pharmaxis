# Security and permissions

## Model
- **Identity:** Supabase Auth (email + password; password recovery; invitations). Sessions are cookies on web (refreshed by `proxy.ts`) and Android Keystore on mobile.
- **Tenancy:** organisation → branches. Users belong via `memberships` (active/suspended, owner flag). Roles (per org) contain permissions; `user_roles` assign a role organisation-wide (`branch_id` null) or to one branch.
- **48 permissions** in 12 modules (`packages/core/src/permissions.ts` = DB seed, enforced by test). Templates: owner, administrator, branch_manager, pharmacist, cashier, inventory_officer, accountant.

## Enforcement layers
1. **RLS on every public table** (test-enforced). Reads limited to accessible orgs/branches and permission; ledgers have no write policies.
2. **RPC permission checks** (`app.require_permission`) inside every business function, plus segregation-of-duties checks.
3. **Column grants** hide purchase costs from roles without `inventory.view_costs`.
4. **Function privileges:** `anon` cannot execute any PharmAxis function (test-enforced); all `SECURITY DEFINER` functions pin `search_path` (test-enforced).
5. UI permission-awareness is convenience only.

## Verified by tests
Cross-tenant reads/writes denied; branch-scoped managers cannot read or act on other branches; cashiers cannot see costs, journals, prescriptions or audit; ledger tables cannot be written; owner role cannot be granted by non-owners; suspended members lose all access; revoked devices cannot sync.

## Data protection
- Patient data (prescriptions, allergies) visible only with `patients.view`.
- Audit trail (append-only) for master-data changes and sensitive actions.
- Secrets: never in source; `.env*` git-ignored; only publishable keys reach clients. The secret key is server-only and used solely for Auth invitation emails.
- Server logs record only method/path/status/message for failed Data API calls.
- CSV exports neutralise spreadsheet formulas (CSV injection).
- Storage bucket `attachments` is private, 5 MB, images/PDF only, paths prefixed by org id.
- Security headers: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`.

## Known gaps / next steps
- MFA (Supabase supports TOTP) not yet exposed in UI.
- Rate limiting relies on Supabase Auth defaults; add Vercel firewall rules for production.
- Content-Security-Policy header not yet configured.
- Offline: the cached POS shell is per device; IndexedDB is not encrypted at rest (browser storage). Shared terminals should use per-user OS accounts; offline cashier attribution is validated server-side.
- Backups: Supabase free tier has limited backup retention — see `DEPLOYMENT.md`.
