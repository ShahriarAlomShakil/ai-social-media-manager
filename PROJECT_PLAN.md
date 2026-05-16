# AI Social Media Manager — Build Plan

A web app that auto-posts and auto-replies on Facebook & Instagram (WhatsApp in Phase 2) for a cosmetics business with 109 brands. AI uses Gemini/OpenRouter + a marketing knowledge base. Hard-to-answer messages get escalated to admin.

---

## Locked Decisions

| Decision | Choice |
|---|---|
| Backend | **NestJS** + TypeScript |
| Frontend | **Next.js 14** (App Router) + TailwindCSS + shadcn/ui |
| Database | **PostgreSQL** + Prisma ORM (with `pgvector` for RAG) |
| Queue | **BullMQ** + Redis |
| AI | **Gemini 2.5 Pro** (primary), **OpenRouter** (fallback) |
| Auth | Single owner — email/password + JWT |
| Image storage | **Cloudinary** (free tier) |
| Platforms (MVP) | Facebook Page + Instagram Business |
| Phase 2 | WhatsApp Business Cloud API |
| Webhooks (dev) | **ngrok** |
| Hosting (later) | Railway (backend) + Vercel (frontend) |
| Autonomy | Auto-post + Auto-reply, escalate uncertain → admin |

---

## Project Structure

```
page-posting/
├── backend/                  # NestJS
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── brands/
│   │   │   ├── products/
│   │   │   ├── ai/
│   │   │   ├── meta/           # FB + IG integration
│   │   │   ├── posts/
│   │   │   ├── conversations/
│   │   │   ├── knowledge/      # marketing playbook (RAG)
│   │   │   ├── scheduler/
│   │   │   ├── webhooks/
│   │   │   └── analytics/
│   │   ├── prisma/
│   │   └── common/
│   └── prisma/schema.prisma
├── frontend/                 # Next.js 14
│   └── app/
├── brands/                   # existing 109 .txt files
└── docker-compose.yml        # Postgres + Redis for dev
```

---

# PHASE 0 — FOUNDATION

## Step 1: Scaffold the monorepo

**Goal:** Empty NestJS backend + Next.js frontend + docker-compose for Postgres/Redis.

**Prompt for Claude:**
```
Scaffold a new project in `c:\Users\sathe\Page posting\`:

1. Create `backend/` using `nest new backend --skip-git --package-manager npm`
2. Create `frontend/` using `npx create-next-app@latest frontend --typescript --tailwind --app --eslint --src-dir --import-alias "@/*"`
3. Install shadcn/ui in frontend: `npx shadcn@latest init` with defaults (Slate, CSS variables, no RSC config changes)
4. Create root `docker-compose.yml` with two services:
   - postgres:16 with pgvector extension (use `pgvector/pgvector:pg16` image), exposed on 5432, db name `social_ai`, user `social_ai`, password `social_ai_dev`
   - redis:7 on 6379
5. Create root `.gitignore` covering node_modules, .env, .next, dist, etc.
6. Create root `README.md` with quick-start commands.

After scaffolding, run `docker compose up -d` to verify Postgres and Redis start. Then run `npm run start:dev` in backend and `npm run dev` in frontend to verify both boot.
```

---

## Step 2: Install backend dependencies

**Goal:** All NestJS modules and libraries we'll need throughout the project.

**Prompt for Claude:**
```
In `backend/`, install these dependencies and dev dependencies:

Runtime:
- @nestjs/config @nestjs/jwt @nestjs/passport passport passport-jwt passport-local bcrypt
- prisma @prisma/client
- @nestjs/bull bullmq ioredis
- @nestjs/schedule
- @nestjs/axios axios
- class-validator class-transformer
- @google/generative-ai
- cloudinary
- crypto-js (for encrypting platform tokens at rest)
- helmet cookie-parser

Dev:
- @types/passport-jwt @types/passport-local @types/bcrypt @types/crypto-js

Then initialize Prisma: `npx prisma init --datasource-provider postgresql`

Update `backend/prisma/schema.prisma` to enable the `pgvector` extension:
```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}
datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [vector]
}
```

Create `backend/.env` with placeholders for:
DATABASE_URL, REDIS_HOST, REDIS_PORT, JWT_SECRET, GEMINI_API_KEY, OPENROUTER_API_KEY,
META_APP_ID, META_APP_SECRET, META_VERIFY_TOKEN, TOKEN_ENCRYPTION_KEY,
CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, OWNER_EMAIL, OWNER_PASSWORD_HASH

Fill in the local Postgres/Redis values. Leave external API keys as "TODO".
```

