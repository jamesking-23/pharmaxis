import { NextResponse, type NextRequest } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { sendWhatsappWelcome } from "@/lib/whatsapp/welcome";

export const dynamic = "force-dynamic";

/**
 * POST { pharmacy_id, resend? } — sends the approved welcome template to every opted-in, active WhatsApp number
 * of the pharmacy that hasn't had it yet. Requires a signed-in user with settings.manage (checked in the database).
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { pharmacy_id?: unknown; resend?: unknown };
  if (typeof body.pharmacy_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.pharmacy_id)) {
    return NextResponse.json({ error: "pharmacy_id is required" }, { status: 400 });
  }
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  try {
    return NextResponse.json(await sendWhatsappWelcome(body.pharmacy_id, body.resend === true));
  } catch (e) {
    const message = (e as Error).message;
    const forbidden = /permission/i.test(message);
    return NextResponse.json(
      { error: forbidden ? "You don't have permission to manage this pharmacy's settings." : message },
      { status: forbidden ? 403 : 400 },
    );
  }
}
