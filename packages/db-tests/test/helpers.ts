import pg from "pg";
import { randomUUID } from "node:crypto";

// Never point this at a production database: tests create users and data.
const connectionString =
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/127\.0\.0\.1|localhost/.test(connectionString) && process.env.ALLOW_REMOTE_TEST_DB !== "1") {
  throw new Error("Refusing to run DB tests against a non-local database.");
}

export const pool = new pg.Pool({ connectionString, max: 20 });

// Return numerics as JS numbers (amounts in tests are small and exact to 2dp).
pg.types.setTypeParser(1700, (v) => Number(v));
pg.types.setTypeParser(20, (v) => Number(v));

export type Client = pg.PoolClient;

export async function createUser(label = "user"): Promise<string> {
  const id = randomUUID();
  const email = `${label}-${id.slice(0, 8)}@test.pharmaxis.local`;
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                             raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(),
             $3, '{"provider":"email"}', now(), now())`,
    [id, email, JSON.stringify({ full_name: `${label} ${id.slice(0, 4)}` })],
  );
  return id;
}

export async function userEmail(id: string): Promise<string> {
  const r = await pool.query("select email from auth.users where id = $1", [id]);
  return r.rows[0].email;
}

/** Run fn inside a transaction as the given user (role authenticated, JWT sub = userId). */
export async function asUser<T>(userId: string | null, fn: (c: Client) => Promise<T>, client?: Client): Promise<T> {
  const c = client ?? (await pool.connect());
  try {
    await c.query("begin");
    if (userId) {
      await c.query("set local role authenticated");
      await c.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
    } else {
      await c.query("set local role anon");
    }
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    if (!client) c.release();
  }
}

/** Call a public RPC as a user. Args are passed positionally. */
export async function rpc<T = unknown>(userId: string, fn: string, ...args: unknown[]): Promise<T> {
  return asUser(userId, async (c) => {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    const r = await c.query(`select public.${fn}(${params}) as result`, args.map(toParam));
    return r.rows[0].result as T;
  });
}

/** Call a set/composite-returning RPC and return the rows. */
export async function rpcRows<T = Record<string, unknown>>(userId: string, fn: string, ...args: unknown[]): Promise<T[]> {
  return asUser(userId, async (c) => {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    return (await c.query(`select * from public.${fn}(${params})`, args.map(toParam))).rows as T[];
  });
}

function toParam(v: unknown) {
  if (v !== null && typeof v === "object" && !Array.isArray(v)) return JSON.stringify(v);
  if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object") return JSON.stringify(v);
  return v;
}

export async function select<T = Record<string, unknown>>(userId: string | null, sql: string, params: unknown[] = []) {
  return asUser(userId, async (c) => (await c.query(sql, params)).rows as T[]);
}

/** Superuser query (bypasses RLS) — for assertions only. */
export async function admin<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await pool.query(sql, params)).rows as T[];
}

export function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export interface Pharmacy {
  owner: string;
  orgId: string;
  branchId: string;
  branchCode: string;
  cash: string;
  momo: string;
  credit: string;
  roles: Record<string, string>;
  paracetamol: string;
  amoxicillin: string;
  sessionId: string;
  /** A default product category ("General"); every new product needs one. */
  categoryId: string;
}

let seq = 0;

/** Creates an organisation with one branch, two products and a cash session for the owner. */
export async function setupPharmacy(name = "Test Pharmacy"): Promise<Pharmacy> {
  seq += 1;
  const owner = await createUser("owner");
  const code = `B${String(seq).padStart(2, "0")}${Math.floor(Math.random() * 90 + 10)}`;
  const orgId = await rpc<string>(owner, "create_organisation", `${name} ${seq}`, "Main Branch", code);
  const [branch] = await admin<{ id: string }>("select id from public.branches where org_id = $1", [orgId]);
  const pms = await admin<{ id: string; code: string }>("select id, code from public.payment_methods where org_id = $1", [orgId]);
  const pm = Object.fromEntries(pms.map((p) => [p.code, p.id]));
  const roles = Object.fromEntries(
    (await admin<{ id: string; template_code: string }>("select id, template_code from public.roles where org_id = $1", [orgId])).map(
      (r) => [r.template_code, r.id],
    ),
  );
  const paracetamol = await createProduct(owner, orgId, { sku: "PCM500", name: "Paracetamol 500mg", price: 200 });
  const amoxicillin = await createProduct(owner, orgId, {
    sku: "AMX250",
    name: "Amoxicillin 250mg",
    price: 500,
    rxClass: "prescription_only",
  });
  const sessionId = await rpc<string>(owner, "open_cash_session", branch!.id, 50000);
  const categoryId = await defaultCategory(orgId);
  return {
    owner,
    orgId,
    branchId: branch!.id,
    branchCode: code,
    cash: pm.cash!,
    momo: pm.mtn_momo!,
    credit: pm.credit!,
    roles,
    paracetamol,
    amoxicillin,
    sessionId,
    categoryId,
  };
}

/** The org's "General" category, created on first use. */
export async function defaultCategory(orgId: string): Promise<string> {
  await admin("insert into public.product_categories (org_id, name) values ($1, 'General') on conflict (org_id, name) do nothing", [orgId]);
  const [c] = await admin<{ id: string }>("select id from public.product_categories where org_id = $1 and name = 'General'", [orgId]);
  return c!.id;
}

export async function createProduct(
  userId: string,
  orgId: string,
  p: { sku: string; name: string; price: number; rxClass?: string; reorderLevel?: number },
): Promise<string> {
  const rows = await select<{ id: string }>(
    userId,
    `insert into public.products (org_id, sku, name, selling_price, prescription_class, reorder_level, category_id)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [orgId, p.sku, p.name, p.price, p.rxClass ?? "none", p.reorderLevel ?? 0, await defaultCategory(orgId)],
  );
  return rows[0]!.id;
}

