# AI Social Media Manager

Auto-posting and auto-replying on Facebook + Instagram (WhatsApp in Phase 2) for a cosmetics business with 109 brands. Uses Gemini/OpenRouter + a marketing knowledge base; hard-to-answer messages escalate to admin.

## Stack
- **Backend:** NestJS + TypeScript + Prisma + PostgreSQL (pgvector) + BullMQ/Redis
- **Frontend:** Next.js 14 (App Router) + TailwindCSS + shadcn/ui
- **AI:** Gemini 2.5 Pro (primary), OpenRouter (fallback)

## Quick start

```bash
# 1. Start Postgres (pgvector) + Redis
docker compose up -d

# 2. Backend (port 3001)
cd backend
npm install
npx prisma migrate dev
npm run start:dev

# 3. Frontend (port 3000)
cd frontend
npm install
npm run dev
```

Backend: <http://localhost:3001> Frontend: <http://localhost:3000>

## Ports

| Service  | Host port | Container port |
|----------|-----------|----------------|
| Postgres | 5433      | 5432           |
| Redis    | 6381      | 6379           |
| Backend  | 3001      | -              |
| Frontend | 3000      | -              |

Postgres is on `5433` (not the default 5432) to avoid conflicting with other local databases.

## Project structure
```
page-posting/
├── backend/                  # NestJS API
├── frontend/                 # Next.js 14 app
├── brands/                   # 109 brand .txt files (source data)
├── docker-compose.yml        # Postgres + Redis for dev
└── PROJECT_PLAN.md           # Full build plan
```

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the phased build plan.
