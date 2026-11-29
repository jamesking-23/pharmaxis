/** Sanitises user search text for PostgREST `or=(...ilike...)` filters (no filter-syntax injection). */
export function searchTerm(q: string | undefined | null): string | null {
  const s = (q ?? "").replace(/[,()*:%\\"']/g, " ").trim().slice(0, 80);
  return s.length ? s : null;
}

export function ilikeAny(columns: string[], q: string | undefined | null): string | null {
  const s = searchTerm(q);
  return s ? columns.map((c) => `${c}.ilike.%${s}%`).join(",") : null;
}
