import { notFound } from "next/navigation";
/** Sanitises user search text for PostgREST `or=(...ilike...)` filters (no filter-syntax injection). */
export function searchTerm(q: string | undefined | null): string | null {
  const s = (q ?? "").replace(/[,()*:%\\"']/g, " ").trim().slice(0, 80);
  return s.length ? s : null;
}

export function ilikeAny(columns: string[], q: string | undefined | null): string | null {
  const s = searchTerm(q);
  return s ? columns.map((c) => `${c}.ilike.%${s}%`).join(",") : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Detail pages: a malformed id is a missing record, not a database error. */
export async function recordId(params: Promise<{ id: string }>): Promise<string> {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  return id;
}
