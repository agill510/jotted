import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dimensions, PanResponder, Pressable, View, type GestureResponderEvent, type PanResponderGestureState, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import type React from 'react';

/**
 * Jotted motion kit. One feel everywhere: quick springs that settle without wobble,
 * soft fades, and things that grow from where you touched them.
 */
export const SPRING = { damping: 22, stiffness: 260, mass: 0.9 };
export const SOFT = { damping: 26, stiffness: 180, mass: 1 };
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** Shared enter/exit presets. */
export const enterUp = (i = 0) => FadeInDown.duration(380).delay(Math.min(i, 12) * 35).easing(EASE).withInitialValues({ transform: [{ translateY: 14 }] });
export const enterFade = (d = 220) => FadeIn.duration(d).easing(EASE);
export const exitFade = (d = 160) => FadeOut.duration(d);
export const layout = LinearTransition.springify().damping(24).stiffness(220);

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressStyle = StyleProp<ViewStyle> | ((s: { pressed: boolean }) => StyleProp<ViewStyle>);
type PressProps = Omit<PressableProps, 'style'> & { style?: PressStyle; /** How far it shrinks while held. 1 turns it off. */ scale?: number; children?: ReactNode };

/** A Pressable that sinks a little under your finger and springs back. Drop-in for Pressable. */
export function Press({ style, scale = 0.96, onPressIn, onPressOut, children, ...rest }: PressProps) {
  const [pressed, setPressed] = useState(false);
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const resolved = typeof style === 'function' ? style({ pressed }) : style;
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        if (scale !== 1) s.set(withSpring(scale, SPRING));
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        if (scale !== 1) s.set(withSpring(1, SPRING));
        onPressOut?.(e);
      }}
      style={scale === 1 ? resolved : [resolved, anim]}>
      {children}
    </AnimatedPressable>
  );
}

/**
 * Keeps something mounted while it animates out.
 * Returns whether to render it, and a 0→1 progress value that springs open and eases shut.
 */
export function usePresence(open: boolean, outMs = 240): [boolean, SharedValue<number>] {
  const p = useSharedValue(0);
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open) {
      p.value = withSpring(1, SOFT);
      return;
    }
    p.value = withTiming(0, { duration: outMs, easing: Easing.in(Easing.cubic) });
    const t = setTimeout(() => setMounted(false), outMs + 20);
    return () => clearTimeout(t);
  }, [open, outMs, p]);
  return [mounted || open, p];
}

