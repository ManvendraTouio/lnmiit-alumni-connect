/**
 * WhatsApp Cloud API glue: turns bot Outgoing messages into Graph API calls,
 * parses webhooks and checks Meta's signature.
 * Server-only: reads secrets from environment variables.
 */
import crypto from "node:crypto";
import type { Incoming, Outgoing } from "@/lib/bot/types";

const env = (k: string) => process.env[k] ?? "";
const GRAPH = () => `https://graph.facebook.com/${env("GRAPH_API_VERSION") || "v25.0"}`;

// Public address of this site, for image links Meta must download.
// PUBLIC_BASE_URL wins; otherwise the routes fill it in from the incoming request (see setRequestBase).
let requestBase = "";
export function setRequestBase(headers: Headers) {
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (host && !/^(localhost|127\.)/.test(host)) requestBase = `https://${host.split(",")[0].trim()}`;
}
function baseUrl() {
  const b = env("PUBLIC_BASE_URL").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  return /^https:\/\//.test(b) ? b : requestBase;
}
const abs = (path: string) => (path.startsWith("http") ? path : `${baseUrl()}${path}`);

export function isConfigured() {
  return Boolean(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
}

/** Convert one bot message into the Cloud API JSON body. */
export function toPayload(to: string, m: Outgoing): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  switch (m.kind) {
    case "text":
      return { ...base, type: "text", text: { body: m.text, preview_url: false } };
    case "image":
      return { ...base, type: "image", image: { link: abs(m.image), caption: m.caption } };
    case "buttons":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "button",
          ...(m.headerImage && baseUrl() ? { header: { type: "image", image: { link: abs(m.headerImage) } } } : {}),
          body: { text: m.body },
          ...(m.footer ? { footer: { text: m.footer } } : {}),
          action: { buttons: m.buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) },
        },
      };
    case "cta":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "cta_url",
          ...(m.header ? { header: { type: "text", text: m.header } } : {}),
          body: { text: m.body },
          ...(m.footer ? { footer: { text: m.footer } } : {}),
          action: { name: "cta_url", parameters: { display_text: m.button.title, url: m.button.url } },
        },
      };
    case "list":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "list",
          ...(m.header ? { header: { type: "text", text: m.header } } : {}),
          body: { text: m.body },
          ...(m.footer ? { footer: { text: m.footer } } : {}),
          action: { button: m.button, sections: m.sections },
        },
      };
  }
}

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; json: any }> {
  let res: Response;
  try {
    res = await fetch(`${GRAPH()}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    });
  } catch (e) {
    console.error("[whatsapp] network error", e);
    return { ok: false, status: 0, json: { error: { message: `Network error reaching Meta: ${String(e)}` } } };
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) console.error("[whatsapp] send failed", res.status, JSON.stringify(json));
  return { ok: res.ok, status: res.status, json };
}

export async function sendMessages(to: string, msgs: Outgoing[]) {
  const results = [];
  for (const m of msgs) results.push(await post(toPayload(to, m))); // in order
  return results;
}

/** Business-initiated message. Needs an APPROVED template (hello_world works on the test number). */
export async function sendTemplate(
  to: string,
  name: string,
  lang = "en_US",
  opts: { headerImage?: string; bodyParams?: string[] } = {}
) {
  const components: unknown[] = [];
  if (opts.headerImage && !baseUrl())
    return { ok: false, status: 400, json: { error: "This template needs a header image, but the site's public address is unknown. Set PUBLIC_BASE_URL (https://…) in Amplify and redeploy." } };
  if (opts.headerImage) components.push({ type: "header", parameters: [{ type: "image", image: { link: abs(opts.headerImage) } }] });
  if (opts.bodyParams?.length) components.push({ type: "body", parameters: opts.bodyParams.map((t) => ({ type: "text", text: t })) });
  return post({
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: { name, language: { code: lang }, ...(components.length ? { components } : {}) },
  });
}

export async function markRead(messageId: string) {
  return post({ messaging_product: "whatsapp", status: "read", message_id: messageId });
}

/** Meta signs every webhook POST with your App Secret. Reject anything that doesn't match. */
export function verifySignature(rawBody: string, header: string | null): boolean {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret) return true; // not configured yet (local dev) — set it in production!
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

export type ParsedInbound = { from: string; name?: string; messageId: string; msg: Incoming };

/** Pull user messages out of a webhook body (ignores delivery/read status events). */
export function parseWebhook(body: any): ParsedInbound[] {
  const out: ParsedInbound[] = [];
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const v = change?.value;
      const names = new Map<string, string>((v?.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
      for (const m of v?.messages ?? []) {
        let msg: Incoming | null = null;
        if (m.type === "text") msg = { kind: "text", text: m.text?.body ?? "" };
        else if (m.type === "interactive" && m.interactive?.type === "button_reply")
          msg = { kind: "reply", id: m.interactive.button_reply.id, title: m.interactive.button_reply.title };
        else if (m.type === "interactive" && m.interactive?.type === "list_reply")
          msg = { kind: "reply", id: m.interactive.list_reply.id, title: m.interactive.list_reply.title };
        else if (m.type === "button") // quick-reply button on a template
          msg = { kind: "reply", id: m.button?.payload ?? "menu", title: m.button?.text };
        else msg = { kind: "text", text: "hi" }; // images, stickers, etc. -> show the menu
        out.push({ from: m.from, name: names.get(m.from), messageId: m.id, msg });
      }
    }
  }
  return out;
}
