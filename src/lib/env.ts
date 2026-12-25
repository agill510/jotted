import { Platform } from 'react-native';

export const APP_NAME = 'Jotted';

/** The installable web app (home-screen build) starts empty; the demo build has sample notes. */
export const WEB_APP = Platform.OS === 'web' && process.env.EXPO_PUBLIC_DEMO === '0';
export const DEMO = Platform.OS === 'web' && process.env.EXPO_PUBLIC_DEMO !== '0';

/**
 * iOS home-screen web apps (iOS 26) get a window that already stops above the home indicator
 * while still reporting a bottom safe-area inset. Then the inset would lift floating bars twice.
 */
export const SHORT_WINDOW =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  ((window.navigator as { standalone?: boolean }).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches) &&
  window.innerHeight < window.screen.height - 24;

/** Where floating bottom bars sit. */
export const dockBottom = (insetBottom: number) => (SHORT_WINDOW ? 12 : Math.max(insetBottom - 8, 16));
