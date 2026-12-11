import { Download, RefreshCw } from 'lucide-react';
import { openLicenseWebsite } from '@/shared/license/useLicense';
import { Button, Logo } from '@/shared/ui';
import { useInstallUpdate } from '../../api/useVersionPolicy';
import type { VersionStatus } from '../../api/versionPolicy.schema';

/**
 * Full-window block shown instead of the app when this build is below the
 * backend's minimum supported version. The only ways forward are updating
 * in place (signed, via the updater) or downloading the new build.
 */
export const UpdateRequired = ({ status }: { status: VersionStatus }) => {
  const install = useInstallUpdate();
  const target = status.latestVersion ?? status.minimumVersion;

  return (
    <main
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="update-required-title"
      aria-describedby="update-required-body"
      className="flex h-screen w-screen items-center justify-center bg-canvas p-6 text-fg"
    >
      <div className="flex w-full max-w-[440px] flex-col items-center gap-5 rounded-3xl border border-border bg-card p-8 text-center">
        <Logo size={36} />
        <h1
          id="update-required-title"
          className="font-display text-2xl font-semibold tracking-tight"
        >
          Update required
        </h1>
        <div
          id="update-required-body"
          className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground"
        >
          <p>
            {status.message ??
              'This version of Stackroost is no longer supported. Update to keep using it — your settings and data stay as they are.'}
          </p>
          <p className="font-mono text-xs">
            You have {status.currentVersion}
            {status.minimumVersion && <> · {status.minimumVersion} or later is required</>}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2">
          <Button
            variant="ember"
            size="lg"
            onClick={() => install.mutate()}
            disabled={install.isPending}
          >
            <RefreshCw
              className={install.isPending ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            {install.isPending ? 'Installing…' : target ? `Update to ${target}` : 'Update now'}
          </Button>
          <Button variant="ghost" size="lg" onClick={() => void openLicenseWebsite('download')}>
            <Download aria-hidden="true" />
            Download from the website
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Stackroost relaunches after updating. Running services keep running.
        </p>
      </div>
    </main>
  );
};
