/**
 * Admin "send a message" endpoint used by the dashboard.
 * Protected by the site login (middleware.ts).
 *
 * WhatsApp rule of thumb:
 *  - To start a conversation you MUST use an approved template (e.g. hello_world).
 *  - Free text / menus only work within 24h after the person last messaged you.
 */
import { NextRequest, NextResponse } from "next/server";
import { mainMenu } from "@/lib/bot/engine";
import { isConfigured, sendMessages, sendTemplate, setRequestBase } from "@/lib/whatsapp";
import { listIntroRequests } from "@/lib/db";
import { listWebhookEvents } from "@/lib/activity";

export const dynamic = "force-dynamic";

const normalise = (n: string) => {
  const d = n.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d; // default to India
};

export async function POST(req: NextRequest) {
  setRequestBase(req.headers);
  if (!isConfigured()) return NextResponse.json({ error: "WhatsApp is not configured yet (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)" }, { status: 400 });

  const b = (await req.json()) as {
    to: string;
    mode: "template" | "menu" | "text";
    template?: string;
    lang?: string;
    headerImage?: string;
    bodyParams?: string[];
    text?: string;
  };
  const to = normalise(b.to ?? "");
  if (to.length < 11) return NextResponse.json({ error: "Enter a full number, e.g. 9198XXXXXXXX" }, { status: 400 });

  let result;
  if (b.mode === "template") {
    result = await sendTemplate(to, b.template || "hello_world", b.lang || "en_US", {
      headerImage: b.headerImage,
      bodyParams: b.bodyParams,
    });
  } else if (b.mode === "menu") {
    [result] = await sendMessages(to, [mainMenu({ waId: to })]);
  } else {
    [result] = await sendMessages(to, [{ kind: "text", text: b.text || "Hi!" }]);
  }
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}

export async function GET() {
  return NextResponse.json({ configured: isConfigured(), intros: listIntroRequests(), webhook: listWebhookEvents() });
}
