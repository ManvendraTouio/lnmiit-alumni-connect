/** What a user sent us (normalised from WhatsApp webhook or the simulator). */
export type Incoming =
  | { kind: "text"; text: string }
  | { kind: "reply"; id: string; title?: string }; // button tap or list-row pick

/** What the bot wants to send. Channel-neutral: converted to WhatsApp JSON in lib/whatsapp.ts. */
export type Outgoing =
  | { kind: "text"; text: string }
  | {
      kind: "buttons"; // max 3 buttons, title <= 20 chars
      body: string;
      headerImage?: string; // path under /public, e.g. /img/welcome.png
      footer?: string;
      buttons: { id: string; title: string }[];
    }
  | {
      kind: "list"; // max 10 rows, row title <= 24 chars, description <= 72
      body: string;
      header?: string;
      footer?: string;
      button: string; // <= 20 chars
      sections: { title: string; rows: { id: string; title: string; description?: string }[] }[];
    }
  | { kind: "image"; image: string; caption?: string }
  | {
      kind: "cta"; // one URL button (e.g. tap-to-chat on WhatsApp). Button title <= 20 chars
      body: string;
      header?: string;
      footer?: string;
      button: { title: string; url: string };
    };

export type Ctx = { waId: string; name?: string };
