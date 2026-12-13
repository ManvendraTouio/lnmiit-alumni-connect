"use client";
import { useState } from "react";

type Ev = { at: string; result: string; detail: string; sends?: { ok: boolean; status: number; error?: string }[] };

export default function WebhookPanel() {
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [err, setErr] = useState("");

  async function load() {
    setErr("");
    const res = await fetch("/api/send", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) return setErr(json.error ?? "Failed");
    setEvents(json.webhook ?? []);
  }

  return (
    <section className="card">
      <h2>Webhook activity</h2>
      <p className="hint">What Meta sent to the bot and whether the replies went out. Newest first, last 30 (resets when the server restarts).</p>
      <button className="primary" onClick={load}>Refresh</button>
      {err && <div className="result err">{err}</div>}
      {events && (
        <ul className="list" style={{ marginTop: 12 }}>
          {events.length === 0 && <li className="meta">Nothing received yet. Send “Hi” to the bot, then refresh.</li>}
          {events.map((e, i) => (
            <li key={i} style={{ display: "block" }}>
              <div>
                <span className="pill" style={{ background: e.result === "handled" && (e.sends ?? []).every((s) => s.ok) ? "#e8f7ee" : e.result === "no-messages" ? "#f4f2ed" : "#fdecec" }}>{e.result}</span>{" "}
                <span className="meta">{new Date(e.at).toLocaleTimeString()}</span>
              </div>
              <div style={{ fontSize: 14, marginTop: 4 }}>{e.detail}</div>
              {e.sends?.filter((s) => !s.ok).map((s, j) => (
                <div key={j} className="result err">Reply failed ({s.status}): {s.error}</div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
