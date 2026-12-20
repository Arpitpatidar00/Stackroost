import { useAppDispatch } from '@/shared/state/hooks';
import { setTheme, type ThemeMode } from '@/shared/state/settingsSlice';
import { useResolvedTheme } from '@/shared/state/useResolvedTheme';
import { originOf, resolveTheme, transitionTheme, type Origin } from '@/shared/lib/themeTransition';

/** Theme changes with the water-tide transition, from a button or any origin. */
export const useThemeTransition = () => {
  const dispatch = useAppDispatch();
  const isDark = useResolvedTheme() === 'dark';

  /** Set a mode (incl. `system`), flooding out from `from` (default: header toggle). */
  const changeTheme = (mode: ThemeMode, from?: Element | Origin) => {
    const origin = from instanceof Element ? originOf(from) : from;
    transitionTheme(resolveTheme(mode), () => dispatch(setTheme(mode)), origin);
  };

  const toggleTheme = (from?: Element | Origin) => changeTheme(isDark ? 'light' : 'dark', from);

  return { toggleTheme, changeTheme, isDark };
};
