/**
 * The bot. Pure logic: (incoming message) -> (messages to send).
 * Used by BOTH the real WhatsApp webhook and the simulator, so what you test
 * in the simulator is exactly what users get.
 *
 * No session state: every button / list row carries its own id
 * (e.g. "f:city:Jaipur:2" = founders in Jaipur, page 2), which suits serverless hosting.
 *
 * Wording follows the "LNMIIT Alumni Network on WhatsApp" design prototype.
 */
import {
  findFounders,
  getAlumnus,
  getAssociation,
  getChapter,
  getContact,
  listChapters,
  listCities,
  listSectors,
  listStudentReps,
  logIntroRequest,
  type Alumnus,
  type Person,
} from "@/lib/db";
import { classify } from "./classify";
import type { Ctx, Incoming, Outgoing } from "./types";

const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const GREETINGS = /^(hi+|hello|hey+|hii+|namaste|start|menu|home|hola)\b/i;
const MENU_BTN = { id: "menu", title: "Main menu" };
const PAGE = 9; // 9 people + 1 "More" row = WhatsApp's 10-row list limit
const FOOTER = "Type menu anytime · help for a person";

/** wa.me link that opens a chat with `phone`, with the first message already typed in. */
export function waLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
const prettyPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.startsWith("91") && d.length === 12 ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`;
};
const firstName = (n: string) => n.split(" ")[0];

/** One tap-to-chat card per person. People without a number are listed in a closing text instead. */
function contactCards(people: Person[], opening: (p: Person) => string, footer?: string): Outgoing[] {
  const withPhone = people.filter((p) => p.phone);
  const without = people.filter((p) => !p.phone);
  const cards: Outgoing[] = withPhone.map((p, i) => ({
    kind: "cta",
    body: `*${p.name}*${p.batch ? ` · ${p.batch}` : ""}\n${p.role}\n📞 ${prettyPhone(p.phone!)}`,
    ...(i === withPhone.length - 1 && !without.length && footer ? { footer } : {}),
    button: { title: "Chat on WhatsApp", url: waLink(p.phone!, opening(p)) },
  }));
  if (without.length)
    cards.push({
      kind: "buttons",
      body: without.map((p) => `*${p.name}* — ${p.role}${p.batch ? ` (${p.batch})` : ""}`).join("\n") + "\n\nReach them through any committee member above.",
      buttons: [MENU_BTN],
    });
  return cards;
}

export function mainMenu(ctx: Ctx): Outgoing {
  const first = ctx.name ? firstName(ctx.name) : "";
  const n = findFounders({}).length;
  return {
    kind: "list",
    header: "LNMIIT Alumni Network",
    body: `Hi${first ? " " + first : ""} 👋 Welcome to the *LNMIIT Alumni Network* on WhatsApp.\n\nWho would you like to connect with today?`,
    footer: FOOTER,
    button: "See options",
    sections: [
      {
        title: "Connect",
        rows: [
          { id: "m:reps", title: "Club Coordinators", description: "Student coordinators on campus — chat directly" },
          { id: "m:assoc", title: "Alumni Association (LAA)", description: "President, Secretary and committee — chat directly" },
          { id: "m:founders", title: "Founder Network", description: `${n} alumni founders — ask for an introduction` },
          { id: "m:chapters", title: "Alumni Chapters", description: "Join your city's alumni group" },
        ],
      },
      { title: "Help", rows: [{ id: "help", title: "Talk to a person", description: "Leave a request for the Alumni Office" }] },
    ],
  };
}

export function handle(msg: Incoming, ctx: Ctx): Outgoing[] {
  if (msg.kind === "text") {
    const t = msg.text.trim();
    if (GREETINGS.test(t)) return [mainMenu(ctx)];
    if (/^list me\b/i.test(t)) return handle({ kind: "reply", id: "optin:yes" }, ctx);
    if (/^(help|human|person|agent)$/i.test(t)) return handle({ kind: "reply", id: "help" }, ctx);
    if (/^stop\b/i.test(t))
      return [{ kind: "text", text: "Understood — you won't get updates from us. Send *hi* anytime if you change your mind." }];

    // A short message is probably a founder search ("fintech", "Jaipur", a company name)
    const words = t.split(/\s+/).filter(Boolean);
    if (t.length >= 3 && words.length <= 3 && !t.includes("?")) {
      const hits = findFounders({ text: t });
      if (hits.length) return [foundersList(hits, `“${cut(t, 24)}”`, `f:q:${cut(t, 40)}`, 1)];
    }
    // Anything else is a request for the Alumni Office: log it as a ticket with a category
    if (words.length >= 3 || t.includes("?")) return [ticketReply(t, ctx)];
    return [
      {
        kind: "buttons",
        body: `I couldn't find anything for “${cut(t, 40)}”. Pick an option, or write your question in a sentence and I'll pass it to the Alumni Office.`,
        buttons: [MENU_BTN, { id: "help", title: "Talk to a person" }],
      },
    ];
  }

  // Template quick-reply buttons arrive with their button text as payload.
  const byTitle: Record<string, string> = {
    "student reps": "m:reps",
    "club coordinators": "m:reps",
    "alumni association": "m:assoc",
    "founder network": "m:founders",
    "alumni chapters": "m:chapters",
    "main menu": "menu",
    "yes, list me": "optin:yes",
    "not now": "optin:no",
  };
  const id = byTitle[msg.id.toLowerCase()] ?? msg.id;
  if (id === "menu") return [mainMenu(ctx)];

  // ---------- Founder opt-in replies (from the founder_network_optin template) ----------
  if (id === "optin:yes" || id === "optin:no") {
    console.log("[founder-optin]", JSON.stringify({ waId: ctx.waId, name: ctx.name, answer: id, at: new Date().toISOString() }));
    return [
      {
        kind: "buttons",
        body:
          id === "optin:yes"
            ? "Thank you! You're now listed in the LNMIIT Founder Network. We'll always ask you before sharing your details with anyone."
            : "No problem — you won't be listed. You can change your mind anytime by replying *list me*.",
        buttons: [MENU_BTN],
      },
    ];
  }

  // ---------- A person ----------
  if (id === "help") {
    const r = logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType: "help", targetId: "office", targetName: "Alumni Office", category: "General" });
    return [
      {
        kind: "buttons",
        body: `I've let the *Alumni Office* know. A person will reply here, usually within 1 working day.\n\nTo speed things up, send your question as a message now.\nRef *${r.id}*`,
        buttons: [MENU_BTN],
      },
    ];
  }

  // ---------- Club coordinators: tap-to-chat ----------
  if (id === "m:reps") {
    return contactCards(
      listStudentReps(),
      (p) => `Hi ${firstName(p.name)}, I'm reaching out to you regarding the LNMIIT Alumni Network.`,
      FOOTER
    );
  }

  // ---------- LAA committee: tap-to-chat ----------
  if (id === "m:assoc") {
    const a = getAssociation();
    return contactCards(
      a.officeBearers,
      (p) => `Hi ${firstName(p.name)}, I am reaching out to you regarding the alumni association.`,
      FOOTER
    );
  }

  // ---------- Alumni chapters ----------
  if (id === "m:chapters") {
    const chapters = listChapters();
    if (!chapters.length) return [{ kind: "buttons", body: "Chapters are being set up. Tap *Talk to a person* and tell us your city.", buttons: [{ id: "help", title: "Talk to a person" }, MENU_BTN] }];
    const regions = [...new Set(chapters.map((c) => c.region))];
    return [
      {
        kind: "list",
        header: "Alumni Chapters",
        body: "Pick your chapter. Chapter groups are for verified LNMIIT alumni, so a coordinator adds you.",
        button: "Choose chapter",
        footer: FOOTER,
        sections: regions.map((r) => ({
          title: cut(r, 24),
          rows: chapters.filter((c) => c.region === r).slice(0, 10).map((c) => ({ id: `ch:${c.id}`, title: cut(c.name, 24) })),
        })),
      },
    ];
  }
  if (id.startsWith("ch:")) {
    const c = getChapter(id.slice(3));
    if (!c) return [mainMenu(ctx)];
    const me = ctx.name ? ` I'm ${ctx.name},` : " I'm";
    logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType: "chapter", targetId: c.id, targetName: `${c.name} chapter`, category: "Chapters & groups" });
    if (c.joinMode === "open" && c.inviteLink)
      return [{ kind: "cta", body: `*${c.name} chapter*\nTap below to join the group. Please introduce yourself with your name, batch and branch.`, footer: FOOTER, button: { title: "Join the group", url: c.inviteLink } }];
    const coord = getContact(c.coordinatorId);
    if (!coord?.phone) return [handle({ kind: "reply", id: "help" }, ctx)[0]];
    return [
      {
        kind: "cta",
        body: `*${c.name} chapter*\nChapter groups are only for LNMIIT alumni. Message *${coord.name}* (${coord.role}) — they'll check your details and add you to the group.\n\nThe message is ready to send: just add your batch and branch.`,
        footer: FOOTER,
        button: {
          title: `Message ${cut(firstName(coord.name), 12)}`,
          url: waLink(coord.phone, `Hi ${firstName(coord.name)},${me} an LNMIIT alum (batch: ___, branch: ___). I'd like to join the ${c.name} chapter group.`),
        },
      },
    ];
  }

  // ---------- Founder network ----------
  if (id === "m:founders") {
    const n = findFounders({}).length;
    return [
      {
        kind: "buttons",
        headerImage: "/img/founders.png",
        body: `*${n} LNMIIT alumni* have founded companies. How would you like to find them?\n\nYou can also just type a company, a city or a word like *fintech*.`,
        footer: FOOTER,
        buttons: [{ id: "f:cities", title: "By city" }, { id: "f:sectors", title: "By sector" }, MENU_BTN],
      },
    ];
  }
  if (id === "f:cities") {
    return [
      {
        kind: "list",
        header: "Founders by city",
        body: "Where should they be based?",
        button: "Choose a city",
        sections: [{ title: "Cities", rows: listCities().slice(0, 10).map((c) => ({ id: `f:city:${c.city}:1`, title: cut(c.city, 24), description: `${c.count} founders` })) }],
      },
    ];
  }
  if (id === "f:sectors") {
    return [
      {
        kind: "list",
        header: "Founders by sector",
        body: "Sectors are grouped from LinkedIn profiles, so a few may be off. Pick one:",
        button: "Choose a sector",
        sections: [{ title: "Sectors", rows: listSectors().slice(0, 10).map((s) => ({ id: `f:sector:${s.sector}:1`, title: cut(s.sector, 24), description: `${s.count} founders` })) }],
      },
    ];
  }
  const paged = id.match(/^f:(city|sector|q):(.+):(\d+)$/);
  if (paged) {
    const [, kind, value, page] = paged;
    const list = kind === "city" ? findFounders({ city: value }) : kind === "sector" ? findFounders({ sector: value }) : findFounders({ text: value });
    return [foundersList(list, kind === "q" ? `“${value}”` : value, `f:${kind}:${value}`, Number(page))];
  }
  if (id.startsWith("f:open:")) {
    const f = getAlumnus(id.slice("f:open:".length));
    if (!f) return [mainMenu(ctx)];
    return [founderCard(f)];
  }

  // ---------- Founder intro requests (founders' contact details are never shared without consent) ----------
  if (id.startsWith("intro:")) {
    const [, type, targetId] = id.split(":");
    if (type === "assoc") return handle({ kind: "reply", id: "m:assoc" }, ctx);
    const targetName = getAlumnus(targetId)?.name ?? "the founder";
    const r = logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType: "founder", targetId, targetName, category: "Startups & founders" });
    return [
      {
        kind: "buttons",
        body: `I've asked *${targetName}* privately whether they'd like to connect. I'll only share contact details if they agree — usually within 3 days.\nRef *${r.id}*`,
        buttons: [MENU_BTN],
      },
    ];
  }

  return [mainMenu(ctx)];
}

