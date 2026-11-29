import { expect, type Page } from "@playwright/test";
import pg from "pg";

export const PASSWORD = "DemoPass2026!";
export const OWNER = "owner@demo.pharmaxis.local";
export const CASHIER = "cashier@demo.pharmaxis.local";

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(/\/(dashboard|pos|onboarding)/);
}

export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/hydrat|caret-color|Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/i.test(m.text())) errors.push(m.text());
  });
  return errors;
}

export async function expectHealthy(page: Page) {
  await expect(page.locator("text=Application error")).toHaveCount(0);
  await expect(page.locator("text=This page couldn’t load")).toHaveCount(0);
  await expect(page.locator("text=Internal Server Error")).toHaveCount(0);
}

export async function db<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await c.connect();
  try {
    return (await c.query(sql, params)).rows as T[];
  } finally {
    await c.end();
  }
}

/** Fails if the production server logged any Data API errors (set E2E_SERVER_LOG to its log file). */
export async function expectNoServerDbErrors() {
  const file = process.env.E2E_SERVER_LOG;
  if (!file) return;
  const { readFileSync } = await import("node:fs");
  const lines = readFileSync(file, "utf8").split("\n").filter((l) => l.includes("[pharmaxis:db-error]"));
  if (lines.length) throw new Error(`Server logged Data API errors:\n${lines.slice(0, 20).join("\n")}`);
}
