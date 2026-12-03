import "server-only";
import { isWaReportKind, normalisePhoneE164, WA_MAIN_MENU, WA_ORG_PREFIX, WA_SWITCH, waMainMenu, waNotRegisteredText, waPharmacyPicker, waReportMessage } from "@pharmaxis/core";
import { claimMessage, fetchReport, resolvePhone, selectOrg } from "./db";
import { markRead, sendInteractive, sendText } from "./graph";
import { SITE_URL } from "@/lib/env";

/** The parts of a Cloud API webhook message the bot uses. */
export interface WaIncoming {
  id: string;
  from: string;
  type: string;
  text?: { body: string };
  interactive?: { type: string; list_reply?: { id: string }; button_reply?: { id: string } };
  button?: { payload?: string; text?: string };
}

/** Which action a message asks for. Free text, media and anything unknown open the main menu. */
export function actionOf(m: WaIncoming): string {
  if (m.type === "interactive") return m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id ?? WA_MAIN_MENU;
  if (m.type === "button") return m.button?.payload || WA_MAIN_MENU; // template quick reply (e.g. "Open Stock Menu")
  return WA_MAIN_MENU;
}

/** Handles one incoming message: identify the pharmacy by number, reply with exactly one message. */
export async function handleIncoming(m: WaIncoming): Promise<void> {
  const phone = normalisePhoneE164(m.from);
  if (!phone || !m.id) return;
  if (!(await claimMessage(m.id, phone))) return; // retried delivery: already handled
  void markRead(m.id).catch(() => undefined);

  const who = await resolvePhone(phone);
  if (who.orgs.length === 0) {
    await sendText(phone, waNotRegisteredText(SITE_URL));
    return;
  }
  const action = actionOf(m);
  if (action.startsWith(WA_ORG_PREFIX)) {
    const orgId = action.slice(WA_ORG_PREFIX.length);
    if (await selectOrg(phone, orgId)) who.current = orgId;
  }
  if (action === WA_SWITCH || !who.current) {
    await sendInteractive(phone, waPharmacyPicker(who.orgs));
    return;
  }
  const org = who.orgs.find((o) => o.id === who.current)!;
  const ctx = { orgName: org.name, currency: org.currency, multiPharmacy: who.orgs.length > 1 };
  if (isWaReportKind(action)) {
    try {
      const data = await fetchReport(phone, org.id, action);
      await sendInteractive(phone, waReportMessage(action, data, ctx));
    } catch {
      await sendInteractive(phone, { type: "button", body: { text: "Sorry, that report couldn't be loaded just now. Please try again." }, action: { buttons: [{ type: "reply", reply: { id: action, title: "Try again" } }, { type: "reply", reply: { id: WA_MAIN_MENU, title: "Main menu" } }] } });
    }
    return;
  }
  await sendInteractive(phone, waMainMenu(ctx));
}