---

## Step 3: Frontend dependencies

**Prompt for Claude:**
```
In `frontend/`, install:
- @tanstack/react-query axios
- zustand (for client state)
- react-hook-form zod @hookform/resolvers
- date-fns lucide-react recharts
- next-auth (we'll use credentials provider against backend later)

Then add these shadcn/ui components: button, input, card, dialog, dropdown-menu, table, badge, toast, tabs, textarea, select, calendar, popover, sheet, form, label, separator, avatar.

Create `frontend/.env.local` with:
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXTAUTH_SECRET=<generate>
NEXTAUTH_URL=http://localhost:3000

Update `backend/src/main.ts` to:
- Use port 3001 (frontend runs on 3000)
- Enable CORS for http://localhost:3000 with credentials
- Use helmet() and cookie-parser
- Use a global ValidationPipe with whitelist + transform
```

---

# PHASE 1 — DATABASE & OWNER AUTH

## Step 4: Database schema

**Goal:** Full Prisma schema for all entities.

**Prompt for Claude:**
```
Replace `backend/prisma/schema.prisma` with the full schema for this system. Keep the generator + datasource block from Step 2.

Models needed:

1. User — id, email (unique), passwordHash, name, role (default "OWNER"), createdAt
2. Brand — id, name (unique), tone?, targetAudience?, rawText (the original .txt content), createdAt, updatedAt
3. Product — id, brandId (relation), name, description?, price?, imageUrl?, tags (String[]), createdAt
4. SocialAccount — id, platform (enum: FACEBOOK | INSTAGRAM | WHATSAPP), platformAccountId, name, accessTokenEncrypted, refreshTokenEncrypted?, expiresAt?, scopes (String[]), connectedAt, lastSyncedAt?
5. Post — id, brandId?, platform (enum), socialAccountId, content (Text), imageUrl?, hashtags (String[]),
   status (enum: DRAFT | SCHEDULED | PUBLISHING | PUBLISHED | FAILED | REJECTED),
   scheduledAt?, publishedAt?, platformPostId?, aiGenerated (Bool), aiPromptVersion?,
   error?, createdAt, updatedAt
6. Conversation — id, socialAccountId, platform, externalContactId, contactName?,
   lastMessageAt, unread (Bool), escalated (Bool, default false), escalatedReason?
7. Message — id, conversationId, direction (enum: IN | OUT), content (Text), attachments (Json?),
   aiGenerated (Bool, default false), confidenceScore (Float?), humanReviewed (Bool, default false),
   sentAt, platformMessageId?
8. KnowledgeChunk — id, category (enum: PRODUCT | BRAND | MARKETING | FAQ | POLICY),
   sourceRef? (e.g., brand id or doc name), content (Text),
   embedding (Unsupported("vector(768)")), createdAt
9. PromptTemplate — id, key (unique), version (Int), template (Text), description?, active (Bool), createdAt
10. ScheduledJob — id, type (enum: POST | ANALYTICS_SYNC | TOKEN_REFRESH), payload (Json),
    runAt, status (enum: PENDING | RUNNING | COMPLETED | FAILED), attempts (Int), error?
11. AnalyticsSnapshot — id, postId? (relation), metricType, value (Float), recordedAt

Use proper @relation, indexes on (status, scheduledAt) for Post, (conversationId, sentAt) for Message,
(escalated, lastMessageAt) for Conversation.

After writing the schema, run:
- `npx prisma migrate dev --name init`
- Add a migration step or raw SQL to create the pgvector extension if Prisma doesn't auto-create it: `CREATE EXTENSION IF NOT EXISTS vector;`
- `npx prisma generate`

Then create `backend/src/prisma/prisma.service.ts` as a global PrismaService and a PrismaModule.
```

