import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A short tap you can feel. On the web it uses vibrate where the browser has it (not iPhone Safari). */
export function tap() {
  if (Platform.OS === 'web') {
    try {
      navigator.vibrate?.(12);
    } catch {}
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}
