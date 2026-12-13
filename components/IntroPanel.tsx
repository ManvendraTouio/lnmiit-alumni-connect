"use client";
import { useState } from "react";

type Intro = { id: string; at: string; fromWaId: string; fromName?: string; targetType: string; targetName: string; status: string };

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
      <p className="hint">Intro, connect and “talk to a person” requests from WhatsApp, newest first. Kept in memory for now (and in the server logs); moves to DynamoDB next.</p>
      <button className="primary" onClick={load}>Load requests</button>
      {err && <div className="result err">{err}</div>}
      {intros && (
        <ul className="list" style={{ marginTop: 12 }}>
          {intros.length === 0 && <li className="meta">No requests yet.</li>}
          {intros.map((i) => (
            <li key={i.id}>
              <span>
                <span className="pill">{i.id}</span> {i.fromName ?? i.fromWaId} → <b>{i.targetName}</b>
              </span>
              <span className="meta">{new Date(i.at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
