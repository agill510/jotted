import { View, type StyleProp, type ViewStyle } from 'react-native';

import { bars } from '../lib/summarize';
import { C } from './theme';

/** Loudness bars. Bars before `progress` (0..1) are drawn in `on`, the rest in `off`. */
export function Wave({ levels, n = 40, height = 22, on = C.text, off = '#C9C9C7', progress = 1, gap = 2, width = 2, style }: { levels: number[]; n?: number; height?: number; on?: string; off?: string; progress?: number; gap?: number; width?: number; style?: StyleProp<ViewStyle> }) {
  const b = bars(levels, n);
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', height, gap }, style]}>
      {b.map((v, i) => (
        <View key={i} style={{ width, height: Math.max(3, v * height), borderRadius: width, backgroundColor: i / n < progress ? on : off }} />
      ))}
    </View>
  );
}

export { useAudio } from './useAudio';
