"use client";
import { useEffect, useRef, useState } from "react";
import type { Incoming, Outgoing } from "@/lib/bot/types";

type Line = { from: "me"; text: string } | { from: "bot"; msg: Outgoing };
type ListMsg = Extract<Outgoing, { kind: "list" }>;

export default function SimulatorPage() {
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [name, setName] = useState("Manvendra");
  const [sheet, setSheet] = useState<ListMsg | null>(null);
  const [lastJson, setLastJson] = useState<unknown>(null);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  async function send(msg: Incoming, shown: string) {
    setSheet(null);
    setLines((l) => [...l, { from: "me", text: shown }]);
    const res = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msg, name, waId: "919800000000" }),
    });
    const json = await res.json();
    setLastJson(json.whatsappPayloads);
    for (const r of json.replies as Outgoing[]) {
      await new Promise((ok) => setTimeout(ok, 350));
      setLines((l) => [...l, { from: "bot", msg: r }]);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    send({ kind: "text", text: input }, input);
    setInput("");
  }

  return (
    <>
      <h1>WhatsApp simulator</h1>
      <p className="sub">Runs the exact same bot as the live WhatsApp number, without Meta. Type “Hi” to start.</p>
      <div className="sim-wrap">
        <div className="phone" style={{ position: "relative" }}>
          <div className="wa-top">
            <div className="wa-avatar">L</div>
            <div>
              <b>LNMIIT Alumni Office ✓</b>
              <span>Official business account</span>
            </div>
          </div>
          <div className="wa-chat" ref={chatRef}>
            <div className="sysline">Messages are handled by the LNMIIT Alumni Association. Your contact details are never shared without your consent.</div>
            {lines.map((ln, i) =>
              ln.from === "me" ? (
                <div key={i} className="bubble me">{ln.text}</div>
              ) : (
                <BotBubble key={i} m={ln.msg} onReply={(id, title) => send({ kind: "reply", id, title }, title)} onOpenList={setSheet} />
              )
            )}
          </div>
          <form className="wa-input" onSubmit={submit}>
            <input placeholder="Message" value={input} onChange={(e) => setInput(e.target.value)} />
            <button aria-label="Send">➤</button>
          </form>
          {sheet && (
            <div className="sheet">
              <h3>
                {sheet.button}
                <button onClick={() => setSheet(null)} style={{ border: 0, background: "none", cursor: "pointer" }}>✕</button>
              </h3>
              {sheet.sections.map((s) => (
                <div key={s.title}>
                  <div className="sec">{s.title}</div>
                  {s.rows.map((r) => (
                    <button key={r.id} className="row" onClick={() => send({ kind: "reply", id: r.id, title: r.title }, r.title)}>
                      {r.title}
                      {r.description && <small>{r.description}</small>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sim-side">
          <div className="card">
            <h2>Test settings</h2>
            <label>Your WhatsApp profile name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
            <button className="primary" onClick={() => { setLines([]); setLastJson(null); }}>Clear chat</button>
          </div>
          <div className="card" style={{ marginTop: 16 }}>
            <h2>Last reply as WhatsApp API JSON</h2>
            <p className="hint">This is exactly what the server sends to Meta for the live bot.</p>
            <pre className="json">{lastJson ? JSON.stringify(lastJson, null, 2) : "—"}</pre>
          </div>
        </div>
      </div>
    </>
  );
}

function BotBubble({ m, onReply, onOpenList }: { m: Outgoing; onReply: (id: string, title: string) => void; onOpenList: (l: ListMsg) => void }) {
  if (m.kind === "text") return <div className="bubble">{fmt(m.text)}</div>;
  if (m.kind === "image")
    return (
      <div className="bubble">
        <img src={m.image} alt="" />
        {m.caption && fmt(m.caption)}
      </div>
    );
  if (m.kind === "cta")
    return (
      <div className="bubble">
        {m.header && <div className="head">{m.header}</div>}
        {fmt(m.body)}
        {m.footer && <div className="foot">{m.footer}</div>}
        <div className="wa-btns">
          <a href={m.button.url} target="_blank" rel="noreferrer" className="wa-link">↗ {m.button.title}</a>
        </div>
      </div>
    );
  if (m.kind === "buttons")
    return (
      <div className="bubble">
        {m.headerImage && <img src={m.headerImage} alt="" />}
        {fmt(m.body)}
        {m.footer && <div className="foot">{m.footer}</div>}
        <div className="wa-btns">
          {m.buttons.map((b) => (
            <button key={b.id} onClick={() => onReply(b.id, b.title)}>{b.title}</button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="bubble">
      {m.header && <div className="head">{m.header}</div>}
      {fmt(m.body)}
      {m.footer && <div className="foot">{m.footer}</div>}
      <div className="wa-btns">
        <button onClick={() => onOpenList(m)}>☰ {m.button}</button>
      </div>
    </div>
  );
}

/** WhatsApp-style *bold* formatting. */
function fmt(s: string) {
  return s.split(/(\*[^*\n]+\*)/g).map((part, i) =>
    part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <b key={i}>{part.slice(1, -1)}</b> : <span key={i}>{part}</span>
  );
}
