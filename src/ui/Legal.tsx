import { Linking, Platform, View } from 'react-native';

import { T } from './kit';
import { S } from './theme';

/** You tab footer: privacy policy, terms and support (App Store needs these reachable in the app), plus data credits. */
const BASE = 'https://anmolgill.cv/studio/jotted';
const LINKS = [
  { label: 'Privacy', url: `${BASE}/privacy` },
  { label: 'Terms', url: `${BASE}/terms` },
  { label: 'Support', url: BASE },
];

const open = (url: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
  else Linking.openURL(url).catch(() => {});
};

export function Legal() {
  return (
    <View style={{ alignItems: 'center', gap: S(2), paddingVertical: S(2) }}>
      <View style={{ flexDirection: 'row', gap: S(4) }}>
        {LINKS.map((l) => (
          <T key={l.label} v="small" onPress={() => open(l.url)} accessibilityRole="link" style={{ textDecorationLine: 'underline' }}>
            {l.label}
          </T>
        ))}
      </View>
    </View>
  );
}
