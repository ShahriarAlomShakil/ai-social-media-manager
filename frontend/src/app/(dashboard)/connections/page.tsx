'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  listSocialAccounts,
  disconnectSocialAccount,
  refreshSocialAccountToken,
  connectMetaUrl,
  type SocialAccount,
} from '@/lib/social-accounts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const PLATFORM_LABEL: Record<string, string> = {
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
  WHATSAPP: 'WhatsApp',
};

export default function ConnectionsPage() {
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (searchParams.get('success')) {
      setBanner({ type: 'success', message: 'Facebook & Instagram connected successfully.' });
    } else if (searchParams.get('error')) {
      setBanner({ type: 'error', message: 'Connection was denied or failed. Please try again.' });
    }
  }, [searchParams]);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      setAccounts(await listSocialAccounts());
    } finally {
      setLoading(false);
    }
  }

  function handleConnect() {
    window.open(connectMetaUrl(), '_blank', 'noopener,noreferrer');
  }

  async function handleDisconnect(id: string) {
    setActionId(id);
    try {
      await disconnectSocialAccount(id);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    } catch {
      setBanner({ type: 'error', message: 'Failed to disconnect account.' });
    } finally {
      setActionId(null);
    }
  }

  async function handleRefresh(id: string) {
    setActionId(id);
    try {
      await refreshSocialAccountToken(id);
      setBanner({ type: 'success', message: 'Token refreshed successfully.' });
      await load();
    } catch {
      setBanner({ type: 'error', message: 'Failed to refresh token.' });
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Connected Accounts</h1>
        <Button onClick={handleConnect}>Connect Facebook &amp; Instagram</Button>
      </div>

      {banner && (
        <div
          className={`rounded-md px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200'
              : 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200'
          }`}
        >
          {banner.message}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : accounts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No connected accounts yet. Click &ldquo;Connect Facebook &amp; Instagram&rdquo; to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {accounts.map((account) => (
            <Card key={account.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{account.name}</CardTitle>
                    <Badge variant="outline">{PLATFORM_LABEL[account.platform] ?? account.platform}</Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={actionId === account.id}
                      onClick={() => handleRefresh(account.id)}
                    >
                      Refresh token
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={actionId === account.id}
                      onClick={() => handleDisconnect(account.id)}
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <p>Connected: {new Date(account.connectedAt).toLocaleDateString()}</p>
                {account.lastSyncedAt && (
                  <p>Last synced: {new Date(account.lastSyncedAt).toLocaleDateString()}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
