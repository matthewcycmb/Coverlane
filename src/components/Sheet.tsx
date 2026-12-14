import { useI18n } from '../lib/i18n';
import { Animated, Easing, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { GlassSurface } from './Glass';
import { Icon, type IconName, useTheme, useThemeStyles, type ThemeColors } from './ui';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';

/** One motion owner: the panel translates, the full-screen dim layer only fades. */
export function Sheet({ visible, title, onClose, onDismiss, children }: { visible: boolean; title: string; onClose: () => void; onDismiss?: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const styles = useThemeStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { reduceMotion } = usePreferences();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [content, setContent] = useState(children);
  const offset = useMotionValue(height);
  const [panelHeight, setPanelHeight] = useState(0);
  const [shown, setShown] = useState(false);
  const scrollTop = useRef(0), canDrag = useRef(true), dragStart = useRef(0);
  const position = useRef(height);
  const latest = useRef({ onClose, onDismiss, reduceMotion, visible, panelHeight });
  useEffect(() => { latest.current = { onClose, onDismiss, reduceMotion, visible, panelHeight }; }, [onClose, onDismiss, reduceMotion, visible, panelHeight]);
  useEffect(() => {
    const id = offset.addListener(({ value }) => { position.current = value; });
    return () => offset.removeListener(id);
  }, [offset]);
  useEffect(() => {
    if (visible) {
      // Keep the contents until the closing motion and native dismissal finish.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setContent(children);
      setMounted(true);
    }
  }, [visible, children]);
  useEffect(() => {
    if (!mounted || !shown || !panelHeight) return;
    const travel = panelHeight + 16;
    const remaining = Math.max(0, travel - position.current) / travel;
    const animation = Animated.timing(offset, {
      toValue: visible ? 0 : travel,
      duration: reduceMotion ? 0 : visible ? 380 : Math.max(100, Math.round(280 * remaining)),
      easing: visible || position.current > 7 ? Easing.out(Easing.cubic) : Easing.inOut(Easing.cubic),
      useNativeDriver: nativeAnimation,
    });
    animation.start(({ finished }) => {
      if (!finished || visible) return;
      setMounted(false); setShown(false); setPanelHeight(0);
      if (Platform.OS !== 'ios') latest.current.onDismiss?.();
    });
    return () => animation.stop();
  }, [visible, mounted, shown, panelHeight, reduceMotion, offset]);
  // PanResponder stores these handlers; it never reads their refs during render.
  // eslint-disable-next-line react-hooks/refs
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => { canDrag.current = scrollTop.current <= 1; return false; },
    onMoveShouldSetPanResponderCapture: (_, g) => latest.current.visible && canDrag.current && g.numberActiveTouches === 1 && g.dy > 7 && g.dy > Math.abs(g.dx) * 1.2,
    onPanResponderGrant: () => { dragStart.current = position.current; offset.stopAnimation(value => { dragStart.current = value; }); },
    onPanResponderMove: (_, g) => { offset.setValue(Math.max(0, dragStart.current + g.dy)); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > Math.min(100, latest.current.panelHeight * 0.23) || (g.dy > 20 && g.vy > 0.65)) latest.current.onClose();
      else Animated.spring(offset, { toValue: 0, damping: 28, stiffness: 250, mass: 1, useNativeDriver: nativeAnimation }).start();
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderTerminate: () => { Animated.spring(offset, { toValue: 0, damping: 28, stiffness: 250, useNativeDriver: nativeAnimation }).start(); },
  }), [offset]);
  const travel = panelHeight ? panelHeight + 16 : height;
  return <Modal visible={mounted} transparent animationType="none" presentationStyle="overFullScreen" onRequestClose={onClose} onDismiss={() => latest.current.onDismiss?.()} statusBarTranslucent navigationBarTranslucent onShow={() => setShown(true)}>
    <View style={styles.overlay}>
      <Animated.View testID="menu-backdrop" style={[StyleSheet.absoluteFill, { backgroundColor: '#0008', opacity: offset.interpolate({ inputRange: [0, Math.max(1, travel)], outputRange: [1, 0], extrapolate: 'clamp' }) }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Dismiss menu")} onPress={onClose} style={StyleSheet.absoluteFill} /></Animated.View>
      <Animated.View {...pan.panHandlers} testID="menu-panel" accessibilityViewIsModal onAccessibilityEscape={onClose} onLayout={event => {
        const measured = event.nativeEvent.layout.height;
        if (!panelHeight) { offset.setValue(measured + 16); position.current = measured + 16; }
        if (Math.abs(measured - panelHeight) > 1) setPanelHeight(measured);
      }} style={[styles.panel, { maxHeight: height - insets.top - 24, transform: [{ translateY: offset }] }]}>
      <GlassSurface interactive={false} style={[styles.sheet, { paddingBottom: Math.max(0, insets.bottom - 8) }]}>
        <View onTouchStart={() => { canDrag.current = true; }} style={{ paddingTop: 10, paddingBottom: 2 }}><View style={styles.handle} /><Text style={styles.title}>{title}</Text></View>
        <ScrollView testID="menu-body" style={{ flexGrow: 0, flexShrink: 1 }} bounces={false} onScroll={event => { scrollTop.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>{visible ? children : content}</ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={t("Cancel menu")} onPress={onClose} style={styles.cancel}><Text style={styles.cancelText}>{t("Cancel")}</Text></Pressable>
      </GlassSurface>
      </Animated.View>
    </View>
  </Modal>;
}
export function MenuRow({ title, subtitle, icon, selected, destructive, onPress }: { title: string; subtitle?: string; icon?: IconName; selected?: boolean; destructive?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useThemeStyles(makeStyles);
  const color = selected ? colors.accent : destructive ? colors.danger : colors.text;
  return <Pressable accessibilityRole={selected === undefined ? 'button' : 'radio'} accessibilityLabel={title} aria-checked={selected} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
    {icon && <Icon name={icon} color={color} size={24} />}<View style={{ flex: 1, gap: 4 }}><Text style={{ color, fontSize: 17 }}>{title}</Text>{subtitle && <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>{subtitle}</Text>}</View>{selected && <Icon name="checkmark" color={colors.accent} size={26} />}
  </Pressable>;
}
export function useMenuAction(close: () => void) {
  const pending = useRef<(() => void) | null>(null);
  return {
    choose: (action: () => void) => { pending.current = action; close(); },
    dismissed: () => { const action = pending.current; pending.current = null; action?.(); },
  };
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 8, paddingBottom: 8 },
  panel: { maxWidth: 600, alignSelf: 'center', width: '100%' },
  sheet: { maxHeight: '100%', paddingHorizontal: 22, borderRadius: 32, overflow: 'hidden' },
  handle: { width: 36, height: 4, backgroundColor: '#ffffff55', borderRadius: 3, alignSelf: 'center' },
  title: { color: colors.muted, fontWeight: '600', fontSize: 13, marginTop: 16, marginBottom: 16 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  cancel: { minHeight: 66, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }, cancelText: { color: colors.muted, fontSize: 16, fontWeight: '700' },
});
