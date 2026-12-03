# WhatsApp stock bot

Pharmacies check their stock on WhatsApp by **tapping menu options**. There is no AI and no typing: any free text simply
opens the main menu. One central PharmAxis WhatsApp Business number serves every pharmacy; the bot tells pharmacies
apart by the sender's phone number.

## How it works

```
Meta Cloud API ──POST /webhook──▶ Next.js route (apps/web/src/app/webhook/route.ts)
                                   1. verify X-Hub-Signature-256 (HMAC of the raw body, WHATSAPP_APP_SECRET) → 401 if wrong
                                   2. reply 200 at once; the work continues in after()
                                   3. whatsapp_claim_message  → drops retried deliveries (dedupe on message id)
                                   4. whatsapp_resolve        → which pharmacies is this number registered with?
                                   5. whatsapp_report         → the figures (never cost prices)
                                   6. one reply via Graph API v25.0 (list or buttons, always with "Main menu")
```

- **Unknown number:** one polite text asking them to register the number in the web portal.
- **One pharmacy:** selected automatically. **Several pharmacies:** a picker first, and "Switch pharmacy" in the menu.
- **Menu (interactive list, ≤ 10 rows):** Low stock · Expiring in 30 days · Expired in stock · Out of stock · Today's
  summary · Top sellers (7 days) · Sales this week · Recent sales · Pending approvals · Cash sessions.
- **Report replies:** one message, truncated with "…and N more. Full list in the PharmAxis app." when long, with up to
  two related buttons plus **Main menu**.

### Database security

The webhook has no signed-in user. Instead of a service-role key, migration `20261203000018_whatsapp_bot.sql` generates a
random **bot token** inside the database (Vault secret `whatsapp_bot_token`). The four `whatsapp_*` bot functions are
callable with the publishable key, but each refuses to run unless that token is presented, and each only returns data
for pharmacies the sender's number is registered with. A DB test (`catalogue-sync.test.ts`) pins that these four are the
*only* functions the anonymous role can call.

Numbers are added only through `save_whatsapp_number` (needs `settings.manage` and the opt-in tick); clients cannot write
the table directly.

## Code map

| Part | File |
| --- | --- |
| Schema, RPCs, bot token | `supabase/migrations/20261203000018_whatsapp_bot.sql` |
| Menu and report formatting (limits, truncation, buttons) | `packages/core/src/whatsapp.ts` (+ `test/whatsapp.test.ts`) |
| Webhook (GET handshake, POST messages) | `apps/web/src/app/webhook/route.ts` |
| Signature check | `apps/web/src/lib/whatsapp/signature.ts` |
| Routing a tap to a reply | `apps/web/src/lib/whatsapp/bot.ts` |
| Graph API calls (interactive, text, template) | `apps/web/src/lib/whatsapp/graph.ts` |
| Welcome sender | `apps/web/src/lib/whatsapp/welcome.ts`, `POST /api/whatsapp/send-welcome` |
| Admin screen | Settings → WhatsApp (`apps/web/src/app/(app)/settings/whatsapp/`) |
| Onboarding | optional WhatsApp number + opt-in on "Create organisation" |
| DB tests | `packages/db-tests/test/whatsapp-bot.test.ts` |

## Environment variables (Vercel → Project → Settings → Environment Variables, mark each **Sensitive**)

| Variable | Value |
| --- | --- |
| `WHATSAPP_TOKEN` | Permanent System User token (see below). Never the 24-hour test token in production. |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → API Setup → Phone number ID |
| `WHATSAPP_APP_SECRET` | App settings → Basic → App secret |
| `WEBHOOK_VERIFY_TOKEN` | Any long random string; the same value goes into Meta's webhook form |
| `WHATSAPP_WELCOME_TEMPLATE_NAME` | `pharmacy_welcome` (default) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | `en` (default), must match the approved template language |
| `WHATSAPP_DISPLAY_NUMBER` | The bot's number as people dial it, e.g. `+1 555 170 7015`; shows an "Open WhatsApp chat" button in Settings (not secret) |
| `WHATSAPP_BOT_DB_TOKEN` | `select decrypted_secret from vault.decrypted_secrets where name = 'whatsapp_bot_token';` |

