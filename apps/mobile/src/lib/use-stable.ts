import { useMemo } from "react";

/**
 * Keeps the same array/object identity while its contents are unchanged. Screens derive branch
 * scopes like `branches.filter(...)` on every render; used directly as hook dependencies those
 * re-trigger data loading on every render (an endless reload loop).
 */
export function useStable<T>(value: T): T {
  const key = JSON.stringify(value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => value, [key]);
}
