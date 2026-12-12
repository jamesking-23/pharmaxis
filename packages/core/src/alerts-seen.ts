/**
 * "Clear notifications" for the bell. Operational alerts are live counts (expired stock,
 * low stock…) that only go away when the stock is dealt with, so clearing records the counts
 * the person has seen; the badge then counts only alerts that are new or have grown since.
 */
export type SeenAlerts = Record<string, number>;

export function alertsSeenKey(orgId: string, branchId: string | null) {
  return `px.alertsSeen:${orgId}|${branchId ?? "all"}`;
}

/** Alerts still needing attention: count above zero and higher than when last cleared. */
export function unclearedAlerts<T extends { key: string; count: number }>(alerts: T[], seen: SeenAlerts | null | undefined): T[] {
  return alerts.filter((a) => a.count > 0 && a.count > (seen?.[a.key] ?? 0));
}

/** What to save when the person clears: every current count. */
export function clearAlerts(alerts: { key: string; count: number }[]): SeenAlerts {
  return Object.fromEntries(alerts.filter((a) => a.count > 0).map((a) => [a.key, a.count]));
}

export function parseSeenAlerts(raw: string | null | undefined): SeenAlerts {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object") return {};
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, n]) => typeof n === "number" && Number.isFinite(n))) as SeenAlerts;
  } catch {
    return {};
  }
}
