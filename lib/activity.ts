/**
 * Recent webhook activity, for the dashboard's "Webhook activity" panel.
 * In memory (last 30 events per server instance) and in the server logs. No secrets are stored.
 */
export type WebhookEvent = {
  at: string;
  result: "bad-signature" | "bad-json" | "no-messages" | "handled" | "error";
  detail: string;
  sends?: { ok: boolean; status: number; error?: string }[];
};

const g = globalThis as unknown as { __webhookEvents?: WebhookEvent[] };
g.__webhookEvents ??= [];

export function recordWebhook(e: Omit<WebhookEvent, "at">) {
  const ev = { at: new Date().toISOString(), ...e };
  g.__webhookEvents!.unshift(ev);
  g.__webhookEvents!.splice(30);
  console.log("[webhook]", JSON.stringify(ev));
}

export function listWebhookEvents(): WebhookEvent[] {
  return g.__webhookEvents!;
}
