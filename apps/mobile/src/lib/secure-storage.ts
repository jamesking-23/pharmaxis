import * as SecureStore from "expo-secure-store";

/**
 * Supabase auth storage backed by the Android Keystore (expo-secure-store).
 * Session JSON can exceed what some keystores accept in one value, so it is chunked.
 */
const CHUNK = 1800;
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safe(key);
    const n = await SecureStore.getItemAsync(`${k}.n`);
    if (!n) return SecureStore.getItemAsync(k);
    const parts: string[] = [];
    for (let i = 0; i < Number(n); i++) parts.push((await SecureStore.getItemAsync(`${k}.${i}`)) ?? "");
    return parts.join("");
  },
  async setItem(key: string, value: string): Promise<void> {
    const k = safe(key);
    await this.removeItem(key);
    const chunks = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < chunks; i++) await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${k}.n`, String(chunks));
  },
  async removeItem(key: string): Promise<void> {
    const k = safe(key);
    const n = Number((await SecureStore.getItemAsync(`${k}.n`)) ?? 0);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(`${k}.n`);
    await SecureStore.deleteItemAsync(k);
  },
};
