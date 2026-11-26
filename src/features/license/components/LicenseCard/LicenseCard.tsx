import { useState } from 'react';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Field';
import { Panel } from '@/shared/ui/Panel';
import { formatTime } from '@/shared/lib/format';
import {
  openLicenseWebsite,
  useActivateLicense,
  useDeactivateLicense,
  useLicense,
  useRefreshLicense,
} from '@/shared/license';

/** Activate this Mac with the emailed key; show the plan and manage it on the website. */
export const LicenseCard = ({ className }: { className?: string }) => {
  const { data } = useLicense();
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
          : 'Subscribe on the website, then paste the key from your email to unlock Stackroost.'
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
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            activate.mutate(key, { onSuccess: () => setKey('') });
          }}
        >
          <Input
            aria-label="License key"
            placeholder="SR-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="min-w-[18rem] flex-1 font-mono"
          />
          <Button type="submit" size="sm" disabled={!key.trim() || activate.isPending}>
            {activate.isPending ? 'Activating…' : 'Activate'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openLicenseWebsite('pricing')}
          >
            See plans
          </Button>
        </form>
      )}
    </Panel>
  );
};
