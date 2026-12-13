# LNMIIT Alumni Network — WhatsApp bot + admin panels

A Next.js (React) app with the frontend and backend together:

- **WhatsApp bot**: someone sends “Hi” and gets 3 buttons: **Student Reps · Alumni Association · Founder Network**. The Founder Network searches 354 alumni founders by city, sector or keyword and takes intro requests. Contact details are never shared without consent.
- **Simulator** (`/simulator`): the same bot in a WhatsApp-style phone, with no Meta account needed.
- **Dashboard** (`/`): send a WhatsApp message (template, menu or text) and see the request register.
- **Founder directory** (`/alumni`): the internal database the bot reads, with search and filters.
- **Templates** (`/templates`): drafts of the WhatsApp templates that start conversations, with header images.

The whole site is password-protected (user `admin`, password = `ADMIN_KEY`). The only open parts are the webhook, which checks Meta's signature instead, and the header images.

```
app/                  pages + API routes (api/webhook, api/simulate, api/send)
lib/bot/engine.ts     the bot's conversation logic (shared by webhook + simulator)
lib/whatsapp.ts       WhatsApp Cloud API: send, templates, webhook parsing, signature check
lib/db.ts             data layer (JSON today -> DynamoDB later; nothing else changes)
data/alumni.json      354 founders imported from LNMIIT_Entrepreneurs_FINAL.xlsx
data/network.json     student reps + association office bearers (SAMPLE - replace)
scripts/import-alumni.mjs   re-import the sheet (save it as CSV first)
templates/whatsapp-templates.json   template drafts
public/img/           WhatsApp header images
```

## Run it locally (or in Claude Code)

```bash
git clone https://github.com/ManvendraTouio/lnmiit-alumni-connect.git
cd lnmiit-alumni-connect
npm install
npm run dev            # http://localhost:3000  (no ADMIN_KEY locally = no password)
```

To keep building with Claude Code, run `claude` inside this folder. It reads `CLAUDE.md` for the project rules.

## Deploy on AWS Amplify (about 10 minutes)

1. AWS Console → **Amplify** → **Create new app** → **GitHub** → pick `ManvendraTouio/lnmiit-alumni-connect`, branch `main`.
2. Amplify detects Next.js and uses `amplify.yml` from the repo. Keep the defaults.
3. **Environment variables** (App settings → Environment variables). Add these before the first deploy, or redeploy after adding them:
   | Name | Value |
   |---|---|
   | `ADMIN_KEY` | a strong password for the dashboard |
   | `WHATSAPP_TOKEN` | permanent **System User** token (Business Settings → System users → Generate token, with `whatsapp_business_messaging` + `whatsapp_business_management`) |
   | `WHATSAPP_PHONE_NUMBER_ID` | the **Phone number ID** from the app's WhatsApp → API Setup page (not the number itself) |
   | `WHATSAPP_APP_SECRET` | App settings → Basic → App secret |
   | `WHATSAPP_VERIFY_TOKEN` | any random string you make up |
   | `PUBLIC_BASE_URL` | your Amplify URL, e.g. `https://main.d1abc.amplifyapp.com` |
4. Deploy. Every `git push` to `main` redeploys automatically.

## Connect WhatsApp (Meta developer dashboard → app “final”)

1. **WhatsApp → Configuration → Webhook**: Callback URL = `https://<your-amplify-url>/api/webhook`, Verify token = your `WHATSAPP_VERIFY_TOKEN` → **Verify and save**.
2. Under **Webhook fields**, subscribe to **messages**.
3. Test: send **Hi** from your phone to the bot's number. You should get the 3-button menu.
   - **Test number** (+1 555-640-8180): your phone must first be added as a test recipient (API Setup → “To” → Manage phone numbers).
   - **Real number** (+91 87642 32124): works for anyone once the webhook is set and the token belongs to that number's WhatsApp account.

### WhatsApp rules that matter
- A conversation started **by you** needs an **approved template** (`hello_world` works on the test number right away).
- After someone messages the bot, you can reply freely (menus, text) for **24 hours**.
- Buttons: max 3, 20 characters each. Lists: max 10 rows. The bot already stays within these.

## Update the founder list

Open the sheet → save the first tab as CSV → `npm run import:alumni -- path/to/file.csv` → commit → push.
Sectors are **guessed** from LinkedIn text (marked “auto” in the directory). Add a `Sector` column to the sheet to set them yourself, and a `Consent` column (yes/no) once the opt-in round is done.

## Next steps
- Store intro requests and opt-ins in **DynamoDB** (only `lib/db.ts` changes).
- Send the `founder_network_optin` template to founders before a wide launch.
- More journeys from the design prototype (events, hiring, mentoring, campus visits) as more menu rows.
- Mobile app: React Native / Expo, reusing `lib/bot` and `lib/db` via the same API routes.
