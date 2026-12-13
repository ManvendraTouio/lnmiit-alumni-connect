import file from "@/templates/whatsapp-templates.json";

type Tpl = {
  name: string;
  category: string;
  language: string;
  purpose: string;
  header?: { format: string; sample: string };
  body: string;
  body_examples?: string[];
  footer?: string;
  buttons: { type: string; text: string }[];
};

function fill(body: string, ex: string[] = []) {
  return body.replace(/\{\{(\d+)\}\}/g, (_, n) => ex[Number(n) - 1] ?? `{{${n}}}`);
}

export default function TemplatesPage() {
  const tpls = (file as { templates: Tpl[] }).templates;
  return (
    <>
      <h1>WhatsApp templates</h1>
      <p className="sub">
        Drafts for messages that <b>start</b> a conversation (WhatsApp requires an approved template for those). Edit them in chat; they&apos;re only submitted to Meta once you say so.
      </p>
      <div className="grid">
        {tpls.map((t) => (
          <section className="card" key={t.name}>
            <h2>{t.name}</h2>
            <p className="hint">
              <span className="pill">{t.category}</span> <span className="pill">{t.language}</span> — {t.purpose}
            </p>
            <div style={{ background: "var(--wa-bg)", padding: 12, borderRadius: 12 }}>
              <div className="bubble" style={{ maxWidth: "100%" }}>
                {t.header?.format === "IMAGE" && <img src={t.header.sample} alt="" />}
                {fill(t.body, t.body_examples)}
                {t.footer && <div className="foot">{t.footer}</div>}
                <div className="wa-btns">
                  {t.buttons.map((b) => (
                    <button key={b.text} disabled>{b.text}</button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