---

## Step 5: Owner auth (single user)

**Goal:** Login/logout for the single business owner.

**Prompt for Claude:**
```
Build an auth module in `backend/src/modules/auth/`:

1. AuthService with:
   - validateOwner(email, password): bcrypt-compares against env OWNER_EMAIL + OWNER_PASSWORD_HASH
   - login(email, password): returns { accessToken } signed with JWT_SECRET, 7-day expiry, payload { sub, email, role }
2. AuthController with POST /auth/login and GET /auth/me
3. JwtStrategy reading Authorization: Bearer
4. JwtAuthGuard — apply globally except /auth/login and webhook routes (use @Public() decorator pattern)
5. Add a CLI script `backend/src/scripts/set-owner-password.ts` that prompts for email + password, generates bcrypt hash, and prints the env values to copy into .env

Run the script to set up initial credentials.

Then on the frontend:
- Create `frontend/src/app/(auth)/login/page.tsx` — simple email/password form using shadcn Form + react-hook-form + zod
- Create `frontend/src/lib/api.ts` — axios instance with baseURL from env, attaches Bearer token from localStorage, redirects to /login on 401
- Create `frontend/src/lib/auth.ts` — login(), logout(), getToken() helpers using localStorage
- Create `frontend/src/app/(dashboard)/layout.tsx` — protected layout that redirects to /login if no token
- Create `frontend/src/app/(dashboard)/page.tsx` — empty dashboard "Welcome" placeholder

Verify: start backend + frontend, log in with seeded credentials, land on dashboard.
```

---

# PHASE 2 — BUSINESS KNOWLEDGE BASE

## Step 6: Import the 109 brand .txt files

**Goal:** Parse `brands/*.txt` into Brand + Product rows.

**Prompt for Claude:**
```
Add a system so that admin can add knowledgebase
```

---

## Step 7: Brands & products CRUD APIs

**Prompt for Claude:**
```
Build NestJS modules:

`backend/src/modules/brands/`:
- BrandsController: GET /brands (paginated, search by name), GET /brands/:id, PATCH /brands/:id (update tone, targetAudience), POST /brands, DELETE /brands/:id
- BrandsService with Prisma
- DTOs with class-validator

`backend/src/modules/products/`:
- ProductsController: GET /products (filter by brandId, search), GET /products/:id, POST /products, PATCH /products/:id, DELETE /products/:id, POST /products/:id/image (Cloudinary upload via multipart)
- ProductsService
- DTOs

All routes protected by JwtAuthGuard.
```

---

## Step 8: Marketing knowledge base (RAG)

**Goal:** Seed a marketing playbook + embeddings so AI replies are grounded.

**Prompt for Claude:**
```
Create `backend/src/modules/knowledge/`:

1. Create `backend/src/data/marketing-playbook.md` with these sections (write the actual content yourself, ~50-80 lines per section — make it practical, not generic):
   - Skincare-industry tone guidelines (when to be educational vs. promotional)
   - Caption formulas (hook → value → CTA)
   - Hashtag strategy for IG (mix of branded, niche, broad)
   - Reply patterns for common DM intents (price inquiry, ingredient question, shipping, complaint, greeting)
   - Escalation rules (refunds, allergic reactions, legal claims → always escalate)
   - Posting cadence and best times for cosmetics

2. KnowledgeService:
   - embedText(text): calls Gemini's `text-embedding-004` model → returns 768-dim vector
   - ingestPlaybook(): reads marketing-playbook.md, splits into chunks (~500 tokens each), embeds each chunk, stores in KnowledgeChunk with category=MARKETING
   - ingestBrand(brandId): for each brand, embed `rawText` as one or more chunks with category=BRAND, sourceRef=brandId
   - ingestProducts(brandId): for each product, embed `name + description` with category=PRODUCT
   - search(query, k=5, filterCategories?): embeds query, runs `SELECT ... ORDER BY embedding <-> $queryEmbedding LIMIT k` using $queryRaw

3. KnowledgeController: POST /knowledge/ingest/playbook, POST /knowledge/ingest/brands, GET /knowledge/search?q=...

4. Add a script `db:seed-knowledge` that runs ingestPlaybook + ingestBrands + ingestProducts.

Note: pgvector queries via Prisma need $queryRaw. Use `Prisma.sql` and cast the vector parameter as `::vector`.
```

