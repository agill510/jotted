import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WEB_APP } from '../lib/env';
import { Animated, Press as Pressable, Rise, SPRING, useDismiss, usePresence } from './motion';
import { C, F, R, S } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 20, color = C.text }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

type V = 'hero' | 'h1' | 'h2' | 'h3' | 'num' | 'body' | 'label' | 'small' | 'caps';
type TProps = TextProps & { v?: V; color?: string };
export function T({ v = 'body', color, style, ...rest }: TProps) {
  const tone = v === 'label' || v === 'small' ? C.muted : v === 'caps' ? '#555555' : C.text;
  return <Text {...rest} style={[t[v], { color: color ?? tone }, style]} />;
}

/** Two-tone heading: the first part in black, the rest in grey ("Trip to Tokyo"). */
export function Two({ a, b, v = 'h1', style, lines }: { a: string; b?: string; v?: V; style?: StyleProp<TextStyle>; lines?: number }) {
  return (
    <T v={v} style={style} numberOfLines={lines}>
      {a}
      {b ? <Text style={{ color: C.muted }}>{' ' + b}</Text> : null}
    </T>
  );
}

/** Split a title so its last word is grey, the way the headings in Jotted read. */
export const splitTitle = (s: string): [string, string | undefined] => {
  const w = s.trim().split(/\s+/);
  if (w.length < 2) return [s.trim(), undefined];
  return [w.slice(0, -1).join(' '), w[w.length - 1]];
};

export const t = StyleSheet.create({
  hero: { fontFamily: F.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.6 },
  h1: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.3 },
  h2: { fontFamily: F.display, fontSize: 22, lineHeight: 27, letterSpacing: -0.6 },
  h3: { fontFamily: F.bodyBold, fontSize: 15.5, lineHeight: 21, letterSpacing: -0.2 },
  num: { fontFamily: F.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.6 },
  body: { fontFamily: F.body, fontSize: 15.5, lineHeight: 23, letterSpacing: -0.1 },
  label: { fontFamily: F.body, fontSize: 14, lineHeight: 19, letterSpacing: -0.1 },
  small: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17 },
  caps: { fontFamily: F.bodyMed, fontSize: 11.5, lineHeight: 16, letterSpacing: 1, textTransform: 'uppercase' },
});

/** A plain grey box (cards, chips and inputs sit on it). */
export function Glass({ children, style, tint }: { children?: ReactNode; style?: StyleProp<ViewStyle>; strong?: boolean; tint?: string }) {
  return <View style={[{ backgroundColor: tint ?? C.glass, overflow: 'hidden' }, style]}>{children}</View>;
}

/**
 * Square-ish icon button. soft: light grey. solid: black. plain: no fill. outline: hairline ring.
 */
export function IconBtn({ icon, onPress, label, size = 44, kind = 'soft', color, dot, disabled }: { icon: IconName; onPress: () => void; label: string; size?: number; kind?: 'soft' | 'solid' | 'plain' | 'outline'; color?: string; dot?: boolean; disabled?: boolean }) {
  const bg = kind === 'solid' ? C.ink : kind === 'soft' ? C.glass : 'transparent';
  const fg = color ?? (kind === 'solid' ? '#fff' : C.text);
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} scale={0.88} style={disabled && { opacity: 0.4 }}>
      <View style={[k.round, { width: size, height: size, borderRadius: Math.round(size * 0.32), backgroundColor: bg }, kind === 'outline' && { borderWidth: 1, borderColor: C.line, borderRadius: size / 2 }]}>
        <Icon name={icon} size={Math.round(size * 0.46)} color={fg} />
        {dot ? <View style={[k.dot, { top: size * 0.2, right: size * 0.2 }]} /> : null}
      </View>
    </Pressable>
  );
}

/** A small grey label pill, like the "Trip to Tokyo" crumb at the top of a page. */
export function Pill({ label, icon, color, small, dark }: { label: string; icon?: IconName; color?: string; small?: boolean; dark?: boolean }) {
  const fg = color ?? (dark ? '#fff' : C.text);
  return (
    <View style={[k.pill, small && { height: 26, paddingHorizontal: S(2.5) }, { backgroundColor: dark ? C.ink : C.glass }]}>
      {icon ? <Icon name={icon} size={small ? 12 : 14} color={fg} /> : null}
      <Text numberOfLines={1} style={[k.pillText, small && { fontSize: 12 }, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Card({ children, style, onPress, i = 0, still, onLongPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void; i?: number; still?: boolean }) {
  const body = (
    <Rise i={i} still={still}>
      <View style={[k.card, style]}>{children}</View>
    </Rise>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} scale={0.975}>
      {body}
    </Pressable>
  );
}

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger' | 'quiet' | 'soft';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  small?: boolean;
};
export function Btn({ label, onPress, kind = 'primary', icon, style, disabled, small }: BtnProps) {
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : kind === 'quiet' ? C.muted : C.text;
  const bg = kind === 'primary' ? C.ink : kind === 'soft' ? C.glass : 'transparent';
  const border = kind === 'ghost' || kind === 'danger' ? { borderWidth: 1, borderColor: C.line } : null;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} scale={0.96} style={[disabled && { opacity: 0.4 }, style]}>
      <View style={[k.btn, small && k.btnSmall, { backgroundColor: bg }, border]}>
        {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
        <Text style={[k.btnText, small && { fontSize: 14.5 }, { color: fg }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} scale={0.94} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <View style={[k.chip, { backgroundColor: on ? C.ink : C.glass }]}>
        {icon ? <Icon name={icon} size={14} color={on ? '#fff' : C.text} /> : null}
        <Text style={[k.chipText, { color: on ? '#fff' : C.text }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Screen({ children, title, right, bottom = S(34) }: { children: ReactNode; title?: ReactNode; right?: ReactNode; bottom?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: insets.top + S(WEB_APP ? 5 : 3), paddingBottom: insets.bottom + bottom, paddingHorizontal: S(5), gap: S(5) }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      {title ? (
        <View style={k.head}>
          {typeof title === 'string' ? <T v="h1">{title}</T> : title}
          {right}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}

/** Bottom sheet: a floating white card with round corners, over a dimmed page. */
export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [mounted, p] = usePresence(open);
  const drag = useDismiss('y', onClose);
  const off = drag.off;
  const scrim = useAnimatedStyle(() => ({ opacity: p.value * (1 - Math.min(1, off.value / 500)) }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(p.value, [0, 1], [560, 0]) + off.value }] }));
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim }, scrim]}>
        <Pressable style={{ flex: 1 }} scale={1} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View {...drag.handlers} style={[k.sheet, { bottom: Math.max(insets.bottom - 14, 8), paddingBottom: S(5) }, panel]}>
        <View style={k.grab} />
        {children}
      </Animated.View>
    </Modal>
  );
}

