const store = new Map<string, string>();
export async function getItemAsync(k: string) { return store.get(k) ?? null; }
export async function setItemAsync(k: string, v: string) { if (v.length > 2048) throw new Error("value too large"); store.set(k, v); }
export async function deleteItemAsync(k: string) { store.delete(k); }
export const __store = store;