---

# PHASE 3 — AI ENGINE

## Step 9: Gemini + OpenRouter service

**Prompt for Claude:**
```
Create `backend/src/modules/ai/`:

1. GeminiProvider — wraps @google/generative-ai, exposes:
   - generateText({ system, user, temperature, maxTokens }): string
   - generateJSON<T>({ system, user, schema }): T (uses Gemini's JSON mode)
   - embed(text): number[]

2. OpenRouterProvider — same interface, uses OpenRouter's OpenAI-compatible API
   - Default model: `anthropic/claude-sonnet-4-5` (configurable via env)

3. AiService — facade that tries Gemini first, falls back to OpenRouter on error (5xx, rate limit, timeout). Logs which provider served each call.

4. AiController (for testing only): POST /ai/test with { prompt } returns generated text. Remove or guard later.
```

---

## Step 10: Prompt templates

**Prompt for Claude:**
```
Create `backend/src/modules/ai/prompts/`:

Files:
- `post-generation.ts` — exports buildPostPrompt({ brand, products, platform, postType, tone, retrievedKnowledge, seasonalContext }): { system, user }
- `intent-classification.ts` — buildIntentPrompt({ messageText, conversationHistory }): { system, user, jsonSchema }
  - Output schema: { intent: enum, confidence: 0-1, requiresEscalation: bool, escalationReason?: string }
- `reply-generation.ts` — buildReplyPrompt({ messageText, intent, brand?, retrievedKnowledge, businessInfo, conversationHistory }): { system, user, jsonSchema }
  - Output schema: { reply: string, confidence: 0-1, suggestedAction: "send" | "escalate", reasoning: string }

Each prompt must:
- Include the marketing-playbook chunks in system prompt
- Be specific about cosmetics/skincare context
- Include brand voice instructions
- For Instagram posts: emphasize visual storytelling, 30-50 word captions, max 30 hashtags
- For Facebook: longer-form OK, less hashtag-heavy
- For replies: warm, helpful, never promise refunds/medical advice

Seed the database with these templates into PromptTemplate (version 1, active=true) on app boot via a SeederService.
```

---

## Step 11: Post generation service

**Prompt for Claude:**
```
Create `backend/src/modules/posts/post-generation.service.ts`:

generatePost({ brandId, platform, postType, count?, seasonalContext? }):
  1. Load brand + sample of products (random 5-10)
  2. RAG: search KnowledgeChunk for relevant marketing + brand chunks
  3. Build prompt via buildPostPrompt
  4. Call AiService.generateJSON with schema { caption: string, hashtags: string[], imagePrompt?: string }
  5. (Optional, behind feature flag) Generate image via Gemini-image or skip
  6. Create Post row with status=DRAFT, aiGenerated=true
  7. Return draft

PostsController:
- POST /posts/generate — body { brandId, platform, postType, count }
- GET /posts — list with filters (status, platform, brandId, dateRange)
- GET /posts/:id
- PATCH /posts/:id — edit content/hashtags/scheduledAt
- POST /posts/:id/approve — transitions DRAFT → SCHEDULED (requires scheduledAt) or PUBLISHED (immediate)
- POST /posts/:id/reject — REJECTED
- DELETE /posts/:id

Since autonomy is "auto-post", add a setting: `auto_approve_posts: true` (env or settings table). When generation completes and auto_approve is on, automatically transition DRAFT → SCHEDULED for the next available slot (use simple "post 1 per day at 10am IST per platform" logic for now — we'll improve in scheduler step).
```

---

# PHASE 4 — META INTEGRATION (FB + IG)

## Step 12: Meta Developer setup (manual)

**This is a manual step — Claude can't do this for you. Document it.**

