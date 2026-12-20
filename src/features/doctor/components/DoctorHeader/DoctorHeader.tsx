import { Download, HardDrive, History, Stethoscope, X } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/shared/ui/Button';
import { formatTime } from '@/shared/lib/format';
import { CMD, ipc } from '@/shared/tauri';
import { buildReport } from '@/features/doctor/utils/report';
import type { DoctorHeaderProps } from './DoctorHeader.types';

export const DoctorHeader = ({
  findings,
  subtitle,
  scanning,
  deepScanning,
  heroState,
  onScan,
  onDeepScan,
  onCancelScan,
  onCancelDeepScan,
  onOpenJournal,
}: DoctorHeaderProps) => {
  const exportReport = () => {
    void ipc(
      CMD.DOCTOR_EXPORT,
      { content: buildReport(findings, formatTime(Date.now())) },
      z.string(),
    )
      .then((path) => toast.success('Report saved to Desktop', { description: path }))
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : 'Export failed'));
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 pb-3">
      <p className="text-sm text-fg-muted tabular-nums">{subtitle}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          title="Every change the app has made"
          onClick={onOpenJournal}
        >
          <History className="h-4 w-4" />
          Past changes
        </Button>
        {findings.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            title="Save a markdown report to the Desktop"
            onClick={exportReport}
          >
            <Download className="h-4 w-4" />
            Save report
          </Button>
        )}
        {scanning || deepScanning ? (
          <Button variant="dangerOutline" onClick={deepScanning ? onCancelDeepScan : onCancelScan}>
            <X className="h-4 w-4" />
            Cancel
          </Button>
        ) : (
          !heroState && (
            <>
              <Button
                variant="secondary"
                onClick={onDeepScan}
                title="Slower: also sweeps node_modules and dev caches"
              >
                <HardDrive className="h-4 w-4" />
                Deep check
              </Button>
              <Button onClick={onScan}>
                <Stethoscope className="h-4 w-4" />
                Check again
              </Button>
            </>
          )
        )}
      </div>
    </header>
  );
};
