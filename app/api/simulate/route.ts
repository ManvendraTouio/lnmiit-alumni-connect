/** Simulator endpoint: same bot engine, but returns the replies instead of sending them. */
import { NextRequest, NextResponse } from "next/server";
import { handle } from "@/lib/bot/engine";
import { toPayload } from "@/lib/whatsapp";
import type { Incoming } from "@/lib/bot/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { msg, name, waId } = (await req.json()) as { msg: Incoming; name?: string; waId?: string };
  const ctx = { waId: waId || "simulator", name };
  const replies = handle(msg, ctx);
  // Also return the exact JSON WhatsApp would receive, handy for debugging.
  return NextResponse.json({ replies, whatsappPayloads: replies.map((r) => toPayload(ctx.waId, r)) });
}
