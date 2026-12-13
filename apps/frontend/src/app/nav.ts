import type { IconName } from '../components/Icon.tsx';

export type NavItem = { to: string; label: string; icon: IconName };

/** The main destinations: bottom bar on mobile, side menu on desktop (same order). */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'בית', icon: 'home' },
  { to: '/today', label: 'היום', icon: 'today' },
  { to: '/catalog', label: 'קטלוג', icon: 'book' },
  { to: '/stats', label: 'סטטיסטיקות', icon: 'stats' },
  { to: '/profile', label: 'פרופיל', icon: 'user' },
];
