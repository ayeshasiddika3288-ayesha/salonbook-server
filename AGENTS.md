# SalonBook server

Standalone git repo. Workspace `../AGENTS.md` has cross-repo rules and `../pwd.md` is the assignment spec; the client is a separate repo (`../salonbook-client`), so API/CORS changes often need coordinated edits there.

## Commands and verification

- `npm run dev` (nodemon) or `npm start`; API at `http://localhost:5000`, health check `GET /api/health`. Root `/` also returns a welcome JSON.
- No test, lint, typecheck, build, or CI config exists. `npm test` is a placeholder that intentionally exits 1 — verify with manual API calls instead.
- `node scripts/seed-services.js` loads `.env`, sets Google DNS, and is idempotent via upsert with `$setOnInsert`: it **never updates** an existing service's fields.
- `tmp-checkout-url.mjs` / `tmp-imgbb-test.mjs` are committed one-off network probes against the live deployment, not automated tests.

## Wiring and invariants

- Express 5, ESM (`"type": "module"`) — relative imports need `.js`. `src/app.js` exports the app (Vercel Express preset) and mounts routes; `src/server.js` is the local listener. DB clients are cached on `globalThis` and connections are (re)checked per request in `app.js`; keep that for serverless reuse.
- `CLIENT_URL` (comma-separated, first origin wins) is the source of truth for CORS and Stripe return URLs. Dev defaults in `src/lib/origins.js` apply only when `CLIENT_URL` is unset. Production Stripe return URLs prefer the non-local origin.
- Stripe: `/api/payments/webhook` must stay registered with `express.raw` **before** `express.json`; JSON parsing first breaks signature verification. Currency is `bdt`; transactions start `failed`, and only the verified `checkout.session.completed` event with matching amount/currency flips the appointment and transaction to `paid` (duplicate events are safe). Subscribe `checkout.session.completed` and `checkout.session.expired`.
- Booking collisions are prevented by a sparse unique `bookingKey` built from service + UTC date + normalized/lowercased time slot; cancellation unsets it. State machine: `pending → confirmed`, `pending`/`confirmed → cancelled`; only pending can be confirmed, and customers can cancel only their own pending appointments.
- `POST /api/uploads` proxies base64/data-URL images to ImgBB (max 5 MB; png/jpeg/webp/gif). The API key must stay server-side.
- Windows Atlas SRV resolution is patched with Google DNS in `src/server.js` and the seed script — don't remove it.
- Never commit `.env` (only `.env.example` variable names); never print secret values. See README for environment variable names and the endpoint table.
