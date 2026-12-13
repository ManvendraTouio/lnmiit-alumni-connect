# Project notes for Claude Code

LNMIIT Alumni Network: a WhatsApp bot plus admin panels. Next.js 15 (App Router, TypeScript), hosted on AWS Amplify.

- Bot logic lives only in `lib/bot/engine.ts` and is pure: (Incoming, Ctx) -> Outgoing[]. The webhook (`app/api/webhook`) and the simulator (`app/api/simulate`) both call it. Keep it stateless: encode state in button/list ids.
- WhatsApp limits: reply buttons max 3, title ≤ 20 chars; list rows max 10, row title ≤ 24, description ≤ 72; body ≤ 1024.
- All data access goes through `lib/db.ts`. Don't import `data/*.json` anywhere else.
- Never send founders' phone, email, LinkedIn or the internal `note` to WhatsApp users. Intros go through the alumni office, with consent.
- Secrets come from env vars only (see `.env.example`). Never commit tokens.
- Visual style follows the design prototype: navy #1F2A44, warm off-white #FAF9F6, Source Serif 4 headings, IBM Plex Sans/Mono.
- Before pushing, run `npm run build` and check the flow in `/simulator`.
