import { useState, useMemo } from 'react';
import {
  AppWindow,
  Search,
  Trash2,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  RotateCw,
} from 'lucide-react';
import { formatBytes } from '@/shared/lib/format';
import { Button } from '@/shared/ui/Button';
import { Badge } from '@/shared/ui/Badge';
import { Card } from '@/features/maclean/components/Card';
import { useUninstallerScan, useUninstallApp } from '@/features/maclean/api/useStorageTools';
import type { InstalledApp, AppArtifact } from '@/features/maclean/api/maclean.schema';

const kindLabels: Record<string, string> = {
  bundle: 'App Bundle',
  application_support: 'Application Support',
  caches: 'Caches & Logs',
  preferences: 'Preferences (.plist)',
  containers: 'App Container',
  group_containers: 'Group Container',
  saved_state: 'Saved State',
  http_storage: 'HTTP Storage',
  web_kit: 'WebKit State',
  launch_agent: 'LaunchAgent',
  logs: 'Logs',
};

export const AppUninstaller = () => {
  const [hasScanned, setHasScanned] = useState(false);
  const { data: report, isFetching, refetch } = useUninstallerScan(hasScanned);
  const uninstallMutation = useUninstallApp();

  const [search, setSearch] = useState('');
  const [expandedApp, setExpandedApp] = useState<string | null>(null);
  const [selectedArtifacts, setSelectedArtifacts] = useState<Record<string, Set<string>>>({});

  const handleStartScan = () => {
    setHasScanned(true);
    void refetch();
  };

  const apps = useMemo(() => report?.apps ?? [], [report?.apps]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) => a.name.toLowerCase().includes(q) || a.bundleId.toLowerCase().includes(q),
    );
  }, [apps, search]);

  const toggleArtifact = (bundleId: string, path: string) => {
    setSelectedArtifacts((prev) => {
      const current = new Set(prev[bundleId] ?? []);
      if (current.has(path)) {
        current.delete(path);
      } else {
        current.add(path);
      }
      return { ...prev, [bundleId]: current };
    });
  };

  const handleUninstall = (app: InstalledApp) => {
    // If user customized selection, use it; otherwise all artifacts
    const selectedSet = selectedArtifacts[app.bundleId];
    const targets = selectedSet
      ? Array.from(selectedSet)
      : app.artifacts.map((a: AppArtifact) => a.path);

    uninstallMutation.mutate(
      {
        appPath: app.appPath,
        artifactPaths: targets,
      },
      {
        onSuccess: () => {
          setExpandedApp(null);
          void refetch();
        },
      },
    );
  };

  return (
    <Card
      title="Application uninstaller"
      aside={
        <div className="flex items-center gap-2">
          {hasScanned && (
            <Button
              variant="ghost"
              size="sm"
              disabled={isFetching}
              onClick={() => void refetch()}
              className="h-7 text-xs"
            >
              <RotateCw className={`mr-1 h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Rescan
            </Button>
          )}
          <span className="text-xs text-fg-muted">
            Find and cleanly trash applications and their associated Library data
          </span>
        </div>
      }
    >
      {!hasScanned ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-ember-soft text-ember-text">
            <AppWindow className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-fg">Discover Installed Applications</h3>
          <p className="mt-1 max-w-md text-xs text-fg-muted">
            Inspect all third-party applications in /Applications and ~/Applications along with
            their hidden Application Support, Caches, Preferences, and Container files.
          </p>
          <Button
            variant="default"
            size="sm"
            onClick={handleStartScan}
            disabled={isFetching}
            className="mt-4"
          >
            Scan Installed Apps
          </Button>
        </div>
      ) : isFetching ? (
        <div className="py-10 text-center text-xs text-fg-muted">
          Scanning installed applications and correlating Library footprints…
        </div>
      ) : apps.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <CheckCircle2 className="mb-2 h-8 w-8 text-success" />
          <p className="text-sm font-medium text-fg">No Third-Party Apps Found</p>
          <p className="mt-1 text-xs text-fg-muted">
            No removable third-party application bundles detected.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Search bar */}
          <div className="relative mb-2">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-fg-muted" />
            <input
              type="text"
              placeholder="Search apps by name or bundle identifier…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="focus:border-border-focus w-full rounded-lg border border-border bg-card py-2 pr-4 pl-9 text-xs text-fg placeholder:text-fg-muted focus:outline-none"
            />
          </div>

          <div className="divide-y divide-border">
            {filteredApps.map((app) => {
              const isExpanded = expandedApp === app.bundleId;
              const selectedSet =
                selectedArtifacts[app.bundleId] ??
                new Set(app.artifacts.map((a: AppArtifact) => a.path));

              const selectedBytes = app.artifacts
                .filter((a: AppArtifact) => selectedSet.has(a.path))
                .reduce((acc: number, a: AppArtifact) => acc + a.sizeBytes, 0);

              return (
                <div key={app.bundleId} className="py-2.5">
                  <div className="flex items-center justify-between gap-3 rounded px-2 py-1.5 transition-colors hover:bg-muted/40">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedApp(isExpanded ? null : app.bundleId)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="text-fg-muted" aria-hidden="true">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-fg">
                              {app.name}
                            </span>
                            {app.version && (
                              <Badge variant="neutral" className="text-[10px]">
                                v{app.version}
                              </Badge>
                            )}
                            <span className="text-[10px] text-fg-muted">
                              ({app.artifacts.length} items)
                            </span>
                          </div>
                          <p className="truncate font-mono text-[11px] text-fg-muted">
                            {app.bundleId}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold text-fg tabular-nums">
                        {formatBytes(app.totalSizeBytes)}
                      </span>
                    </button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUninstall(app)}
                      disabled={uninstallMutation.isPending}
                      title="Uninstall and move to Trash"
                      className="h-7 shrink-0 px-2 text-xs text-danger hover:bg-danger/10"
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Uninstall
                    </Button>
                  </div>

                  {/* Expanded Artifact Breakdown */}
                  {isExpanded && (
                    <div className="mt-2 ml-7 rounded-lg border border-border bg-muted/60 p-3">
                      <div className="mb-2 flex items-center justify-between text-xs text-fg-muted">
                        <span>Select components to include in uninstallation:</span>
                        <span className="font-semibold text-fg">
                          Selected: {formatBytes(selectedBytes)}
                        </span>
                      </div>

                      <div className="divide-y divide-border/40">
                        {app.artifacts.map((art: AppArtifact) => {
                          const isChecked = selectedSet.has(art.path);
                          return (
                            <div
                              key={art.path}
                              className="flex items-center justify-between py-1.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2 pr-3">
                                <input
                                  type="checkbox"
                                  id={`art-${art.path}`}
                                  checked={isChecked}
                                  onChange={() => toggleArtifact(app.bundleId, art.path)}
                                  className="h-3.5 w-3.5 rounded border-border text-ember-text focus:ring-ember"
                                />
                                <div className="min-w-0">
                                  <label
                                    htmlFor={`art-${art.path}`}
                                    className="cursor-pointer font-medium text-fg"
                                  >
                                    {kindLabels[art.kind] ?? art.kind}
                                  </label>
                                  <p
                                    className="truncate font-mono text-[10px] text-fg-muted"
                                    title={art.path}
                                  >
                                    {art.path}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                                {formatBytes(art.sizeBytes)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex justify-end">
                        <Button
                          variant="default"
                          size="sm"
                          disabled={selectedBytes === 0 || uninstallMutation.isPending}
                          onClick={() => handleUninstall(app)}
                          className="h-7 bg-danger text-xs text-white hover:bg-danger/90"
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          Trash Selected ({formatBytes(selectedBytes)})
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
};
