# BZP Radar — Monitoring przetargów i zleceń podwykonawczych

Stack: Next.js (App Router + TypeScript) + Supabase + Vercel Cron + Telegram Bot + SMTP.

## Szybki start
1. Uruchom `supabase/schema.sql` w Supabase SQL Editor.
2. Skopiuj `.env.example` jako `.env.local` i uzupełnij zmienne.
3. Wypchnij repozytorium na GitHub i zaimportuj projekt w Vercel.
4. Dodaj zmienne środowiskowe w Vercel i uruchom Deploy.
5. Zarejestruj webhook Telegrama wskazujący na `https://TWOJA-DOMENA.vercel.app/api/telegram/webhook`.