/** Free text that isn't a menu choice or a search: log it as a categorised ticket for the Alumni Office. */
function ticketReply(text: string, ctx: Ctx): Outgoing {
  const category = classify(text);
  const r = logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType: "help", targetId: "office", targetName: "Alumni Office", category, text: cut(text, 1000) });
  return {
    kind: "buttons",
    body: `Thanks — I've logged this for the *Alumni Office* under *${category}*. A person will reply here, usually within 1 working day.\nRef *${r.id}*`,
    buttons: [MENU_BTN],
  };
}

function founderCard(f: Alumnus): Outgoing {
  const lines = [
    `*${f.name}*${f.batch ? ` · ${f.batch}` : ""}`,
    `${f.current ? "" : "Past: "}${f.role}${f.company ? ` at *${f.company}*` : ""}`,
    [f.sector !== "Other" ? f.sector : "", f.city].filter(Boolean).join(" · "),
  ];
  const about = f.oneLiner || f.headline;
  if (about) lines.push("", cut(about, 300));
  return {
    kind: "buttons",
    body: lines.filter((l, i) => l || i > 2).join("\n"),
    buttons: [{ id: `intro:founder:${f.id}`, title: "Request intro" }, { id: "m:founders", title: "More founders" }, MENU_BTN],
  };
}

function foundersList(founders: Alumnus[], label: string, baseId: string, page: number): Outgoing {
  if (!founders.length)
    return { kind: "buttons", body: `No founders found for ${label} yet.`, buttons: [{ id: "m:founders", title: "Founder Network" }, MENU_BTN] };
  const start = (page - 1) * PAGE;
  const slice = founders.slice(start, start + PAGE);
  const hasMore = founders.length > start + PAGE;
  const rows = slice.map((f) => ({
    id: `f:open:${f.id}`,
    title: cut(f.name, 24),
    description: cut([f.company || "Stealth", f.batch, f.city].filter(Boolean).join(" · "), 72),
  }));
  if (hasMore) rows.push({ id: `${baseId}:${page + 1}`, title: "More founders →", description: `${founders.length - start - PAGE} more` });
  return {
    kind: "list",
    header: cut(`Founders · ${label}`, 60),
    body: `${founders.length} founder${founders.length > 1 ? "s" : ""}${page > 1 ? ` (page ${page})` : ""}. Tap one to see more and request an introduction.`,
    button: "See founders",
    footer: FOOTER,
    sections: [{ title: cut(label.replace(/[“”]/g, ""), 24), rows }],
  };
}
