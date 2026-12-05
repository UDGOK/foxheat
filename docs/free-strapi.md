# Fox Strapi deployment on Render Free

[Deploy the Fox blueprint](https://render.com/deploy?repo=https://github.com/UDGOK/foxheat) from a Render account that should own the service. The blueprint selects the Free web service and uses the existing Neon database. The application is Strapi Community Edition. The public site and portal stay on Vercel.

## Private settings for the first deployment

Copy the `DATABASE_URL` connection string from the production Fox branch in the Neon Console. Supply the branch’s `FOX_NEON_AUTH_URL` and its trusted `FOX_PORTAL_ORIGIN`. Enter the connection string directly in Render. Render generates `FOX_SESSION_SECRET` on first deployment and keeps that value on subsequent syncs. Existing portal sessions need a fresh sign-in when traffic switches to Strapi. For an isolated trial, use a disposable branch of the Fox database and its connection string. The data connection must include TLS and point to the database containing the existing service records. In that database create the CMS namespace once with `CREATE SCHEMA IF NOT EXISTS fox_cms`. Strapi keeps its admin and plugin tables in this namespace. Its Fox API reads and writes the existing operations table in the public namespace.

Set `FOX_CMS_ADMIN_EMAIL` to the email of the person managing the CMS. Render generates the CMS secrets and the first administrator password. The first administrator is created during startup, before the service accepts traffic. Open the deployed service's `/admin` path and use that email with `FOX_CMS_INITIAL_PASSWORD` from the Render environment. Change the password in Strapi after signing in. Jason's customer-facing operations dashboard uses his separate Fox manager account.

## Verify and connect

1. Wait for Render to mark the deployment healthy. Open `/_health` on its HTTPS service address and confirm HTTP 204.
2. Check that `GET /api/fox/workspace` with the header `X-Fox-Portal: service-desk` returns HTTP 401 when signed out. Use a Vercel preview pointing at the application origin in `STRAPI_URL` to verify owner login, job access, and client isolation.
3. After those checks, set the production Vercel `STRAPI_URL` to that verified HTTPS origin and redeploy. Test via the custom domain. Keep the existing database and auth settings. The Vercel maintenance job still handles recurring work when the free service is asleep.
4. To roll back the cutover, remove the production `STRAPI_URL` and redeploy Vercel. Both modes use the same Fox operations records.

Render Free sleeps after 15 minutes of inactivity. The next visit can take about a minute to wake the service. Local media uploads disappear after restart or redeployment. Keep customer files in durable object storage before enabling CMS uploads. Render recommends the free tier for evaluation. Verify cold-start latency and quota headroom before relying on it for dispatch.
