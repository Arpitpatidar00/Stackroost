import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Field';
import { Panel } from '@/shared/ui/Panel';
import { formatTime } from '@/shared/lib/format';
import {
  cancelConnectLicense,
  openLicenseWebsite,
  useActivateLicense,
  useConnectLicense,
  useDeactivateLicense,
  useLicense,
  useRefreshLicense,
} from '@/shared/license';

/** Unlock this Mac with Google (or the emailed key); show the plan and manage it on the website. */
export const LicenseCard = ({ className }: { className?: string }) => {
  const { data } = useLicense();
  const connect = useConnectLicense();
  const activate = useActivateLicense();
  const refresh = useRefreshLicense();
  const deactivate = useDeactivateLicense();
  const [key, setKey] = useState('');

  if (!data) return null;

  return (
    <Panel
      title="License"
      subtitle={
        data.plan
          ? 'Your plan decides which features are on. Stackroost checks it offline and renews it in the background.'
          : 'Sign in to unlock Stackroost. New here? Signing in creates your account.'
      }
      className={className}
      action={data.plan ? <Badge variant="neutral">{data.plan}</Badge> : undefined}
    >
      {data.activated ? (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-fg-muted">
            {data.plan && data.expiresAt
              ? `Active. Next check due by ${formatTime(data.expiresAt * 1000)}.`
              : 'This Mac is activated, but there is no active subscription right now.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate()}
            >
              {refresh.isPending ? 'Checking…' : 'Check my plan'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void openLicenseWebsite('account')}>
              Manage subscription
            </Button>
            <Button
              variant="dangerOutline"
              size="sm"
              disabled={deactivate.isPending}
              onClick={() => deactivate.mutate()}
            >
              Remove from this Mac
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-4">
          {connect.isPending ? (
            <div className="flex flex-wrap items-center gap-3">
              <p role="status" className="text-sm text-fg-muted">
                Finish signing in in your browser, then choose “Connect this Mac”.
              </p>
              <Button variant="outline" size="sm" onClick={() => void cancelConnectLicense()}>
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => connect.mutate()}>
                Continue with Google
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void openLicenseWebsite('pricing')}
              >
                See plans
              </Button>
            </div>
          )}
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              activate.mutate(key, { onSuccess: () => setKey('') });
            }}
          >
            <Input
              aria-label="License key"
              placeholder="Or paste a license key: SR-XXXXX-…"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="min-w-[18rem] flex-1 font-mono"
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={!key.trim() || activate.isPending}
            >
              {activate.isPending ? 'Activating…' : 'Activate'}
            </Button>
          </form>
        </div>
      )}
    </Panel>
  );
};
