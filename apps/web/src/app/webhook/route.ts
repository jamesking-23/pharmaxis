import { after, NextResponse, type NextRequest } from "next/server";
import { handleIncoming, type WaIncoming } from "@/lib/whatsapp/bot";
import { waConfig } from "@/lib/whatsapp/graph";
import { verifyMetaSignature } from "@/lib/whatsapp/signature";

export const dynamic = "force-dynamic";

/** Meta webhook verification handshake. */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const { verifyToken } = waConfig();
  if (p.get("hub.mode") === "subscribe" && verifyToken && p.get("hub.verify_token") === verifyToken) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Incoming messages and button taps. Signature checked on the raw body; work runs after the 200 reply. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), waConfig().appSecret)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }
  let payload: { entry?: { changes?: { value?: { messages?: WaIncoming[] } }[] }[] };
  try { payload = JSON.parse(raw); } catch { return new NextResponse("OK", { status: 200 }); }
  const messages = (payload.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? []));
  if (messages.length) {
    after(async () => {
      for (const m of messages) {
        try { await handleIncoming(m); } catch (e) { console.error("[whatsapp] message failed", (e as Error).message); }
      }
    });
  }
  return new NextResponse("OK", { status: 200 });
}