/** Rotates a chevron between closed (0°) and open (180°). */
export function Turn({ open, children }: { open: boolean; children: ReactNode }) {
  const r = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    r.value = withSpring(open ? 1 : 0, SPRING);
  }, [open, r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value * 180}deg` }] }));
  return <Animated.View style={st}>{children}</Animated.View>;
}

/** Gives a quick pop (scale up and settle) whenever `on` changes, e.g. a bookmark being saved. */
export function Pop({ on, children, style }: { on: unknown; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    s.value = 0.7;
    s.value = withSpring(1, { damping: 9, stiffness: 320 });
  }, [on, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}

/** A bar that grows to its size from zero when it appears and glides when the value changes. */
export function Grow({ value, axis = 'height', style, delay = 0 }: { value: number; axis?: 'height' | 'width'; style?: StyleProp<ViewStyle>; delay?: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    const t = setTimeout(() => {
      v.value = withTiming(value, { duration: 650, easing: EASE });
    }, delay);
    return () => clearTimeout(t);
  }, [value, delay, v]);
  const st = useAnimatedStyle(() => (axis === 'height' ? { height: v.value } : { width: `${v.value}%` }));
  return <Animated.View style={[style, st]} />;
}

export { Animated };

type RiseProps = React.ComponentProps<typeof Animated.View> & { /** Stagger position. */ i?: number; /** Fade only, no upward drift. */ fade?: boolean; /** Already in place: no animation (for items below the fold). */ still?: boolean };

/**
 * Fades (and drifts up) into place when it mounts. Unlike Reanimated's `entering` presets, the first frame is
 * already invisible, so nothing flashes at full size before the animation starts on web.
 */
export function Rise({ i = 0, fade, still, style, ...rest }: RiseProps) {
  const v = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(Math.min(i, 12) * 35, withTiming(1, { duration: fade ? 240 : 380, easing: EASE }));
  }, [i, fade, still, v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: fade ? [] : [{ translateY: (1 - v.value) * 14 }] }));
  return <Animated.View {...rest} style={[style, st]} />;
}

/** A tab's content sliding in from the side of the tab you came from (dir -1 = from the left, 1 = from the right). */
export function Slide({ dir, style, ...rest }: React.ComponentProps<typeof Animated.View> & { dir: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(1, { duration: 360, easing: EASE });
  }, [v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ translateX: (1 - v.value) * 28 * dir }] }));
  return <Animated.View {...rest} style={[style, st]} />;
}

/** Expands to its content's height and fades in when open; collapses and fades out when closed. */
export function Reveal({ open, children, style }: { open: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [h, setH] = useState(0);
  const [mounted, p] = usePresence(open, 220);
  const st = useAnimatedStyle(() => ({ height: h * p.value, opacity: p.value }));
  if (!mounted) return null;
  return (
    <Animated.View style={[{ overflow: 'hidden' }, st]}>
      <View style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, style]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * Drag to dismiss, built on PanResponder so it behaves the same on phones and in the browser.
 * axis 'x': swipe right from the left edge (pages). axis 'y': drag down (sheets).
 * Returns handlers for the moving view and its animated style; calls onDone once it's flung away.
 */
export function useDismiss(axis: 'x' | 'y', onDone: () => void, opts: { edge?: number; distance?: number } = {}) {
  const off = useSharedValue(0);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  // The responder is made once; it reads the latest callback through a ref only when a gesture ends.
  // eslint-disable-next-line react-hooks/refs
  const [pr] = useState(() => {
    const far = opts.distance ?? (axis === 'x' ? 120 : 110);
    const grab = (_e: GestureResponderEvent, g: PanResponderGestureState) => {
      if (axis === 'x') return g.dx > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6 && g.moveX - g.dx < (opts.edge ?? 56);
      return g.dy > 8 && g.dy > Math.abs(g.dx) * 1.4;
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) => axis === 'x' && grab(e, g),
      onMoveShouldSetPanResponder: grab,
      onPanResponderMove: (_, g) => {
        off.value = Math.max(0, axis === 'x' ? g.dx : g.dy);
      },
      onPanResponderRelease: (_, g) => {
        const d = axis === 'x' ? g.dx : g.dy;
        const v = axis === 'x' ? g.vx : g.vy;
        if (d > far || (d > 30 && v > 0.6)) {
          off.value = withTiming(axis === 'x' ? 480 : 700, { duration: 200, easing: EASE });
          setTimeout(() => {
            done.current();
            setTimeout(() => (off.value = 0), 300);
          }, 120);
        } else off.value = withSpring(0, SPRING);
      },
      onPanResponderTerminate: () => {
        off.value = withSpring(0, SPRING);
      },
      onPanResponderTerminationRequest: () => false,
    });
  });
  const style = useAnimatedStyle(() => ({ transform: axis === 'x' ? [{ translateX: off.value }] : [{ translateY: off.value }] }));
  return { handlers: pr.panHandlers, style, off };
}

/**
 * Swipe a page sideways to the next (drag left) or previous (drag right) one.
 * Leaves the left edge alone so the edge swipe-back still works there. At the ends it stretches and springs back.
 * `from` slides a freshly opened page in from that side (1 = from the right, -1 = from the left).
 */
export function usePager(go: (dir: 1 | -1) => void, can: (dir: 1 | -1) => boolean, from: 0 | 1 | -1 = 0, opts: { edge?: number; off?: () => boolean } = {}) {
  const off = useSharedValue(from * Dimensions.get('window').width * 0.5);
  const fns = useRef({ go, can, off: opts.off });
  useEffect(() => {
    fns.current = { go, can, off: opts.off };
  });
  useEffect(() => {
    if (from) off.value = withSpring(0, SOFT);
  }, [from, off]);
  // eslint-disable-next-line react-hooks/refs
  const [pr] = useState(() => {
    const edge = opts.edge ?? 56;
    const grab = (_e: GestureResponderEvent, g: PanResponderGestureState) => !fns.current.off?.() && g.moveX - g.dx >= edge && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: grab,
      onMoveShouldSetPanResponder: grab,
      onPanResponderMove: (_, g) => {
        const dir = g.dx < 0 ? 1 : -1;
        off.value = fns.current.can(dir) ? g.dx : g.dx * 0.22;
      },
      onPanResponderRelease: (_, g) => {
        const dir = g.dx < 0 ? 1 : -1;
        const d = Math.abs(g.dx);
        if (fns.current.can(dir) && (d > 90 || (d > 30 && Math.abs(g.vx) > 0.5))) {
          off.value = withTiming(-dir * Dimensions.get('window').width, { duration: 170, easing: EASE });
          setTimeout(() => fns.current.go(dir), 150);
        } else off.value = withSpring(0, SPRING);
      },
      onPanResponderTerminate: () => {
        off.value = withSpring(0, SPRING);
      },
      onPanResponderTerminationRequest: () => false,
    });
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: off.value }], opacity: 1 - Math.min(0.35, Math.abs(off.value) / 1200) }));
  return { handlers: pr.panHandlers, style };
}

/**
 * Swipe a row left to reveal a red Delete behind it; let go past the line (or flick) to delete.
 */
export function SwipeRow({ children, onDelete, label = 'Delete', onRight, rightLabel = 'Hide' }: { children: ReactNode; onDelete: () => void; label?: string; /** Swipe right does this (e.g. hide). */ onRight?: () => void; rightLabel?: string }) {
  const x = useSharedValue(0);
  const h = useSharedValue(-1);
  const del = useRef(onDelete);
  const right = useRef(onRight);
  useEffect(() => {
    del.current = onDelete;
    right.current = onRight;
  });
  // eslint-disable-next-line react-hooks/refs
  const [pr] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => (g.dx < -12 || (g.dx > 12 && !!right.current)) && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (_, g) => {
        x.value = right.current ? g.dx : Math.min(0, g.dx);
      },
      onPanResponderRelease: (_, g) => {
        const out = (to: number, fn: () => void) => {
          x.value = withTiming(to, { duration: 180, easing: EASE });
          h.value = withDelay(140, withTiming(0, { duration: 200, easing: EASE }));
          setTimeout(fn, 330);
        };
        if (g.dx < -140 || (g.dx < -40 && g.vx < -0.7)) out(-520, () => del.current());
        else if (right.current && (g.dx > 140 || (g.dx > 40 && g.vx > 0.7))) out(520, () => right.current?.());
        else x.value = withSpring(0, SPRING);
      },
      onPanResponderTerminate: () => {
        x.value = withSpring(0, SPRING);
      },
      onPanResponderTerminationRequest: () => false,
    })
  );
  const [full, setFull] = useState(0);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const wrap = useAnimatedStyle(() => (h.value < 0 || !full ? {} : { height: full * h.value, opacity: h.value }));
  const back = useAnimatedStyle(() => ({ opacity: Math.min(1, -x.value / 60) }));
  const front = useAnimatedStyle(() => ({ opacity: Math.min(1, x.value / 60) }));
  return (
    <Animated.View style={[{ overflow: 'hidden' }, wrap]} onLayout={(e) => !full && setFull(e.nativeEvent.layout.height)}>
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22, backgroundColor: '#E5322D', alignItems: 'flex-end', justifyContent: 'center', paddingRight: 22 }, back]}>
        <Animated.Text style={{ color: '#fff', fontFamily: 'Geist_500Medium', fontSize: 14 }}>{label}</Animated.Text>
      </Animated.View>
      {onRight ? (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22, backgroundColor: '#0E0E0E', alignItems: 'flex-start', justifyContent: 'center', paddingLeft: 22 }, front]}>
          <Animated.Text style={{ color: '#fff', fontFamily: 'Geist_500Medium', fontSize: 14 }}>{rightLabel}</Animated.Text>
        </Animated.View>
      ) : null}
      <Animated.View {...pr.panHandlers} style={row}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}
