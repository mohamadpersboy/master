# Master

A JavaScript-first Next.js application scaffold.

## Stack

- Next.js 16.5.1
- React 19.3.1
- Tailwind CSS 4.3.5
- Axios 1.22.0
- Mongoose 9.13.4
- Lightweight Charts 5.4.0 (its licence requires the TradingView logo on the chart to stay)

## Getting started

1. Install Node.js 20.9 or newer.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local` and set `MONGODB_URI`.
   Set `APP_PASSWORD` on any public deployment. Every page and API route then asks for it (HTTP Basic, any username). Without it, the app is open.
4. Start the development server:

   ```bash
   npm run dev
   ```

## Project structure

- `app/` — Next.js App Router pages and global styles
- `components/` — the chart dashboard
- `hooks/` — client-side data loading
- `models/` — Mongoose models
- `services/` — application services
- `lib/` — shared libraries and infrastructure (MongoDB connection)
- `utils/` — reusable utility functions

Import the MongoDB connector with:

```js
import connectDB from "@/lib/mongodb";

await connectDB();
```