/** In-app confirm, since alert() is unavailable in some hosts. */
export function Confirm({ open, title, body, yes, no = 'Cancel', onYes, onClose, danger, stack }: { open: boolean; title: string; body?: string; yes: string; no?: string; onYes: () => void; onClose: () => void; danger?: boolean; stack?: boolean }) {
  const [mounted, p] = usePresence(open, 180);
  const scrim = useAnimatedStyle(() => ({ opacity: p.value }));
  const box = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: interpolate(p.value, [0, 1], [0.92, 1]) }, { translateY: interpolate(p.value, [0, 1], [12, 0]) }] }));
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[k.center, { backgroundColor: C.scrim }, scrim]}>
        <Animated.View style={[k.dialog, box]}>
          <T v="h2">{title}</T>
          {body ? <T v="label" style={{ marginTop: S(2) }}>{body}</T> : null}
          <View style={{ flexDirection: stack ? 'column-reverse' : 'row', gap: S(2), marginTop: S(5) }}>
            <Btn label={no} kind="soft" onPress={onClose} style={stack ? undefined : { flex: 1 }} />
            <Btn label={yes} kind="primary" onPress={() => { onClose(); onYes(); }} style={stack ? undefined : { flex: 1 }} />
          </View>
          {danger ? null : null}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** Options in a grey pill; a black thumb slides to the chosen one. */
export function Segment<V extends string>({ value, options, onChange, style }: { value: V; options: { id: V; label: string }[]; onChange: (v: V) => void; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  const x = useSharedValue(idx);
  useEffect(() => {
    x.value = withSpring(idx, SPRING);
  }, [idx, x]);
  const itemW = w ? (w - 8) / options.length : 0;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * itemW }] }));
  return (
    <View style={[seg.wrap, style]}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none" />
      {itemW ? <Animated.View pointerEvents="none" style={[seg.thumb, { width: itemW }, slide]} /> : null}
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} scale={0.96} style={seg.item} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[seg.text, { color: on ? '#fff' : '#333333' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  wrap: { flexDirection: 'row', alignSelf: 'stretch', borderRadius: R.pill, padding: 4, backgroundColor: C.glass },
  item: { flex: 1, height: 38, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  thumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: R.pill, backgroundColor: C.ink },
  text: { fontFamily: F.bodyMed, fontSize: 14 },
});

/** Centered empty state with one action. */
export function Empty({ icon, title, body, action, onAction }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <Rise style={{ alignItems: 'center', paddingVertical: S(12), paddingHorizontal: S(6), gap: S(2) }}>
      <View style={{ width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: S(2), backgroundColor: C.glass }}>
        <Icon name={icon} size={28} />
      </View>
      <T v="h2" style={{ textAlign: 'center' }}>{title}</T>
      <T v="label" style={{ textAlign: 'center' }}>{body}</T>
      {action && onAction ? <Btn label={action} onPress={onAction} small style={{ marginTop: S(4) }} /> : null}
    </Rise>
  );
}

/** Uppercase section label with an optional grey note on the right ("TODAY      4 notes"). */
export function Caps({ label, right, style }: { label: string; right?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[k.head, style]}>
      <T v="caps">{label}</T>
      {right ? <T v="small">{right}</T> : null}
    </View>
  );
}

export const k = StyleSheet.create({
  card: { borderRadius: R.lg, padding: S(3.5), backgroundColor: C.glass },
  round: { alignItems: 'center', justifyContent: 'center' },
  rim: { borderWidth: 1, borderColor: C.line },
  dot: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  btn: { minHeight: 54, borderRadius: R.md, paddingHorizontal: S(5), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S(2) },
  btnSmall: { minHeight: 44, borderRadius: 14, paddingHorizontal: S(4) },
  btnText: { fontFamily: F.bodyMed, fontSize: 15.5 },
  chip: { paddingHorizontal: S(3.5), height: 36, borderRadius: R.pill, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6 },
  chipText: { fontFamily: F.bodyMed, fontSize: 14 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: S(3.5), borderRadius: R.pill, maxWidth: 220 },
  pillText: { fontFamily: F.bodyMed, fontSize: 14, lineHeight: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheet: { position: 'absolute', left: 8, right: 8, maxHeight: '90%', borderRadius: 34, paddingHorizontal: S(5), paddingTop: S(2.5), backgroundColor: C.bg, overflow: 'hidden' },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: S(4), backgroundColor: '#DADADA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: S(6) },
  dialog: { width: '100%', maxWidth: 380, borderRadius: 28, padding: S(6), backgroundColor: C.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
});
