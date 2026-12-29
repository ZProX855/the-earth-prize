# Circular Blueprint Studio

AI-powered upcycling blueprint studio, local recycled marketplace, and sustainable brands directory tailored for Egypt and the Middle East.

## Stack
- **Framework**: Next.js (App Router), TypeScript, Tailwind CSS
- **Motion & Icons**: Framer Motion, Lucide React
- **AI Vision & Visuals**: `/api/analyze-waste` & `/api/generate-visual`
- **Database & Auth**: Supabase (`supabase/migrations/0001_initial_schema.sql`) with Google OAuth & RLS
- **Localization**: Full English & Arabic (`dir="rtl"`) with `IBM Plex Sans Arabic`
- **PWA**: Network-first Service Worker (`public/sw.js`), Web App Manifest (`public/manifest.json`), and instant update refresh prompt

## Environment Variables
Copy `.env.example` to `.env.local` and configure:
- `GEMINI_API_KEY` (server-side only)
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Local Development
```bash
npm install
npm run dev
```

## Deployment (Vercel + Supabase)
1. Import `mreyadishere-bit/the-earth-prize` into Vercel and add the three environment variables above.
2. Connect the repository in Supabase (**Integrations → GitHub**) to automatically run `supabase/migrations/0001_initial_schema.sql`.
