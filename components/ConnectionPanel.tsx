"use client";
import { useState } from "react";

export default function ConnectionPanel() {
  const [waba, setWaba] = useState("1437807758447964");
  const [info, setInfo] = useState<any>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/whatsapp-setup?waba=${encodeURIComponent(waba)}`, { cache: "no-store" });
    setInfo(await res.json()); setBusy(false);
  }
  async function connect() {
    setBusy(true); setMsg(null);
    const res = await fetch("/api/whatsapp-setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ waba }) });
    const j = await res.json();
    setMsg({ ok: j.ok, text: j.ok ? "Connected ✓ Incoming WhatsApp messages from this account now go to the bot." : `Failed: ${j.result?.error?.message ?? JSON.stringify(j.result)}` });
    setBusy(false); await check();
  }

  const subs = info?.subscribedApps;
  return (
    <section className="card">
      <h2>WhatsApp connection</h2>
      <p className="hint">Incoming messages only reach the bot if this app is subscribed to the WhatsApp Business Account. Test account: 1437807758447964.</p>
      <label>WhatsApp Business Account ID</label>
      <input value={waba} onChange={(e) => setWaba(e.target.value)} />
      <div style={{ display: "flex", gap: 8 }}>
        <button className="primary" disabled={busy} onClick={check}>Check</button>
        <button className="primary" disabled={busy} onClick={connect}>Connect bot to this account</button>
      </div>
      {msg && <div className={`result ${msg.ok ? "ok" : "err"}`}>{msg.text}</div>}
      {info && (
        <div className="result" style={{ fontSize: 13 }}>
          <div><b>Sending number:</b> {info.sendingNumber?.display_phone_number ? `${info.sendingNumber.display_phone_number} (${info.sendingNumber.verified_name})` : info.sendingNumber?.error}</div>
          <div><b>Numbers in this account:</b> {Array.isArray(info.accountNumbers) ? info.accountNumbers.map((n: any) => n.display_phone_number).join(", ") || "none" : info.accountNumbers?.error}</div>
          <div><b>Apps receiving its messages:</b> {Array.isArray(subs) ? (subs.length ? subs.join(", ") : "none — click Connect") : subs?.error}</div>
        </div>
      )}
    </section>
  );
}