Redeploy after changing variables. No Supabase service-role key is used by the bot.

## Meta setup, step by step

1. **Webhook** — newer Meta dashboards have no "WhatsApp" item in the sidebar: open **Use cases** → "Connect with
   customers through WhatsApp" → **Customize** (add the use case first with **Add use case** if it isn't listed), then
   **Configuration** → Webhook → Edit. Older dashboards: WhatsApp → Configuration.
   - Callback URL: `https://pharmaxis-one.vercel.app/webhook`
   - Verify token: the `WEBHOOK_VERIFY_TOKEN` value → **Verify and save**.
   - Under *Webhook fields*, **Subscribe** to `messages`.
2. **Welcome template** — WhatsApp Manager → Message templates → Create:
   - Category **Utility**, name `pharmacy_welcome`, language English.
   - Body, for example: `Welcome to PharmAxis, {{1}}! This number will receive stock alerts and reports. Tap the button below any time to check low stock, expiring items and today's sales.`
     (`{{1}}` is filled with the pharmacy name. A template without a variable also works.)
   - Button: **Quick reply** with text `Open Stock Menu`.
   - Submit and wait for approval.
3. **Test number allow-list** — while you use Meta's test number (+1 555 170 7015), WhatsApp only delivers to
   recipients added under API Setup → *To* → Manage phone number list. Add each tester's number there.
4. **Permanent token** — Business Settings → Users → System users → Add (Admin) → Assign assets: the app and the WhatsApp
   account (full control) → Generate new token with `whatsapp_business_messaging` and `whatsapp_business_management`,
   expiry *Never*. Put it in `WHATSAPP_TOKEN`.
5. **Go live** — add your own business phone number in WhatsApp Manager, verify it, update
   `WHATSAPP_PHONE_NUMBER_ID`, and switch the app to Live mode.

## Using it as a pharmacy

1. Settings → WhatsApp → enter the number, tick the consent box → **Add number**.
2. On that phone, tap **Open WhatsApp chat** (or send any message to the bot number). The menu comes back — no template
   needed, because the pharmacy starts the conversation. Optionally, **Send welcome message** once the template is approved
   (needs Meta business verification).
3. From then on they can open the menu any time by sending any message.

WhatsApp's 24-hour rule: the bot only replies to messages, so every reply falls inside the customer-service window the
user just opened. Only the welcome message is a template (business-initiated).

## Rotating secrets

- **Access token / app secret** — generate new ones in Meta, update the Vercel variables, redeploy. If a token or secret
  was ever pasted into a chat, email or ticket, rotate it.
- **Bot DB token** — `select vault.update_secret((select id from vault.secrets where name = 'whatsapp_bot_token'), encode(extensions.gen_random_bytes(32), 'hex'));`
  then update `WHATSAPP_BOT_DB_TOKEN` and redeploy.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Meta says the callback URL couldn't be verified | `WEBHOOK_VERIFY_TOKEN` matches and the deployment was redeployed after setting it; `curl "https://…/webhook?hub.mode=subscribe&hub.verify_token=…&hub.challenge=1"` returns `1`. If it returns a Vercel challenge page, add a firewall bypass for `/webhook`. |
| No reply at all | Vercel runtime logs for `[whatsapp]`; `WHATSAPP_BOT_DB_TOKEN` set; the sender is on the test allow-list. |
| Every POST gets 401 | `WHATSAPP_APP_SECRET` is the secret of the same Meta app that sends the webhook. |
| Welcome fails with code 132001 | The template name/language doesn't exist or isn't approved yet. |
| Welcome fails with code 131030 | Recipient not on the test number's allow-list. |
