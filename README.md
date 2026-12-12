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
