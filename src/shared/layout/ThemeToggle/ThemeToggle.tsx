import type React from 'react';
import { Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/shared/lib/cn';
import { useThemeTransition } from './useThemeTransition';

/** Same curve as the page reveal, so the icon and the theme land together. */
const ICON_MOTION = { duration: 0.42, ease: [0.32, 0.72, 0, 1] } as const;

interface ThemeToggleProps {
  className?: string;
}

/** Header quick toggle between light/dark; the new theme floods out from it. */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className }) => {
  const { toggleTheme, isDark } = useThemeTransition();

  return (
    <button
      type="button"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={(e) => toggleTheme(e.currentTarget)}
      className={cn(
        'relative flex size-9 items-center justify-center rounded-full',
        'border border-border/60 bg-secondary/80 text-fg',
        'shadow-sm backdrop-blur-md transition-[background-color,color,transform] duration-200 ease-out',
        'hover:bg-accent hover:text-accent-foreground',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'cursor-pointer overflow-hidden active:scale-[0.92]',
        className,
      )}
    >
      {/* Subtle liquid sheen gradient */}
      <span
        className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-br from-white/15 to-transparent opacity-60"
        aria-hidden="true"
      />

      {/* Icon morph, timed with the page reveal */}
      <AnimatePresence mode="popLayout" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ scale: 0.6, rotate: -90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={{ scale: 0.6, rotate: 90, opacity: 0 }}
            transition={ICON_MOTION}
            className="flex items-center justify-center text-ember"
          >
            <Sun className="size-4.5 stroke-[2.2]" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ scale: 0.6, rotate: 90, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={{ scale: 0.6, rotate: -90, opacity: 0 }}
            transition={ICON_MOTION}
            className="flex items-center justify-center text-fg"
          >
            <Moon className="size-4.5 stroke-[2.2]" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
};
