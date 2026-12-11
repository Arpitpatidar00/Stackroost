import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { heroIconStyles, type HeroTone } from './StatusHero.styles';

export interface StatusHeroProps {
  icon: LucideIcon;
  tone?: HeroTone;
  /** The one-line answer to "what is going on here?" */
  title: ReactNode;
  /** One plain sentence: why, or what to do next. */
  detail?: ReactNode;
  /** The screen's main action (and at most one secondary one). */
  actions?: ReactNode;
  className?: string;
}

/** The card every page opens with: one answer, one reason, one main action. */
export const StatusHero = ({
  icon: Icon,
  tone,
  title,
  detail,
  actions,
  className,
}: StatusHeroProps) => (
  <section
    className={cn(
      'flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl px-6 py-5 shadow-edge glass',
      className,
    )}
  >
    <span className={heroIconStyles({ tone })} aria-hidden>
      <Icon />
    </span>
    <div className="min-w-0 flex-[1_1_280px]">
      <h2 className="font-display text-xl font-semibold tracking-tight text-fg">{title}</h2>
      {detail && <p className="mt-1 text-sm text-fg-muted">{detail}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
  </section>
);
