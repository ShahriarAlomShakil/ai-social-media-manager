# Meta (Facebook + Instagram) App Setup Guide

This guide walks you through creating and configuring your Meta developer app so the backend can authenticate with Facebook Pages and Instagram Business accounts.

**Meta Developer Docs:** https://developers.facebook.com/docs/  
**Graph API Explorer:** https://developers.facebook.com/tools/explorer/

---

## Prerequisites

- A personal Facebook account (used as the app admin)
- A Facebook Page you own or manage
- An Instagram account (will be converted to Business below)

---

## Step 1 — Create the App on developers.facebook.com

1. Go to [https://developers.facebook.com](https://developers.facebook.com) and log in.
2. Click **My Apps** (top right) → **Create App**.
3. When asked "What do you want your app to do?", select **Other**, then click **Next**.
4. For app type, select **Business**, then click **Next**.
5. Fill in:
   - **App name:** anything (e.g. `PagePosting Dev`)
   - **App contact email:** your email
   - **Business Account:** select your Business Portfolio or skip for now
6. Click **Create App**.

> **Screenshot placeholder:** `[screenshot: App creation — select Business type]`

---

## Step 2 — Add Required Products

Inside the app dashboard, scroll down to **Add Products to Your App** and add:

| Product | Click |
|---|---|
| **Facebook Login for Business** | Set Up |
| **Instagram Graph API** | Set Up |
| **Webhooks** | Set Up |

> **Screenshot placeholder:** `[screenshot: Dashboard — Add Products panel]`

---

## Step 3 — Configure Facebook Login for Business

1. In the left sidebar, go to **Facebook Login for Business** → **Settings**.
2. Under **Valid OAuth Redirect URIs**, add:
   ```
   http://localhost:3001/auth/meta/callback
   ```
3. Once you have an ngrok URL (Step 9), add it here too:
   ```
   https://<your-ngrok-subdomain>.ngrok-free.app/auth/meta/callback
   ```
4. Toggle **Login with the JavaScript SDK** → OFF (we use server-side OAuth).
5. Click **Save Changes**.

> **Screenshot placeholder:** `[screenshot: Facebook Login for Business — Valid OAuth Redirect URIs]`

---

## Step 4 — Request Permissions (Scopes)

1. In the left sidebar, go to **App Review** → **Permissions and Features**.
2. Search for and click **Request Access** for each permission below:

| Permission | Purpose |
|---|---|
| `pages_show_list` | List Pages the user manages |
| `pages_read_engagement` | Read Page posts, comments, reactions |
| `pages_manage_posts` | Publish and schedule posts to a Page |
| `pages_manage_metadata` | Read Page metadata and settings |
| `pages_messaging` | Send and receive Facebook Page messages |
| `instagram_basic` | Read IG profile and media |
| `instagram_content_publish` | Post photos/videos to Instagram |
| `instagram_manage_comments` | Read and reply to IG comments |
| `instagram_manage_messages` | Read and reply to IG DMs |
| `business_management` | Access Business Manager assets |

> While in **Development Mode** these permissions work only for app admins/testers — no App Review needed yet.

> **Screenshot placeholder:** `[screenshot: Permissions and Features — list with Request Access buttons]`

---

## Step 5 — Set Up Webhooks

### 5a — Page Webhook

1. Left sidebar → **Webhooks** → **Add Callback URL**.
2. Set:
   - **Callback URL:** `https://<your-ngrok-subdomain>.ngrok-free.app/webhooks/meta`
   - **Verify Token:** use the same value you'll put in `META_VERIFY_TOKEN` (see Step 7)
3. Click **Verify and Save**.
4. Go to the **Page** object tab and subscribe to:
   - `messages`
   - `messaging_postbacks`
   - `feed`

### 5b — Instagram Webhook

1. Still in **Webhooks**, go to the **Instagram** object tab.
2. Subscribe to:
   - `messages`
   - `messaging_postbacks`
   - `comments`
   - `mentions`

> **Screenshot placeholder:** `[screenshot: Webhooks — Page subscriptions checked]`

> **Note:** Webhooks require a publicly reachable HTTPS URL. Use ngrok for local dev (see Step 9).

---

## Step 6 — Get Your App ID and App Secret

1. Left sidebar → **App Settings** → **Basic**.
2. Copy **App ID** — this is your `META_APP_ID`.
3. Click **Show** next to **App Secret**, enter your Facebook password, and copy it — this is your `META_APP_SECRET`.

> **Screenshot placeholder:** `[screenshot: App Settings → Basic — App ID and App Secret fields]`

---

## Step 7 — Update `backend/.env`

Open [backend/.env](../backend/.env) and fill in the three Meta fields:

```dotenv
# --- Meta (Facebook + Instagram) ---
META_APP_ID=<paste App ID here>
META_APP_SECRET=<paste App Secret here>
META_VERIFY_TOKEN=<invent a random string, e.g. my_verify_token_abc123>
```

**Also fill in the token encryption key** (needed to store user access tokens):

```dotenv
# Generate a 32-byte hex string:
# Run in terminal:  openssl rand -hex 32
TOKEN_ENCRYPTION_KEY=<paste 32-byte hex here>
```

---

## Step 8 — Convert Instagram to a Business Account & Link to Facebook Page

1. Open the **Instagram** mobile app → go to your profile.
2. Tap the hamburger menu → **Settings and Privacy** → **Account type and tools**.
3. Tap **Switch to Professional Account** → **Business**.
4. Follow the prompts; when asked, link it to your **Facebook Page**.

> If already a Business/Creator account, go to **Settings** → **Account** → **Linked Accounts** → **Facebook** and connect your Page.

> **Screenshot placeholder:** `[screenshot: Instagram — Switch to Professional Account flow]`

---

## Step 9 — Set Up ngrok for Local Webhooks

Webhooks and OAuth redirects need a public HTTPS URL during development.

### Install ngrok

**Option A — Chocolatey (Windows):**
```powershell
choco install ngrok
```

**Option B — Download directly:**  
https://ngrok.com/download — unzip and place `ngrok.exe` somewhere on your PATH.

**Option C — npm wrapper:**
```bash
npm install -g @ngrok/ngrok
```

### Authenticate (one-time)

Sign up at https://ngrok.com, then grab your auth token from the dashboard:

```bash
ngrok config add-authtoken <your-auth-token>
```

### Run the tunnel

```bash
ngrok http 3001
```

Copy the `https://` URL ngrok gives you (e.g. `https://abc123.ngrok-free.app`) and:

1. Add `https://abc123.ngrok-free.app/auth/meta/callback` to the **Valid OAuth Redirect URIs** in Step 3.
2. Update the Webhook **Callback URL** in Step 5 to `https://abc123.ngrok-free.app/webhooks/meta`.

> **Free-tier caveat:** The URL rotates every time ngrok restarts. You must re-paste the new URL into both places above after each restart. A paid ngrok account ($8/mo) gives you a static domain that never changes.

---

## Step 10 — Add Yourself as a Test User (Development Mode)

While the app is in **Development Mode**, only app roles (Admin, Developer, Tester) can authorize it.

1. Left sidebar → **Roles** → **Roles**.
2. Under **Testers**, click **Add Testers** and add any Facebook accounts that need to test.
3. Those users must accept the invite at [https://developers.facebook.com/apps](https://developers.facebook.com/apps) under **Notifications**.

> **Screenshot placeholder:** `[screenshot: Roles — Testers section with Add Testers button]`

---

## Step 11 — App Review (Production Only)

Before real users (non-admins) can authorize your app, you must submit for **App Review**:

1. Left sidebar → **App Review** → **Requests**.
2. For each advanced permission (`pages_manage_posts`, `instagram_content_publish`, etc.), create a request and provide:
   - A screencast demo of the feature
   - A privacy policy URL
   - Business verification
3. Submit — review typically takes 5–10 business days.

> You do **not** need this to test locally — Development Mode is enough for now.

---

## Quick Reference: What Goes Where

| Value | Where to find it | Where it goes |
|---|---|---|
| App ID | App Settings → Basic | `META_APP_ID` in `backend/.env` |
| App Secret | App Settings → Basic → Show | `META_APP_SECRET` in `backend/.env` |
| Verify Token | You invent it | `META_VERIFY_TOKEN` in `backend/.env` and in the Webhooks Callback URL form |
| OAuth Redirect URI | You configure it | Facebook Login for Business → Valid OAuth Redirect URIs |
| ngrok URL | `ngrok http 3001` output | Webhook Callback URL + OAuth Redirect URI |

---

## Useful Links

- [Meta App Dashboard](https://developers.facebook.com/apps)
- [Graph API Reference](https://developers.facebook.com/docs/graph-api)
- [Instagram Graph API Overview](https://developers.facebook.com/docs/instagram-api)
- [Webhooks Overview](https://developers.facebook.com/docs/graph-api/webhooks)
- [Facebook Login for Business](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business)
- [App Review & Permissions](https://developers.facebook.com/docs/app-review)