**Prompt for Claude:**
```
Create `c:\Users\sathe\Page posting\docs\META_SETUP.md` documenting these steps for me to follow:

1. Go to developers.facebook.com → My Apps → Create App → "Business" type
2. Add products: "Facebook Login for Business", "Instagram Graph API", "Webhooks"
3. Permissions to request: pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_metadata, pages_messaging, instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_messages, business_management
4. Configure OAuth Redirect URI: http://localhost:3001/auth/meta/callback (and the ngrok URL once we set it up)
5. Webhooks setup — IG and Page subscriptions for: messages, messaging_postbacks, feed, comments, mentions
6. Generate app secret + verify token, paste into backend/.env
7. Important: App will be in Development Mode — only admins/testers see posts. App Review needed for production.
8. Convert my Instagram to a Business account if not already, and link to my Facebook Page.

Include screenshots placeholders and reference Meta's docs.
```

---

## Step 13: Meta OAuth flow

**Prompt for Claude:**
```
Create `backend/src/modules/meta/`:

1. MetaAuthController:
   - GET /auth/meta/start → redirects to https://www.facebook.com/v22.0/dialog/oauth with our app id, scopes, redirect_uri, state (CSRF token stored in HTTP-only cookie)
   - GET /auth/meta/callback → exchanges code for access token, gets long-lived token, fetches managed pages, fetches each page's IG business account, encrypts tokens and stores in SocialAccount

2. TokenEncryptionService — uses crypto-js AES with TOKEN_ENCRYPTION_KEY. Helpers: encrypt(plain), decrypt(cipher).

3. MetaApiService — wraps Graph API calls with the page's decrypted token:
   - listManagedPages(userToken)
   - getInstagramBusinessAccount(pageId, pageToken)
   - publishFacebookPost(pageId, pageToken, { message, imageUrl? })
   - publishInstagramPost(igUserId, pageToken, { caption, imageUrl }) — uses the two-step container flow
   - getPageMessages, getInstagramMessages, sendMessage, replyToComment
   - Centralized error handler that retries on rate limit (with backoff) and refreshes the long-lived token on expiry

4. SocialAccountsController:
   - GET /social-accounts — list connected accounts
   - DELETE /social-accounts/:id — disconnect
   - POST /social-accounts/:id/refresh — manually refresh token

Frontend:
- Add a "Connect Facebook & Instagram" button on the dashboard that opens /auth/meta/start in a new tab
- After callback, redirect back to /dashboard/connections page showing connected accounts
```

---

## Step 14: ngrok webhook setup

**Prompt for Claude:**
```
Create a webhooks module and document the ngrok flow:

1. `backend/src/modules/webhooks/`:
   - WebhooksController with:
     - GET /webhooks/meta — webhook verification (compares hub.verify_token to env META_VERIFY_TOKEN, returns hub.challenge)
     - POST /webhooks/meta — receives event, verifies signature using HMAC-SHA256 with app secret against X-Hub-Signature-256 header, then dispatches to WebhookProcessor (BullMQ job to avoid blocking the response — must return 200 within 20s)

2. WebhookProcessor service — handles event types:
   - "messages" (DM) — find/create Conversation, store inbound Message, enqueue reply job
   - "comments" — store as message-like event, optional auto-reply
   - "feed" — just log (post performance signal)

3. Document ngrok in `docs/META_SETUP.md`:
   - Install: `choco install ngrok` or download from ngrok.com
   - Auth: `ngrok config add-authtoken <token>`
   - Run: `ngrok http 3001`
   - Copy the https URL → paste as webhook callback URL in Meta App Dashboard
   - Update redirect_uri in Meta app to the ngrok URL + /auth/meta/callback
   - Re-do these whenever ngrok URL changes (free tier rotates) — or pay $8/mo for a static domain

Mark both webhook routes as @Public() so JWT doesn't block them.
```

---

# PHASE 5 — POSTING & SCHEDULING

## Step 15: BullMQ queue setup