export async function addStock(
  userId: string,
  branchId: string,
  lines: { product_id: string; batch_number: string; expiry_date: string | null; qty: number; unit_cost: number }[],
) {
  return rpc<number>(userId, "post_opening_stock", branchId, lines);
}

export async function batchesOf(productId: string, branchId: string) {
  return admin<{ id: string; batch_number: string; qty_on_hand: number; status: string; expiry_date: string; unit_cost: number }>(
    "select id, batch_number, qty_on_hand, status, expiry_date::text, unit_cost from public.batches where product_id = $1 and branch_id = $2 order by expiry_date nulls last, received_at",
    [productId, branchId],
  );
}

export async function addMember(ph: Pharmacy, template: string, branchId: string | null = null): Promise<string> {
  const user = await createUser(template);
  await admin("insert into public.memberships (org_id, user_id) values ($1, $2)", [ph.orgId, user]);
  await admin("insert into public.user_roles (org_id, user_id, role_id, branch_id) values ($1, $2, $3, $4)", [
    ph.orgId,
    user,
    ph.roles[template],
    branchId,
  ]);
  return user;
}

export function saleInput(
  ph: Pharmacy,
  items: { product_id: string; quantity: number; unit_price?: number; discount_amount?: number; batch_id?: string; prescription_item_id?: string }[],
  payments: { payment_method_id: string; amount: number; tendered?: number; reference?: string }[],
  extra: Record<string, unknown> = {},
) {
  return {
    client_txn_id: randomUUID(),
    branch_id: ph.branchId,
    cash_session_id: ph.sessionId,
    items,
    payments,
    ...extra,
  };
}

export async function expectError(promise: Promise<unknown>, pattern: RegExp) {
  try {
    await promise;
  } catch (e) {
    const msg = (e as Error).message;
    if (!pattern.test(msg)) throw new Error(`Expected error matching ${pattern}, got: ${msg}`);
    return msg;
  }
  throw new Error(`Expected error matching ${pattern}, but the call succeeded`);
}

/** Ledger invariant: every batch's qty_on_hand equals the sum of its movements. */
export async function assertLedgerConsistent(orgId: string) {
  const bad = await admin(
    `select b.id, b.qty_on_hand, coalesce(sum(m.qty_change), 0) as ledger
     from public.batches b left join public.stock_movements m on m.batch_id = b.id
     where b.org_id = $1 group by b.id having b.qty_on_hand <> coalesce(sum(m.qty_change), 0)`,
    [orgId],
  );
  if (bad.length) throw new Error(`Ledger inconsistent: ${JSON.stringify(bad)}`);
}

/** Every journal entry balances and the trial balance nets to zero. */
export async function assertJournalBalanced(orgId: string) {
  const bad = await admin(
    `select e.id, sum(l.debit) dr, sum(l.credit) cr from public.journal_entries e join public.journal_lines l on l.entry_id = e.id
     where e.org_id = $1 group by e.id having sum(l.debit) <> sum(l.credit)`,
    [orgId],
  );
  if (bad.length) throw new Error(`Unbalanced entries: ${JSON.stringify(bad)}`);
}

export { randomUUID };
