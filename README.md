# Folio

A local-first writing and study workspace built with React, Vite, Hono, SQLite, and Drizzle. The included demo workspace is seeded on first run.

## Local development

```sh
npm install
npm run dev
```

Open the Vite URL printed by the client process. The Hono API runs on port 8787, and local data is stored in `data/studio.db`.

## Vercel Hobby

The React client builds as static Vite output and the Hono API is served through a Vercel function. Use a Turso database for persistent storage across serverless invocations. Create a Turso database and configure these Vercel environment variables:

```text
TURSO_DATABASE_URL=libsql://your-database.turso.io
TURSO_AUTH_TOKEN=your-database-token
```

Deploy the project root with the Vite preset and `npm run build` build command. Hono is exposed as a Vercel function from `api/[[...route]].ts`; the API schema is initialized at function startup. Do not use local SQLite for a Vercel deployment: function filesystems are not persistent.

## AI endpoint

Open **Settings → AI endpoint**, enter an OpenAI-compatible `/v1` base URL and API key, save, and discover models. The server proxies model discovery and chat requests, so credentials remain server-side. For a custom Vercel domain, set `APP_ORIGIN` to the deployed origin to restrict API CORS.

## Checks

```sh
npm run check
npm run build
```
