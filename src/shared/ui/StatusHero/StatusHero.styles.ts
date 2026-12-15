import { cva, type VariantProps } from 'class-variance-authority';

/** The round icon badge; the tone is also spelled out in the title, never colour alone. */
export const heroIconStyles = cva(
  'flex size-12 shrink-0 items-center justify-center rounded-full [&_svg]:size-[22px]',
  {
    variants: {
      tone: {
        ok: 'bg-success-soft text-success',
        warn: 'bg-warning-soft text-warning',
        danger: 'bg-danger-soft text-destructive',
        info: 'bg-info-soft text-info',
        ember: 'bg-ember-soft text-ember-text',
        neutral: 'bg-list text-fg-muted',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type HeroTone = NonNullable<VariantProps<typeof heroIconStyles>['tone']>;