**Prompt for Claude:**
```
Set up BullMQ infrastructure:

1. Create `backend/src/modules/queue/queue.module.ts` — registers BullModule with the global Redis connection from env
2. Define queues:
   - "post-publish" — publishes a scheduled Post to its platform
   - "incoming-message" — processes inbound webhook events
   - "outgoing-reply" — sends a generated reply
   - "analytics-sync" — pulls insights for published posts (run hourly)
3. Each queue has a Processor class with appropriate retry config (5 attempts, exponential backoff)
4. Add a BullBoard mount at /admin/queues (protected by JwtAuthGuard) so I can monitor jobs in dev
```

---

## Step 16: Post publisher worker

**Prompt for Claude:**
```
Create `backend/src/modules/posts/post-publish.processor.ts`:

When a "post-publish" job runs with payload { postId }:
1. Load Post + associated SocialAccount
2. Update Post.status = PUBLISHING
3. Decrypt access token
4. Call MetaApiService.publishFacebookPost or publishInstagramPost based on platform
5. On success: Post.status = PUBLISHED, platformPostId = result.id, publishedAt = now
6. On failure: status = FAILED, error = message; BullMQ retries automatically
7. Emit a dashboard notification event

Also create `backend/src/modules/scheduler/scheduler.service.ts`:
- @Cron('* * * * *') every minute, query Post where status=SCHEDULED AND scheduledAt <= now()
- Enqueue post-publish jobs for each
- Mark them as queued (add a `queuedAt` field or just use a transactional update so we don't double-enqueue)

When a Post is created with status=SCHEDULED and scheduledAt in the future, no immediate enqueue — the cron picks it up.

Frontend: on the "Drafts" page, add an "Approve & Schedule" button that lets me set a date/time and PATCH /posts/:id.
```

---

# PHASE 6 — AUTO-REPLY ENGINE

## Step 17: Incoming message processor

**Prompt for Claude:**
```
Create `backend/src/modules/conversations/`:

1. ConversationsService:
   - upsertConversation(socialAccountId, externalContactId, platform, contactName?)
   - addMessage(conversationId, direction, content, attachments?, platformMessageId?)
   - listConversations(filters: { escalated?, unread?, platform? })
   - getConversation(id) with full message history

2. Incoming-message processor (from queue/Step 15):
   When webhook receives a DM/comment:
   - Upsert Conversation
   - Add inbound Message
   - Enqueue an "outgoing-reply" job with conversationId + messageId

3. Outgoing-reply processor:
   - Load conversation history (last 10 messages)
   - Call AiService for intent classification (buildIntentPrompt)
   - If intent says requiresEscalation OR confidence < 0.6 → mark Conversation escalated=true, escalatedReason=..., do NOT send reply, emit admin notification
   - Otherwise: RAG search relevant knowledge → buildReplyPrompt → generate reply
   - If reply.confidence < 0.7 OR reply.suggestedAction === "escalate" → escalate
   - Otherwise: send via MetaApiService.sendMessage, store outbound Message with aiGenerated=true
   - On API error → escalate

4. ConversationsController:
   - GET /conversations — list (filter escalated=true for inbox)
   - GET /conversations/:id
   - POST /conversations/:id/messages — manual reply by admin (sends via Meta API, stores message)
   - POST /conversations/:id/resolve — clears escalated flag
```

---

## Step 18: Admin notifications

**Prompt for Claude:**
```
Create `backend/src/modules/notifications/`:

1. NotificationsService:
   - emit({ type, title, body, link?, severity }): persists a Notification row AND pushes to SSE stream
2. Notification Prisma model — id, type, title, body, link?, severity, read, createdAt
3. NotificationsController:
   - GET /notifications (paginated)
   - GET /notifications/stream (Server-Sent Events) — opens long-lived connection, pushes new notifications in real time
   - POST /notifications/:id/read
   - POST /notifications/read-all

4. Hook escalations: when ConversationsService marks a conversation escalated, call notificationsService.emit({ type: "ESCALATION", title: "Message needs your reply", link: "/inbox/<id>", severity: "warning" })

5. Hook post failures similarly.

Frontend:
- Add a bell icon in dashboard header (shadcn dropdown) with unread count
- Open EventSource to /notifications/stream on mount
- Show toasts (shadcn) for new notifications
```

---

