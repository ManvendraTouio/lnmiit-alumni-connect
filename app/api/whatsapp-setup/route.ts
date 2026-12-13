/**
 * WhatsApp connection check (dashboard card "WhatsApp connection"), behind the site login.
 *  GET  ?waba=<WhatsApp Business Account ID> -> which apps receive this account's webhooks + the sending number
 *  POST { waba }                            -> subscribe this app to the account, so incoming messages reach /api/webhook
 * Uses WHATSAPP_TOKEN on the server; the token is never sent to the browser.
 */
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GRAPH = () => `https://graph.facebook.com/${process.env.GRAPH_API_VERSION || "v25.0"}`;
const auth = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN ?? ""}` });
const DEFAULT_WABA = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "1437807758447964"; // Test WhatsApp Business Account

async function graph(path: string, init?: RequestInit) {
  try {
    const res = await fetch(`${GRAPH()}${path}`, { ...init, headers: { ...auth(), ...(init?.headers ?? {}) } });
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => ({})) };
  } catch (e) {
    return { ok: false, status: 0, json: { error: { message: String(e) } } };
  }
}

const clean = (id: string | null) => (id ?? "").replace(/\D/g, "");

export async function GET(req: NextRequest) {
  const waba = clean(req.nextUrl.searchParams.get("waba")) || DEFAULT_WABA;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID ?? "";
  const [subs, phone, numbers] = await Promise.all([
    graph(`/${waba}/subscribed_apps`),
    phoneId ? graph(`/${phoneId}?fields=display_phone_number,verified_name,quality_rating`) : Promise.resolve(null),
    graph(`/${waba}/phone_numbers?fields=id,display_phone_number,verified_name`),
  ]);
  return NextResponse.json({
    waba,
    sendingNumber: phone?.ok ? phone.json : phone ? { error: phone.json?.error?.message } : { error: "WHATSAPP_PHONE_NUMBER_ID not set" },
    accountNumbers: numbers.ok ? numbers.json?.data ?? [] : { error: numbers.json?.error?.message },
    subscribedApps: subs.ok ? (subs.json?.data ?? []).map((a: any) => a.whatsapp_business_api_data?.name ?? a.name ?? a.id) : { error: subs.json?.error?.message },
  });
}

export async function POST(req: NextRequest) {
  const { waba: raw } = (await req.json().catch(() => ({}))) as { waba?: string };
  const waba = clean(raw ?? "") || DEFAULT_WABA;
  const r = await graph(`/${waba}/subscribed_apps`, { method: "POST" });
  return NextResponse.json({ waba, ok: r.ok, result: r.json }, { status: r.ok ? 200 : 502 });
}
