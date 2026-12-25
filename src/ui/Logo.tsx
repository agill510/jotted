import { useId } from 'react';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Jotted mark: a J that is a pencil. The stroke of the J is the pencil's body, with the eraser and band
 * on top and a sharpened point where the hook ends. Black on a white tile (inverted), with the icon's
 * faint top-light / bottom-dark fade and a hairline so the tile reads on the white page; no other letters.
 */
export const J_STEM = 'M58 32 V60 a17 17 0 0 1 -34 0 V57';
export const J_TIP = 'M16 55 L24 38 L32 55 Z';
/** Centres the mark (it spans x 16–66, y 10–85) in the 100 box with some room. */
const FIT = 'translate(50 50) scale(0.8) translate(-41 -47.5)';

export function Mark({ color, cut, size }: { color: string; cut: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <G transform={FIT}>
      <Rect x={50} y={10} width={16} height={11} rx={4} fill={color} />
      <Rect x={50} y={24} width={16} height={6} fill={color} />
      <Path d={J_STEM} stroke={color} strokeWidth={16} fill="none" />
      <Path d={J_TIP} fill={color} />
      <Path d="M19.5 45 H28.5" stroke={cut} strokeWidth={2.4} />
      </G>
    </Svg>
  );
}

export function Logo({ size = 108, bare, color = '#0E0E0E' }: { size?: number; bare?: boolean; color?: string }) {
  const id = `jot${useId().replace(/:/g, '')}`;
  if (bare) return <Mark color={color} cut="#FFFFFF" size={size} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Jotted logo">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.5" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor="#EEEEEE" />
        </LinearGradient>
      </Defs>
      <Rect x={0.5} y={0.5} width={99} height={99} rx={23} fill={`url(#${id})`} stroke="rgba(0,0,0,0.1)" strokeWidth={1} />
      <G transform={FIT}>
      <Rect x={50} y={10} width={16} height={11} rx={4} fill={color} />
      <Rect x={50} y={24} width={16} height={6} fill={color} />
      <Path d={J_STEM} stroke={color} strokeWidth={16} fill="none" />
      <Path d={J_TIP} fill={color} />
      <Path d="M19.5 45 H28.5" stroke="#FFFFFF" strokeWidth={2.4} />
      </G>
    </Svg>
  );
}