# PHASE 7 — FRONTEND DASHBOARD

## Step 19: Dashboard shell

**Prompt for Claude:**
```
Build the protected dashboard layout in `frontend/src/app/(dashboard)/`:

- layout.tsx — sidebar nav with: Home, Brands, Calendar, Drafts, Inbox, Analytics, Settings. Top bar with notification bell + logout. Use shadcn Sheet for mobile drawer.
- page.tsx (Home) — 4 KPI cards: posts this week, reply rate, escalations open, top brand. Use shadcn Card.
- Set up React Query provider in a `Providers` component wrapping the app.
- Create `frontend/src/lib/queries.ts` with hooks: useBrands(), useProducts(brandId?), useConversations(filters), usePosts(filters), useNotifications().
```

---



---

## Step 21: Content calendar page

**Prompt for Claude:**
```
Build `frontend/src/app/(dashboard)/calendar/page.tsx`:

- Month view calendar (use react-big-calendar OR build with shadcn Calendar + custom grid)
- Posts grouped by scheduledAt date, colored by platform (FB blue, IG pink)
- Click a post → drawer with preview + edit (caption, hashtags, scheduledAt) + approve/reject buttons
- "Generate batch" button at top → dialog asking brand + count + date range → calls /posts/generate
- Drag-and-drop to reschedule (optional, can defer)
```

---

## Step 22: Inbox page

**Prompt for Claude:**
```
Build `frontend/src/app/(dashboard)/inbox/page.tsx`:

- Two columns: conversation list (left, default-filtered to escalated=true) and message thread (right)
- Top tabs: "Needs reply" (escalated) | "All" | "Resolved"
- Conversation list shows: contactName, last message preview, platform badge, time ago, unread dot
- Thread view: message bubbles (IN left, OUT right), AI-generated tag on bot replies, manual reply input at bottom
- Suggested-reply box: when an escalated conversation is opened, fetch the AI's draft (the one that wasn't auto-sent because confidence was low) and show it as a one-click "Send this" option
- "Mark resolved" button clears escalation
```

---

## Step 23: Drafts page

**Prompt for Claude:**
```
Build `frontend/src/app/(dashboard)/drafts/page.tsx`:

- Grid of post cards (status=DRAFT)
- Each card: brand badge, platform icon, caption preview, hashtags, image thumbnail
- Inline edit caption + hashtags
- Buttons per card: Approve & Schedule (date/time picker dialog) | Approve & Post Now | Reject | Regenerate
- "Auto-approve next 7 days" toggle at top — toggles a global setting that bypasses this page
```

---

## Step 24: Settings page

**Prompt for Claude:**
```
Build `frontend/src/app/(dashboard)/settings/page.tsx`:

Tabs:
- "Business" — business name, hours, contact, shipping info, refund policy (these feed into reply prompts)
- "Connections" — list connected FB/IG accounts, connect/disconnect buttons
- "Autonomy" — toggles: Auto-approve posts, Auto-reply, Confidence thresholds (sliders for escalation: intent < X, reply < Y)
- "AI" — model selector (Gemini Pro / Flash / OpenRouter model), test prompt button
- "Posting schedule" — default times per platform, frequency caps

All settings stored in a Settings table (single row) — create Prisma model + SettingsService for read/write.
```

---

# PHASE 8 — ANALYTICS

## Step 25: Insights sync + dashboard

**Prompt for Claude:**
```
1. Backend — `backend/src/modules/analytics/`:
   - InsightsSyncService: hourly cron, for each PUBLISHED post within last 30 days, calls Meta Graph API /insights endpoint to fetch reach, impressions, engagement, saves to AnalyticsSnapshot
   - AnalyticsController:
     - GET /analytics/overview?range=7d|30d|90d — aggregated KPIs
     - GET /analytics/top-posts?range=30d&limit=10
     - GET /analytics/by-brand?range=30d
     - GET /analytics/reply-stats — total replies, auto-sent rate, average response time, escalation rate

2. Frontend — `frontend/src/app/(dashboard)/analytics/page.tsx`:
   - Date range selector
   - Recharts line chart: posts published + engagement over time
   - Bar chart: brand performance
   - Reply quality stats (auto-reply success rate, avg confidence, escalation rate)
   - Top 10 posts table
```

