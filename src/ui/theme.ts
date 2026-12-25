/**
 * Jotted visual system: black and white.
 * White page, black ink, greys for anything secondary, and one small red dot for recording.
 * Headings can be two-tone: the first words black, the rest grey ("Trip to Tokyo").
 * Geist for everything.
 */
export const C = {
  bg: '#FFFFFF',
  text: '#0E0E0E',
  muted: '#8F8F8F',
  faint: '#BDBDBB',
  /** Light grey fill for cards, inputs and secondary buttons. */
  glass: '#F3F3F2',
  glassStrong: '#E9E9E7',
  card: '#F3F3F2',
  ink: '#0E0E0E',
  surface: '#FFFFFF',
  accent: '#0E0E0E',
  accentInk: '#FFFFFF',
  red: '#E5322D',
  danger: '#E5322D',
  line: '#E6E6E4',
  scrim: 'rgba(0,0,0,0.42)',
};
export type Colors = typeof C;

/** Kept as a hook so screens read colours the same way everywhere. */
export const useC = () => C;

export const F = {
  display: 'Geist_600SemiBold',
  body: 'Geist_400Regular',
  bodyMed: 'Geist_500Medium',
  bodyBold: 'Geist_600SemiBold',
};

export const R = { sm: 12, md: 16, lg: 22, xl: 32, pill: 999 };
export const S = (n: number) => n * 4;
