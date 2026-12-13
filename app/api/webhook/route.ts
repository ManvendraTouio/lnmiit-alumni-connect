/**
 * WhatsApp webhook.
 *  GET  -> Meta's one-time verification handshake (when you paste the Callback URL in the dashboard)
 *  POST -> every incoming message; we run the bot and reply.
 */
import { NextRequest, NextResponse } from "next/server";
import { handle } from "@/lib/bot/engine";
import { markRead, parseWebhook, sendMessages, setRequestBase, verifySignature } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  setRequestBase(req.headers);
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"))) {
    return new NextResponse("Bad signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad JSON", { status: 400 });
  }

  for (const m of parseWebhook(body)) {
    try {
      await markRead(m.messageId);
      const replies = handle(m.msg, { waId: m.from, name: m.name });
      await sendMessages(m.from, replies);
    } catch (e) {
      console.error("[webhook] failed handling message", e);
    }
  }
  // Always 200 quickly, otherwise Meta retries the same message.
  return NextResponse.json({ ok: true });
}
