import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "expo-secure-store": fileURLToPath(new URL("./test/secure-store-mock.ts", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"] },
});
