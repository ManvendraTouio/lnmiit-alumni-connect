"use client";
import { useState } from "react";

type Intro = { id: string; at: string; fromWaId: string; fromName?: string; targetType: string; targetName: string; status: string; category?: string; text?: string };

export default function IntroPanel() {
  const [intros, setIntros] = useState<Intro[] | null>(null);
  const [err, setErr] = useState("");

  async function load() {
    setErr("");
    const res = await fetch("/api/send");
    const json = await res.json();
    if (!res.ok) return setErr(json.error ?? "Failed");
    setIntros(json.intros);
  }

  return (
    <section className="card">
      <h2>Request register</h2>
      <p className="hint">Tickets from WhatsApp: intro requests, chapter joins and anything people type, sorted into categories. Newest first. Kept in memory for now (and in the server logs); moves to DynamoDB next.</p>
      <button className="primary" onClick={load}>Load requests</button>
      {err && <div className="result err">{err}</div>}
      {intros && (
        <ul className="list" style={{ marginTop: 12 }}>
          {intros.length === 0 && <li className="meta">No requests yet.</li>}
          {intros.map((i) => (
            <li key={i.id} style={{ display: "block" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span>
                  <span className="pill">{i.id}</span> {i.fromName ?? i.fromWaId} → <b>{i.targetName}</b>
                </span>
                <span className="meta">{new Date(i.at).toLocaleString()}</span>
              </div>
              <div className="meta">
                {i.category ?? i.targetType} · +{i.fromWaId}
                {i.text && <> · “{i.text.length > 140 ? i.text.slice(0, 139) + "…" : i.text}”</>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
