/**
 * WhatsApp webhook.
 *  GET  -> Meta's one-time verification handshake (when you paste the Callback URL in the dashboard)
 *  POST -> every incoming message; we run the bot and reply.
 */
import { NextRequest, NextResponse } from "next/server";
import { handle } from "@/lib/bot/engine";
import { markRead, parseWebhook, sendMessages, setRequestBase, verifySignature } from "@/lib/whatsapp";
import { recordWebhook } from "@/lib/activity";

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
    recordWebhook({
      result: "bad-signature",
      detail: "Meta's signature didn't match WHATSAPP_APP_SECRET. Copy the App secret again from the app 'final' → App settings → Basic, update it in Amplify and redeploy.",
    });
    return new NextResponse("Bad signature", { status: 401 });
  }
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    recordWebhook({ result: "bad-json", detail: "Body was not JSON" });
    return new NextResponse("Bad JSON", { status: 400 });
  }

  const inbound = parseWebhook(body);
  if (!inbound.length) {
    const fields = (body?.entry ?? []).flatMap((e: any) => (e.changes ?? []).map((c: any) => c.field)).join(", ");
    const statuses = (body?.entry ?? []).flatMap((e: any) => (e.changes ?? []).flatMap((c: any) => c.value?.statuses ?? []));
    const errs = statuses.flatMap((s: any) => (s.errors ?? []).map((er: any) => `${s.status}: ${er.code} ${er.title ?? er.message ?? ""}`));
    recordWebhook({
      result: "no-messages",
      detail: `field: ${fields || "?"}${statuses.length ? ` · statuses: ${statuses.map((s: any) => s.status).join(", ")}` : ""}${errs.length ? ` · ${errs.join("; ")}` : ""}`,
    });
    return NextResponse.json({ ok: true });
  }

  for (const m of inbound) {
    try {
      await markRead(m.messageId);
      const replies = handle(m.msg, { waId: m.from, name: m.name });
      const results = await sendMessages(m.from, replies);
      recordWebhook({
        result: "handled",
        detail: `from ${m.from} · ${m.msg.kind === "text" ? `text “${m.msg.text.slice(0, 40)}”` : `tapped “${m.msg.title ?? m.msg.id}”`} → ${replies.length} repl${replies.length === 1 ? "y" : "ies"}`,
        sends: results.map((r: any) => ({ ok: r.ok, status: r.status, error: r.ok ? undefined : r.json?.error?.message ?? JSON.stringify(r.json).slice(0, 200) })),
      });
    } catch (e) {
      recordWebhook({ result: "error", detail: String(e).slice(0, 300) });
    }
  }
  // Always 200 quickly, otherwise Meta retries the same message.
  return NextResponse.json({ ok: true });
}
