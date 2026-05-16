'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { getSettings, updateSettings, type AppSettings } from '@/lib/settings';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
        {n}
      </span>
      <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>
    </div>
  );
}

function SetupGuide() {
  const [open, setOpen] = useState(false);

  return (
    <Card className="border-dashed">
      <button
        type="button"
        className="flex w-full items-center justify-between px-6 py-4 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="font-medium text-sm">How to get these credentials — step-by-step guide</span>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <CardContent className="pt-0 space-y-6">
          <Separator />

          {/* Part 1 */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Part 1 — Create a Meta App</h3>
            <div className="space-y-2.5">
              <Step n={1}>
                Go to{' '}
                <a
                  href="https://developers.facebook.com/apps"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-primary underline underline-offset-2"
                >
                  developers.facebook.com/apps <ExternalLink className="h-3 w-3" />
                </a>{' '}
                and sign in with your Facebook account.
              </Step>
              <Step n={2}>
                Click <strong>Create App</strong>. When asked for a use-case, choose{' '}
                <strong>Other</strong>, then <strong>Business</strong>.
              </Step>
              <Step n={3}>
                Give your app a name (e.g. <em>PagePost Manager</em>), enter your contact email,
                and optionally attach it to your Business Portfolio. Click <strong>Create App</strong>.
              </Step>
            </div>
          </div>

          <Separator />

          {/* Part 2 */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Part 2 — Get your App ID &amp; App Secret</h3>
            <div className="space-y-2.5">
              <Step n={4}>
                In the left sidebar go to <strong>App Settings → Basic</strong>.
              </Step>
              <Step n={5}>
                Copy the <strong>App ID</strong> at the top of the page — paste it into the{' '}
                <em>App ID</em> field above.
              </Step>
              <Step n={6}>
                Click <strong>Show</strong> next to <em>App Secret</em>, confirm with your password,
                then copy it and paste it into the <em>App Secret</em> field above.
              </Step>
            </div>
          </div>

          <Separator />

          {/* Part 3 */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Part 3 — Add the Facebook Login &amp; Pages products</h3>
            <div className="space-y-2.5">
              <Step n={7}>
                From the left sidebar click <strong>Add Product</strong>. Find{' '}
                <strong>Facebook Login for Business</strong> and click <strong>Set up</strong>.
              </Step>
              <Step n={8}>
                Also add <strong>Messenger</strong> (for inbox / auto-reply) and{' '}
                <strong>Instagram</strong> (for IG posting) using the same Add Product flow.
              </Step>
              <Step n={9}>
                Under <strong>Facebook Login for Business → Settings</strong>, add your ngrok
                callback URL as a <em>Valid OAuth Redirect URI</em>:{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  https://&lt;your-ngrok-id&gt;.ngrok-free.app/auth/meta/callback
                </code>
              </Step>
            </div>
          </div>

          <Separator />

          {/* Part 4 */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Part 4 — Set up the Webhook &amp; Verify Token</h3>
            <div className="space-y-2.5">
              <Step n={10}>
                Choose any secret string as your <strong>Webhook Verify Token</strong> — for example{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">pagepost_wh_secret_123</code>.
                Paste it into the <em>Webhook Verify Token</em> field above and hit{' '}
                <strong>Save credentials</strong> first.
              </Step>
              <Step n={11}>
                In your Meta app go to <strong>Webhooks</strong> (left sidebar). Click{' '}
                <strong>Add Callback URL</strong> and enter:
                <br />
                <code className="mt-1 block rounded bg-muted px-2 py-1.5 text-xs">
                  https://&lt;your-ngrok-id&gt;.ngrok-free.app/webhooks/meta
                </code>
              </Step>
              <Step n={12}>
                In the <em>Verify Token</em> field on Meta&apos;s side, paste the exact same string
                you saved above. Click <strong>Verify and Save</strong>. Meta will call your backend
                — if the tokens match, the webhook is confirmed.
              </Step>
              <Step n={13}>
                Still on the Webhooks page, subscribe to these events:{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">messages</code>,{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">feed</code>,{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">comments</code>.
              </Step>
            </div>
          </div>

          <Separator />

          {/* Part 5 */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Part 5 — Connect your Page</h3>
            <div className="space-y-2.5">
              <Step n={14}>
                Once credentials are saved, go to the{' '}
                <strong>Connections</strong> page in the sidebar and click{' '}
                <strong>Connect Facebook &amp; Instagram</strong>. This starts the OAuth flow that
                grants your app access to your Pages and Instagram accounts.
              </Step>
              <Step n={15}>
                Select the Facebook Page(s) you want to manage and approve the requested permissions.
                You will be redirected back and your accounts will appear in the Connections list.
              </Step>
            </div>
          </div>

          <div className="rounded-md bg-amber-50 dark:bg-amber-950 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            <strong>Dev mode note:</strong> While your app is in Development mode only you (the app
            admin) can grant permissions. To go live you must submit the app for Meta review and
            switch it to Live mode.
          </div>
        </CardContent>
      )}
    </Card>
  );
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [appId, setAppId] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const [openrouterKey, setOpenrouterKey] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [aiSaveState, setAiSaveState] = useState<SaveState>('idle');
  const [aiErrorMsg, setAiErrorMsg] = useState('');

  const [autoReply, setAutoReply] = useState(false);

  useEffect(() => {
    getSettings()
      .then((s) => {
        setSettings(s);
        setAppId(s.metaAppId ?? '');
        setVerifyToken(s.metaVerifyToken ?? '');
        setAutoReply(s.autoReply);
        setAiModel(s.aiModel ?? '');
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSaveMeta(e: React.FormEvent) {
    e.preventDefault();
    setSaveState('saving');
    setErrorMsg('');
    try {
      const payload: Parameters<typeof updateSettings>[0] = {
        metaAppId: appId.trim() || undefined,
        metaVerifyToken: verifyToken.trim() || undefined,
      };
      if (appSecret.trim()) {
        payload.metaAppSecret = appSecret.trim();
      }
      const updated = await updateSettings(payload);
      setSettings(updated);
      setAppSecret('');
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 3000);
    } catch {
      setErrorMsg('Failed to save — make sure the backend is running.');
      setSaveState('error');
    }
  }

  async function handleSaveAi(e: React.FormEvent) {
    e.preventDefault();
    setAiSaveState('saving');
    setAiErrorMsg('');
    try {
      const payload: Parameters<typeof updateSettings>[0] = { autoReply };
      if (openrouterKey.trim()) payload.openrouterApiKey = openrouterKey.trim();
      if (aiModel.trim()) payload.aiModel = aiModel.trim();
      const updated = await updateSettings(payload);
      setSettings(updated);
      setAutoReply(updated.autoReply);
      setAiModel(updated.aiModel ?? '');
      setOpenrouterKey('');
      setAiSaveState('saved');
      setTimeout(() => setAiSaveState('idle'), 3000);
    } catch {
      setAiErrorMsg('Failed to save — make sure the backend is running.');
      setAiSaveState('error');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Configure your Facebook &amp; Instagram integration</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>AI Settings</CardTitle>
          <CardDescription>
            Configure automatic AI replies to incoming messages and the OpenRouter API key.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveAi} className="space-y-4">
            {/* Auto-reply toggle */}
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium">Auto-reply to messages</Label>
                <p className="text-xs text-muted-foreground">
                  AI automatically replies to incoming DMs and comments without human intervention.
                  Messages with low confidence are still escalated to Inbox for review.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoReply}
                onClick={() => setAutoReply((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  autoReply ? 'bg-primary' : 'bg-input'
                }`}
              >
                <span
                  className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform ${
                    autoReply ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <Separator />

            <div className="space-y-1.5">
              <Label htmlFor="openrouter-key">
                OpenRouter API Key
                {settings?.openrouterApiKeySet && (
                  <span className="ml-2 text-xs font-normal text-green-600 dark:text-green-400">
                    ✓ currently set
                  </span>
                )}
              </Label>
              <Input
                id="openrouter-key"
                type="password"
                placeholder={
                  settings?.openrouterApiKeySet
                    ? '••••••••  (leave blank to keep current)'
                    : 'sk-or-…'
                }
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                autoComplete="new-password"
              />
              <p className="text-xs text-muted-foreground">
                Used for auto-reply and the &quot;AI suggest&quot; button in Inbox. Get your key at{' '}
                <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                  openrouter.ai/keys
                </a>
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ai-model">AI Model</Label>
              <Input
                id="ai-model"
                placeholder="anthropic/claude-haiku-4-5-20251001"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                OpenRouter model ID used for replies and post generation. Browse models at{' '}
                <a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                  openrouter.ai/models
                </a>
              </p>
            </div>

            {aiSaveState === 'error' && (
              <p className="text-sm text-red-600 dark:text-red-400">{aiErrorMsg}</p>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={aiSaveState === 'saving'}>
                {aiSaveState === 'saving' ? 'Saving…' : 'Save AI settings'}
              </Button>
              {aiSaveState === 'saved' && (
                <span className="text-sm text-green-600 dark:text-green-400">Saved successfully</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <SetupGuide />

      <Card>
        <CardHeader>
          <CardTitle>Facebook App Credentials</CardTitle>
          <CardDescription>
            These values override the <code className="text-xs">META_APP_ID</code>,{' '}
            <code className="text-xs">META_APP_SECRET</code>, and{' '}
            <code className="text-xs">META_VERIFY_TOKEN</code> environment variables.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveMeta} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="meta-app-id">App ID</Label>
              <Input
                id="meta-app-id"
                placeholder="123456789012345"
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Your Facebook App ID — visible in App Settings → Basic</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="meta-app-secret">
                App Secret
                {settings?.metaAppSecretSet && (
                  <span className="ml-2 text-xs font-normal text-green-600 dark:text-green-400">
                    ✓ currently set
                  </span>
                )}
              </Label>
              <Input
                id="meta-app-secret"
                type="password"
                placeholder={settings?.metaAppSecretSet ? '••••••••  (leave blank to keep current)' : 'Paste your app secret'}
                value={appSecret}
                onChange={(e) => setAppSecret(e.target.value)}
                autoComplete="new-password"
              />
              <p className="text-xs text-muted-foreground">Never shown again after saving</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="meta-verify-token">Webhook Verify Token</Label>
              <Input
                id="meta-verify-token"
                placeholder="my_custom_verify_token"
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                A secret string you choose — must match exactly what you enter in Meta&apos;s Webhook settings
              </p>
            </div>

            {saveState === 'error' && (
              <p className="text-sm text-red-600 dark:text-red-400">{errorMsg}</p>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={saveState === 'saving'}>
                {saveState === 'saving' ? 'Saving…' : 'Save credentials'}
              </Button>
              {saveState === 'saved' && (
                <span className="text-sm text-green-600 dark:text-green-400">Saved successfully</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
