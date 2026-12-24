# Master

A JavaScript-first Next.js application scaffold.

## Stack

- Next.js 16.5.1
- React 19.3.1
- Tailwind CSS 4.3.5
- Axios 1.22.0
- Mongoose 9.13.4

## Getting started

1. Install Node.js 20.9 or newer.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local` and set `MONGODB_URI`.
4. Start the development server:

   ```bash
   npm run dev
   ```

## Deploy to Freestyle

Every push to `setup/nextjs-javascript-stack` runs `.github/workflows/deploy-freestyle.yml`. It runs the tests, then builds and starts the app on a Freestyle VM named `master`.

In the GitHub environment `production`, set these secrets: `FREESTYLE_API_KEY`, `APP_PASSWORD`, `MONGODB_URI`, `FARAZ_URL`, `FARAZ_SYMBOL`, `FARAZ_SESSION`, `FARAZ_X_ACCESS_TOKEN`, `FARAZ_LOGIN_STORE`. After changing one, re-run the latest workflow run to apply it.

The address is `https://<repository owner>-master.style.dev`. To use another one, set the environment variable `FREESTYLE_DOMAIN`. The browser asks for a username (anything) and `APP_PASSWORD`.

The VM sleeps after two idle minutes and wakes on the next request. The Free plan's monthly allowance keeps it awake for about 100 hours, so it cannot run all day, every day.

## Project structure

- `app/` — Next.js App Router pages and global styles
- `models/` — Mongoose models
- `services/` — application services
- `lib/` — shared libraries and infrastructure (MongoDB connection)
- `utils/` — reusable utility functions

Import the MongoDB connector with:

```js
import connectDB from "@/lib/mongodb";

await connectDB();
```
