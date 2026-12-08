import type { HelpPlatform, SupportCategory } from "./types";

export interface SupportCategoryInfo {
  id: SupportCategory;
  label: string;
  description: string;
  /** Things to try before reporting, in order. Each is a fact about how PharmAxis works. */
  selfHelp: string[];
}

export const SUPPORT_CATEGORIES: SupportCategoryInfo[] = [
  { id: "error_message", label: "An error message appeared", description: "PharmAxis refused an action and showed a message.",
    selfHelp: [
      "Read the message: most say exactly what is missing — a permission, an open cash session, a verified prescription, a category.",
      "Search the message text in Help: every PharmAxis error message is listed with what to do.",
      "If it mentions permission, ask your pharmacy's owner or administrator to check your role and branch.",
    ] },
  { id: "not_working", label: "Something is not working", description: "A button, page or feature does not do what it should.",
    selfHelp: [
      "Reload the page (web) or close and reopen the screen (Android). Unsaved form entries are kept where possible.",
      "Check you are online: the top bar shows Online or Offline. Back-office tasks need a connection.",
      "Check the pharmacy and branch selected at the top — many pages show only the selected branch.",
    ] },
  { id: "wrong_figures", label: "Figures or stock look wrong", description: "Stock, totals or reports do not match what you expect.",
    selfHelp: [
      "Check the branch and date range selected — reports and stock follow them.",
      "Look for adjustments waiting for approval and goods receipts saved but not posted: neither changes stock until completed.",
      "Open Inventory → Movements for the product: every change to stock is listed there with who made it.",
      "If a terminal was offline, let it reconnect and sync; then check Inventory → Sync conflicts.",
    ] },
  { id: "cannot_find", label: "I can't find a page or button", description: "Something is missing from the menu or a page.",
    selfHelp: [
      "Menu items and buttons you have no permission for are hidden. Ask an owner or administrator to check your role.",
      "Some actions are web only on Android (for example transfers and batch quarantine). See “What you can do on Android”.",
      "Search Help for the task: results include where to find it.",
    ] },
  { id: "slow", label: "It is slow", description: "Pages or the app take a long time to respond.",
    selfHelp: [
      "Check your internet connection. On a weak connection, the till keeps working from the data stored on the terminal.",
      "Close other tabs or apps using the connection, then reload.",
      "If it is slow on one page only, mention which page and roughly how many records it shows.",
    ] },
  { id: "sign_in", label: "Signing in or PIN", description: "Cannot sign in, PIN locked, or the session keeps ending.",
    selfHelp: [
      "Staff logins lock for 15 minutes after five wrong PINs. An administrator can Reset PIN to unlock straight away.",
      "Email users can reset their password from the sign-in page.",
      "PharmAxis signs you out after a period of inactivity to protect the pharmacy's data; sign in again to continue.",
    ] },
  { id: "sync_offline", label: "Offline selling or sync", description: "Sales not syncing, conflicts, or the terminal not working offline.",
    selfHelp: [
      "Only registered terminals sell offline. Check Settings → Devices for the terminal and its last sync.",
      "Reconnect and keep the till open until pending sales reach zero.",
      "Review anything that could not be posted under Inventory → Sync conflicts.",
    ] },
  { id: "printing", label: "Printing receipts or reports", description: "Receipts or reports do not print correctly.",
    selfHelp: [
      "Receipts print through the browser's print dialog: choose the receipt printer, 80 mm paper and margins set to none.",
      "On Android, use Print receipt or Share receipt on the Sale complete screen.",
    ] },
  { id: "android_app", label: "Android app", description: "Installing, updating or using the Android app.",
    selfHelp: [
      "Use Others → Check for updates to install the latest version.",
      "Some tasks are available on the web only; see “What you can do on Android”.",
    ] },
  { id: "how_to", label: "How do I…?", description: "A question about how to do something.",
    selfHelp: ["Search Help or browse the module — most tasks have a step-by-step article, and many have a guided tour."] },
  { id: "account_billing", label: "Account, plan or data", description: "Your PharmAxis account, plan, data export or closing an account.",
    selfHelp: ["Owners can download their data as CSV at any time from Settings → Data export."] },
  { id: "other", label: "Something else", description: "Anything not listed above.", selfHelp: [] },
];

export const supportCategory = (id: string | null | undefined) => SUPPORT_CATEGORIES.find((c) => c.id === id);

export const SUPPORT_STATUS_LABELS: Record<string, { label: string; tone: "info" | "warning" | "success" | "neutral" | "brand" }> = {
  open: { label: "Open", tone: "info" },
  in_progress: { label: "Being looked at", tone: "brand" },
  waiting_on_customer: { label: "Waiting for you", tone: "warning" },
  resolved: { label: "Resolved", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};

export const SUPPORT_LIMITS = {
  maxAttachments: 3,
  maxAttachmentBytes: 5 * 1024 * 1024,
  attachmentTypes: ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"],
  subject: 140,
  description: 4000,
  detail: 1000,
} as const;

// ───────────────────────────────────────── diagnostics (no personal or pharmacy data)
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Page path without query string, fragments or record identifiers: "/customers/3f2c…" → "/customers/:id". */
export function sanitizeRoute(path: string): string {
  return (path.split(/[?#]/)[0] ?? "/").replace(UUID, ":id").replace(/\/\d{3,}(?=\/|$)/g, "/:n").replace(/\/\(tabs\)/, "").slice(0, 200) || "/";
}

/** Removes things that could identify a person or unlock an account from free text (error messages, user agents). */
export function redactText(s: string): string {
  return s
    .replace(/eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/g, "[token]")
    .replace(/\b(?:sb_|sk_|pk_|re_)[A-Za-z0-9_]{12,}\b/g, "[key]")
    .replace(/\b(bearer|token|apikey|api_key|password|passwd|pin|secret)\b\s*[:=]?\s*\S+/gi, "$1 [redacted]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(UUID, "[id]")
    .replace(/(?:\+?\d[\s-]?){9,}/g, "[number]")
    .slice(0, 300);
}

export interface SupportDiagnostics {
  platform: HelpPlatform;
  app_version: string;
  build?: string;
  route: string;
  module?: string;
  page_title?: string;
  user_agent?: string;
  device?: string;
  os?: string;
  viewport?: string;
  language?: string;
  timezone?: string;
  online?: boolean;
  client_time: string;
  recent_errors: string[];
}

/** Human-readable lines for the review step, so people see exactly what is sent. */
export function describeDiagnostics(d: Partial<SupportDiagnostics>): [string, string][] {
  const rows: [string, string | undefined][] = [
    ["App", d.platform === "android" ? `Android app ${d.app_version ?? ""}` : `Web app ${d.app_version ?? ""}`],
    ["Build", d.build], ["Page", d.route], ["Module", d.module], ["Page title", d.page_title], ["Device", d.device], ["System", d.os],
    ["Browser", d.user_agent], ["Screen", d.viewport], ["Language", d.language], ["Time zone", d.timezone],
    ["Connection", d.online === undefined ? undefined : d.online ? "Online" : "Offline"], ["Time", d.client_time],
    ["Recent error messages", d.recent_errors?.length ? d.recent_errors.join(" | ") : "None"],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]?.trim());
}

/** Keeps the last few error messages shown to the user (already redacted). */
export function rememberError(list: string[], message: string, max = 5): string[] {
  const m = redactText(message.trim());
  if (!m) return list;
  return [...list.filter((x) => x !== m), m].slice(-max);
}
