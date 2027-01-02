# Put Shasroy Bazar online (S15 and S16)

Database on Neon, backend on Render, website on Vercel. All three have a free plan.

**Never put a password or key in Git, in a chat or in a screenshot.** They belong only in the settings page of the host.

## 1. Database (Neon)

1. New project: PostgreSQL 18, region **Singapore**.
2. Open **SQL Editor** and run this once. It gives the database the same clock as our laptops. Use your own database name if it is not `neondb`:

   ```sql
   ALTER DATABASE neondb SET timezone TO 'Asia/Dhaka';
   ```

3. Press **Connect** and turn **Connection pooling** off, because the migrations need a direct connection. Keep this page open for step 2.

## 2. Backend (Render)

1. **New > Web Service**, and choose this repository.
2. Language **Docker**, branch `main`, region **Singapore**, root directory `shasroy-bazar`, plan **Free**.
3. Add these settings under **Environment Variables**:

| Setting | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `TZ` | `Asia/Dhaka` |
| `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | From Neon |
| `DB_PORT` | `5432` |
| `DB_SSL` | `true` |
| `JWT_SECRET` | A new random value: press **Generate** |
| `TRUST_PROXY` | `3` |
| `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_PASSWORD` | Your new admin login, 12 characters or more. Never the demo one |
| `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` | From your own `.env` |
| `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD` | From your own `.env` (sandbox, test money) |
| `BACKEND_URL` | The address of this service, `https://….onrender.com` |
| `FRONTEND_URL` | The Vercel address. Fill it in after step 3 |

4. Deploy. The tables are made at the start. `https://….onrender.com/api` must show the API docs.
5. Log in as admin once, then **delete `FIRST_ADMIN_PASSWORD`** from the settings.

Do not set `PORT`. Render sets it.

## 3. Website (Vercel)

1. **Add New > Project**, and choose this repository.
2. Root directory `shasroy-bazar-frontend`. Vercel finds Next.js by itself.
3. Under **Environment Variables** add these four, for **Production**. Nothing from the backend belongs here:

| Setting | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | The Render address, without a `/` at the end |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | From your own `.env.local`. Without them no merchant can add a product |

4. Under **Settings > Functions** choose the region **Singapore**, next to the backend. Otherwise the admin pages are slow. Node.js version: 22.
5. Deploy, then copy the live address into `FRONTEND_URL` on Render.

`NEXT_PUBLIC_API_URL` is saved into the pages by the build. After a change, deploy again.

## 4. Check

- The website opens and shows no error in the browser console (F12)
- A customer can register with a real email code
- The admin can log in, and `admin@shasroy.com` with the demo password cannot
- A test order shows the right time in Bangladesh
- A sandbox payment comes back to the live website

## 5. Automatic deployment

After this works, let GitHub deploy, so only a version that passed every check goes online. Steps: `TESTING.md`, section CI.

## Good to know

- **The free backend sleeps after 15 minutes without a visitor.** The next visit takes about a minute. Open the site a few minutes before a demo.
- **Scheduled jobs do not run while it sleeps**, for example the expiry check at midnight. The admin can start it by hand on the Expiry page.
- The live site starts empty: make zones, a store and products by hand. `npm run db:seed` refuses a hosted database.
- Files saved on the server are lost at every restart.
