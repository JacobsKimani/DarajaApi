# M-Pesa checkout demo

A full-stack Safaricom Daraja 3.0 demo using Node.js ES modules. It supports M-Pesa Express (STK Push), B2C Hakikisha, and the inbound C2B Hakikisha integration.

## Requirements

- Node.js 18 or newer
- PostgreSQL database and a valid `DATABASE_URL`
- A Daraja developer account and a sandbox app with consumer key and consumer secret
- A publicly reachable HTTPS callback URL for the local server (use an HTTPS tunnel during development)

## Run locally

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORT_CODE`, `MPESA_PASSKEY`, `MPESA_API_KEY`, and a strong random `MPESA_CALLBACK_TOKEN`. Keep `.env` private.
3. Run database migrations. `DATABASE_URL_UNPOOLED` is preferred for migrations; if unset, Drizzle uses `DATABASE_URL`:

   ```sh
   npm run db:migrate
   ```

4. Set `MPESA_CALLBACK_BASE_URL` to the public HTTPS origin for this server. The app builds `/api/mpesa/callback` and adds the callback token automatically.
5. Configure `MPESA_ALLOWED_IPS` with the Safaricom callback IPs. If deployed behind a reverse proxy, set `TRUST_PROXY_HOPS` only when that proxy sanitizes forwarded IP headers.
6. Add separate `C2B_HAKISHA_USERNAME` and `C2B_HAKISHA_PASSWORD` values and share them with Safaricom during C2B Hakikisha onboarding.
7. Start the server:

   ```sh
   npm start
   ```

7. Open `http://localhost:3000`. Use the sandbox phone numbers and test data provided in the Daraja portal.

The server adds the callback token as a query parameter to the callback URL it sends to Daraja. Keep it private and use HTTPS. The callback endpoint also matches the callback's `CheckoutRequestID` to an STK request created by this running server.

## Configuration

| Variable | Description |
| --- | --- |
| `PORT` | Local HTTP port (default `3000`) |
| `MPESA_ENVIRONMENT` | `sandbox` (default) or `production`; `live` is accepted as an alias for `production` |
| `MPESA_CONSUMER_KEY` / `MPESA_CONSUMER_SECRET` | Daraja app credentials; kept server-side |
| `MPESA_API_KEY` | Internal API key required for B2C Hakikisha and C2B account-management routes (`x-api-key` header) |
| `MPESA_SHORT_CODE` | Business shortcode used by STK Push |
| `MPESA_B2C_SHORT_CODE` | Optional B2C Hakikisha shortcode; defaults to `MPESA_SHORT_CODE` |
| `MPESA_PASSKEY` | STK Push passkey for the selected environment |
| `MPESA_CALLBACK_BASE_URL` | Public HTTPS origin; STK callback route is appended by the server |
| `MPESA_CALLBACK_TOKEN` | Long random shared secret added to the STK callback URL |
| `MPESA_ALLOWED_IPS` | Comma-separated Safaricom source IPs permitted to call callback/Hakikisha routes |
| `C2B_HAKISHA_USERNAME` / `C2B_HAKISHA_PASSWORD` | Dedicated Basic-auth credentials Safaricom uses to obtain a C2B Hakikisha bearer token |
| `DATABASE_URL` | PostgreSQL connection used by the Drizzle-backed C2B account-name directory |
| `DATABASE_URL_UNPOOLED` | Optional direct PostgreSQL connection preferred by Drizzle Kit for migrations |
| `TRUST_PROXY_HOPS` | Optional trusted reverse-proxy hop count for resolving callback client IPs |

The Drizzle schema for `mpesa_hakikisha_accounts` is in `src/schema/mpesa-hakikisha-accounts.js`; apply its migrations with `npm run db:migrate` before starting the server. It maps each C2B account number to the display name returned to the payer. Manage entries with the protected API routes below.

## Project structure

- `src/controllers/` — HTTP request handlers
- `src/routes/` — API route definitions
- `src/services/` — Daraja integration, payment workflows, and database access
- `src/schema/` — Drizzle table definitions
- `src/utils/` — validation, configuration, authentication, and error handling
- `src/app.js` — Express app and middleware setup
- `server.js` — database readiness check and server startup

Production use requires Safaricom go-live approval, production credentials/passkey, a reliable HTTPS callback, and appropriate network controls. Sandbox and production credentials and endpoints are distinct.

## API routes

- `POST /api/payments` — validates the checkout input, gets an OAuth token, and submits an STK Push request. A successful response means **accepted for processing**, not paid.
- `GET /api/payments/:id` — returns the in-memory status for the current server process.
- `POST /api/payments/:id/query` — submits an STK Push query for a pending checkout. Query acceptance is not itself proof of payment; the callback remains authoritative.
- `POST /api/mpesa/callback` — receives the asynchronous Daraja result; a payment is marked `paid` only when `ResultCode` is `0`.
- `POST /api/mpesa/b2c-hakikisha` — returns Safaricom’s masked recipient names for a B2C payout check; this does not send money. Requires `x-api-key` and Safaricom approval.
- `POST /api/mpesa/c2b-hakikisha/oauth/token?grant_type=client_credentials` — Safaricom-facing token endpoint using Basic auth with the dedicated C2B Hakikisha username/password.
- `POST /api/mpesa/c2b-hakikisha/validate` — Safaricom-facing Bearer-authenticated C2B account-name lookup.
- `PUT /api/mpesa/c2b-hakikisha/accounts/:accountNumber` — add or update an account-name mapping; requires `x-api-key`.
- `DELETE /api/mpesa/c2b-hakikisha/accounts/:accountNumber` — remove a mapping; requires `x-api-key`.

Payment status is stored in memory for this demo and is lost when the server restarts. Use durable storage, order ownership checks, idempotent callback processing, and reconciliation before using this pattern for real orders.

Safaricom’s docs state C2B/B2C Hakikisha require approval and a reciprocal agreement. C2B Hakikisha is inbound: Safaricom must be configured with the public token and validation URLs, your C2B credentials, and the permitted callback IPs. B2C Hakikisha verifies a recipient only; sending funds requires a separate B2C disbursement API.

## Tests

```sh
npm test
```

## Official documentation

- [Safaricom Daraja API portal](https://developer.safaricom.co.ke/apis)
- [M-Pesa Express (STK Push)](https://developer.safaricom.co.ke/apis/MpesaExpressSimulate)
- [C2B Hakikisha](https://developer.safaricom.co.ke/apis/C2BHakikisha)
- [B2C Hakikisha](https://developer.safaricom.co.ke/apis/B2CHakikisha)
- [Authorization](https://developer.safaricom.co.ke/apis/Authorization)
- [Getting Started](https://developer.safaricom.co.ke/apis/GettingStarted)
