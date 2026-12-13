"use client";
import { useState } from "react";

type Mode = "template" | "menu" | "text";

export default function SendPanel() {
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<Mode>("template");
  const [template, setTemplate] = useState("hello_world");
  const [text, setText] = useState("Hi! 👋");
  const [firstName, setFirstName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          mode,
          template,
          lang: template === "hello_world" ? "en_US" : "en",
          bodyParams: template === "alumni_network_welcome" ? [firstName || "there"] : undefined,
          headerImage: template === "alumni_network_welcome" ? "/img/welcome.png" : undefined,
          text,
        }),
      });
      const json = await res.json();
      setResult({ ok: res.ok, msg: res.ok ? "Sent ✓" : JSON.stringify(json.error ?? json.json ?? json, null, 1) });
    } catch (e) {
      setResult({ ok: false, msg: String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Send a WhatsApp message</h2>
      <p className="hint">To start a chat you need an approved template. Free text and the menu only work within 24 h after the person last messaged the bot.</p>

      <label>To (WhatsApp number)</label>
      <input placeholder="98XXXXXXXX or 9198XXXXXXXX" value={to} onChange={(e) => setTo(e.target.value)} />

      <label>What to send</label>
      <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
        <option value="template">Template (starts a conversation)</option>
        <option value="menu">Main menu with 3 buttons (24 h window)</option>
        <option value="text">Plain text (24 h window)</option>
      </select>

      {mode === "template" && (
        <>
          <label>Template</label>
          <select value={template} onChange={(e) => setTemplate(e.target.value)}>
            <option value="hello_world">hello_world (Meta&apos;s sample, works on the test number)</option>
            <option value="alumni_network_welcome">alumni_network_welcome (after Meta approves it)</option>
          </select>
          {template === "alumni_network_welcome" && (
            <>
              <label>Their first name</label>
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Aayush" />
            </>
          )}
        </>
      )}
      {mode === "text" && (
        <>
          <label>Message</label>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        </>
      )}

      <button className="primary" disabled={busy || !to} onClick={send}>
        {busy ? "Sending…" : "Send"}
      </button>
      {result && <div className={`result ${result.ok ? "ok" : "err"}`}>{result.msg}</div>}
    </section>
  );
}
