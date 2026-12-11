import type { HeroTone } from '@/shared/ui/StatusHero';
import type { DoctorFinding } from '@/features/doctor/api/doctor.schema';

/** The one-line answer over a report. Honest about what helps speed: only
 * findings tagged `speed` are ever said to make the Mac faster. */
export function summarize(findings: DoctorFinding[]): {
  title: string;
  detail: string;
  tone: HeroTone;
} {
  const worth = findings.filter((f) => f.severity !== 'green');
  const speed = worth.filter((f) => f.tag === 'speed').length;
  const red = worth.some((f) => f.severity === 'red');
  if (worth.length === 0) {
    return {
      title: 'Your Mac looks healthy',
      detail: `${findings.length} check${findings.length === 1 ? '' : 's'} passed. Nothing needs you.`,
      tone: 'ok',
    };
  }
  const n = worth.length;
  return {
    title: `${n} thing${n === 1 ? '' : 's'} worth a look`,
    detail:
      speed > 0
        ? `${speed} would make your Mac faster. The rest free space or are good to know.`
        : 'None of them slow your Mac down. They free space or are good to know.',
    tone: red ? 'danger' : 'warn',
  };
}
