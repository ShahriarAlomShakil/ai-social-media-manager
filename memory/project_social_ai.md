---
name: project-social-ai
description: User is building an AI social media manager for a multi-brand cosmetics business (109 brands stored as .txt files in brands/). Auto-posts and auto-replies on Facebook + Instagram (WhatsApp Phase 2). Build plan lives in PROJECT_PLAN.md.
metadata:
  type: project
---

User is the owner of a multi-brand cosmetics/skincare reseller business with 109 brands. Their product catalog lives as one .txt file per brand in `c:\Users\sathe\Page posting\brands\`, each listing numbered products.

They are building an AI social media manager web app. Full step-by-step build plan is in `c:\Users\sathe\Page posting\PROJECT_PLAN.md` (28 steps across 9 phases, each with a copy-paste prompt for Claude).

**Locked tech decisions:**
- Backend: NestJS + TypeScript
- Frontend: Next.js 14 (App Router) + Tailwind + shadcn/ui
- DB: PostgreSQL + Prisma + pgvector (RAG)
- Queue: BullMQ + Redis
- AI: Gemini 2.5 Pro primary, OpenRouter fallback
- Single owner (no multi-user)
- MVP platforms: Facebook + Instagram; WhatsApp in Phase 2
- Local-first development with ngrok webhooks; deploy to Railway + Vercel later
- Autonomy: auto-post AND auto-reply, escalate hard messages to admin inbox

**Why:** They asked specifically for NestJS backend, and chose "auto-post + auto-reply with escalation" as the autonomy model — they don't want a review-everything bottleneck but do want a safety net for uncertain replies.

**How to apply:** When continuing this project, follow the PROJECT_PLAN.md step order. Each step is independent enough to ship + test before moving on. Don't refactor across phases — finish a phase, then iterate. Manual Meta App setup (Step 12) is the slow blocker, not code.
