# Creem payments: setup and sandbox test

Creem (creem.io) is the Merchant of Record for the web subscriptions. The
provider is chosen by `web_config.payment_provider` (`creem`; `paddle` switches
the Paddle code back on). Plans, prices and daily limits are the same for both:
Weekly Pass $25 / week, Monthly Premium $40 / month.

## Functions

| Function | What it does |
| - | - |
| `web-checkout` | `POST { plan: 'weekly' \| 'monthly' }` → Creem checkout with `metadata.user_id`, email prefilled, back to `/app/pricing?checkout=done` (Paddle: answers `{ provider: 'paddle' }`) |
| `web-creem-webhook` | Signature check (`creem-signature`, HMAC-SHA256 of the raw body), once per event (`web_webhook_events`), writes `web_subscriptions` (provider `creem`) |
| `web-billing-portal` | "Manage Subscription": Creem customer portal (`/v1/customers/billing`) or Paddle portal, by the provider of the user's subscription |

Events handled: `checkout.completed`, `subscription.active`, `.paid`, `.update`,
`.trialing`, `.past_due`, `.unpaid`, `.paused`, `.scheduled_cancel`,
`.canceled`, `.expired`, `refund.created`, `dispute.created`.

- `scheduled_cancel`: access stays until `current_period_end_date`.
- `past_due` / `unpaid`: access for `past_due_grace_days` (7) more days.
- `canceled`: access ends at the cancel time.
- A full refund or a dispute: access ends at once. A partial refund changes nothing.

## Supabase secrets (Edge Functions → Secrets)

| Name | Value |
| - | - |
| `CREEM_API_KEY` | API key from Creem → Developers (test key first, live key at launch) |
| `CREEM_WEBHOOK_SECRET` | Signing secret of the webhook below |
| `CREEM_ENV` | `test` (test-api.creem.io) or `live` (api.creem.io) |
| `CREEM_PRODUCT_WEEKLY` | Product id of the weekly plan (`prod_…`) |
| `CREEM_PRODUCT_MONTHLY` | Product id of the monthly plan (`prod_…`) |

Webhook URL (Creem → Developers → Webhooks):
`https://gudvvmtvguukmyodagnq.supabase.co/functions/v1/web-creem-webhook`
(all events, or at least the ones listed above).

Test and live are separate in Creem: at launch, make the live products and the
live webhook, then replace `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`,
`CREEM_PRODUCT_*` and set `CREEM_ENV=live`.

## Sandbox end-to-end test

Card `4111 1111 1111 1111`, any future date, any CVC. Declined:
`4507 9900 0000 0028`.

1. Make a tester account (no plan) and open `/app/pricing`. Choose Weekly. The
   Creem checkout opens with the account's email.
2. Pay with the test card. You come back to `/app/pricing?checkout=done` and
   "Premium access is active". Check `web_subscriptions`: provider `creem`,
   interval `week`, status `active`. Check `web_webhook_events`:
   `checkout.completed` and `subscription.paid`. The exam list shows all
   exams "Access Granted", Sprechen 2 a day.
3. "Manage Subscription" opens the Creem portal. Cancel at the end of the
   period: `scheduled_cancel_at` is set and access stays.
4. Cancel at once (Creem dashboard): status `canceled`, access closes.
5. Monthly with a new account: interval `month`, Sprechen 3 a day.
6. Refund the monthly payment in the dashboard (`refund.created`): access
   closes at once.
7. Declined card: no row, no access.
8. Send the same event again from the dashboard. With the same id it is
   answered "duplicate"; a manual resend has a new id and gives the same state.
9. A request with a wrong signature gets 401 and nothing changes.
10. Clean up: delete the test accounts and their rows.