---

# PHASE 9 — POLISH & DEPLOY (when MVP works locally)

## Step 26: Hardening

**Prompt for Claude:**
```
Hardening pass:

1. Add rate limiting (@nestjs/throttler) — global default 100 req/min, stricter on AI endpoints
2. Add structured logging (winston or pino) with request IDs
3. Add health endpoints: /health (basic), /health/ready (checks DB + Redis + Gemini)
4. Add Sentry SDK to both backend and frontend (free tier)
5. Add input validation everywhere — review DTOs
6. Add audit log: every Post status change, every connection event, every escalation → AuditLog table
7. Frontend: add error boundary + loading skeletons everywhere
8. Add e2e smoke tests for the critical paths: login, generate post, approve post, receive webhook (mocked)
```

---

## Step 27: Dockerize + deploy

**Prompt for Claude:**
```
Deployment setup:

1. Create `backend/Dockerfile` — multi-stage, builds prisma client, runs `node dist/main.js`
2. Create `frontend/Dockerfile` — multi-stage Next.js standalone output
3. Update `docker-compose.yml` to optionally run backend + frontend (for full local stack test)
4. Document Railway deployment in `docs/DEPLOYMENT.md`:
   - Create Railway project → add Postgres + Redis services → deploy backend service from /backend with env vars → run `npx prisma migrate deploy` on first boot via release command
   - Frontend deploys to Vercel from /frontend with NEXT_PUBLIC_API_URL pointing to Railway backend
   - Update Meta App redirect URIs and webhook callback URL to production domain
   - Configure custom domain on both
5. Create GitHub Actions workflow .github/workflows/ci.yml that runs typecheck + tests on PRs
```

---

## Step 28: WhatsApp (Phase 2)

**Prompt for Claude:**
```
Add WhatsApp Business Cloud API support:

1. Meta dashboard — add "WhatsApp" product, set up a WABA, get phone number ID + permanent access token
2. Extend SocialAccount enum + connection flow to WHATSAPP
3. WhatsAppApiService — wraps Cloud API: sendTextMessage, sendTemplate, sendMedia
4. Webhook handler — process incoming `messages` events from WhatsApp
5. Note: WhatsApp requires pre-approved Message Templates for any business-initiated message outside the 24-hour customer-service window. Build a Templates page in Settings to manage them.
6. Replies inside 24-hour window can be free-form — wire same auto-reply engine as FB/IG.
```

---

# Cost Estimate (monthly, at modest volume)

| Item | Cost |
|---|---|
| Gemini API (~500 generations + 50k embeddings) | ~$5–15 |
| Postgres + Redis on Railway | ~$10 |
| Vercel (Hobby) | Free |
| ngrok static domain (dev) | $8 |
| Cloudinary (free tier — 25GB) | Free |
| Meta APIs | Free |
| **Total** | **~$25–40** |

App Review takes weeks. Plan to develop in Test mode for several months.

---

# Order to follow

1. **Steps 1–5** (Foundation + Auth) — 1 day
2. **Steps 6–8** (Knowledge base + RAG) — 1–2 days
3. **Steps 9–11** (AI engine + post generation) — 2 days
4. **Steps 12–14** (Meta + webhooks) — 2–3 days (manual setup is the slow part)
5. **Steps 15–16** (Scheduling + publishing) — 1 day
6. **Steps 17–18** (Auto-reply + notifications) — 2 days
7. **Steps 19–24** (Frontend pages) — 3–4 days
8. **Step 25** (Analytics) — 1 day
9. **Steps 26–27** (Deploy) — 1 day
10. **Step 28** (WhatsApp Phase 2) — 2 days after MVP is stable

**Total realistic MVP build:** ~2-3 weeks of focused work.

---

# How to use this plan with Claude

For each step, paste the **exact prompt block** into a fresh Claude session (or continue the current one). Tell Claude which step number you're on. After it finishes, run/test the result before moving to the next step. If something breaks, share the error — don't move forward until that step is solid.
