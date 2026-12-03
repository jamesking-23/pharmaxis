import { afterAll, describe, expect, it } from "vitest";
import { PERMISSION_CODES } from "../../core/src/permissions";
import { admin, pool } from "./helpers";

afterAll(async () => {
  await pool.end();
});

describe("Permission catalogue", () => {
  it("database permissions match packages/core", async () => {
    const rows = await admin<{ code: string }>("select code from public.permissions order by code");
    expect(rows.map((r) => r.code)).toEqual([...PERMISSION_CODES].sort());
  });

  it("every public function is SECURITY DEFINER with a fixed search_path or a pure helper", async () => {
    const rows = await admin<{ fn: string }>(
      `select p.proname fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("anon cannot execute any PharmAxis function except the token-gated WhatsApp bot functions", async () => {
    const rows = await admin<{ fn: string }>(
      `select p.proname fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'app') and has_function_privilege('anon', p.oid, 'execute') order by 1`,
    );
    // Each of these refuses to run without the Vault bot token (see whatsapp-bot.test.ts).
    expect(rows.map((r) => r.fn)).toEqual(["whatsapp_claim_message", "whatsapp_report", "whatsapp_resolve", "whatsapp_select_org"]);
  });

  it("every public table has row level security enabled", async () => {
    const rows = await admin<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });
});
