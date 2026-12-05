# Fox Heat & Air

An iPhone-friendly service desk for HVAC and commercial building maintenance. The Vercel portal lives in `portal/`. Strapi 5 at the repository root handles authentication, dispatch, maintenance generation, billing, and storage. The business timezone is America/Chicago. Amounts are USD.

## Run a working local portal

Use Node 22.13+ with built-in SQLite (Node 22 LTS recommended). From the repository root:

```sh
node scripts/setup.js your-manager@example.com
npm run local
```

Open http://127.0.0.1:4173 and sign in with the generated manager password. Setup creates a private local `.env` and prints the initial password once. Setup refuses to overwrite an existing environment. The standalone local server uses the same service and business rules as Strapi and retains changes in `.tmp/local.sqlite`. Strapi has a separate database. Use sample data locally.

## Deploy the backend to Strapi Cloud

1. Import this GitHub repository into Strapi Cloud, branch `main`, project root `./`, Node 22. Use the managed PostgreSQL database. Keep the database and Strapi security variables supplied by Cloud.
2. Set `FOX_SESSION_SECRET` to a random 32-byte or longer secret, `FOX_MANAGER_EMAIL` to the manager's real email, `FOX_MANAGER_NAME` to their name, and `FOX_MANAGER_PASSWORD` to a unique initial password of at least 12 characters. Set `DATABASE_CLIENT=postgres`. Build with `npm run build` and start with `npm start`. Keep the backend running for recurring maintenance.
3. Copy the backend's public HTTPS origin. The first service startup provisions the initial **portal** manager. Change the password after first sign-in. Remove the bootstrap password from Cloud afterward. An existing manager prevents re-provisioning. Strapi admin accounts are separate.
4. For self-hosted Strapi, configure the secrets in `scripts/setup.js`, PostgreSQL connection variables in `config/database.js`, and HTTPS. To test Strapi locally, run `npm install` then `npm run develop` after local setup.

## Deploy the portal to Vercel

1. Import `UDGOK/foxheat`, choose **Other**, and select **portal** as the Vercel Root Directory. The included settings use `npm run build` and output directory `public`.
2. Set `STRAPI_URL` for Production and any Preview environment to the appropriate Strapi HTTPS origin, for example `https://your-project.strapiapp.com`. Use a separate test backend for previews that should not access production.
3. Deploy. Open the Vercel URL on iPhone Safari. Use Share → Add to Home Screen for standalone launch. An internet connection is required.
4. Log in as manager, open **People** to create a client and technician, then add a **Property** for that client. Share the initial credentials directly with the intended users. Each person can change their password in Account. Managers can disable accounts or reset passwords in People.

## Daily operations

- Clients request service for their properties, give a preferred date, check confirmed visits, post updates, and cancel requested or scheduled work. They see their own invoices and can approve or decline estimates.
- Dispatch assigns technicians and times, tracks progress, edits service details, and checks the calendar. Overlapping visits for the same technician are rejected.
- Technicians see their assigned visits, access property addresses and equipment, and post updates visible to clients.
- Managers maintain property contacts, the equipment register and recurring checklists. Active due plans create a work order at startup in the local server or on the Strapi 15-minute cron. **Generate due work orders** runs the same operation immediately. Missed intervals create one catch-up visit, then advance to the next future due date. Pause a plan to stop new visits.
- Billing supports itemized estimates and invoices, dollar tax amounts, client approval, conversion of approved estimates into linked invoices, PDF printing via the browser, partial payments, and receipt references. Managers can attach an invoice-specific Stripe or Square hosted payment URL. Reconcile settled payments by choosing **Record payment**. The app does not collect card details or automatically confirm external payments.
- The service uses protected server-side commands. The Strapi collection has no generic REST routes. Work order edits check record versions. Database transactions serialize dispatch and ledger updates. Completed financial documents with payments or estimate decisions retain their original values.
- This release uses portal updates. Email/SMS notifications, native App Store distribution, accounting integrations, automatic payment reconciliation and file attachments are outside the implemented feature set.

## Verification

Run `npm test` with Node 22.13+ to exercise persistence, client separation, technician visibility, appointment conflicts, recurring generation, estimate decisions, payment concurrency and revocation. The GitHub Actions workflow also installs Strapi, builds its admin UI, starts an isolated Strapi instance with PostgreSQL, and runs a live API smoke test. A second job verifies navigation, layout, client creation, property creation, and work requests in a mobile browser viewport. Run `node scripts/smoke.js` only against a disposable database because it creates test records.

For production, enable your host's database backups and restore testing. The current storage adapter serializes workspace writes and loads records for one service business per request. Benchmark with your expected record volume before a large rollout.

