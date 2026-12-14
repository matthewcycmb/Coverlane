import { useI18n } from '../lib/i18n';
import { useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Button, IconButton, useTheme } from './ui';
import { useCollections } from '../lib/collections';
import { usePreferences } from '../lib/preferences';
import { nativeAnimation, useMotionValue } from '../lib/motion';

/** Keep naming in one modal; navigate only after UIKit has dismissed it. */
export function PlaylistComposer({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const collections = useCollections(); const { reduceMotion } = usePreferences();
  const [name, setName] = useState(() => t('My playlist #{number}', { number: collections.playlists.filter(p => p.system !== 'liked').length + 1 }));
  const [visible, setVisible] = useState(true); const input = useRef<ComponentRef<typeof TextInput>>(null);
  const committed = useRef(false); const createdId = useRef<string | null>(null);
  const progress = useMotionValue(0); const insets = useSafeAreaInsets(); const { height } = useWindowDimensions();
  const dismissed = () => { onDismiss(); if (createdId.current) router.push(`/collection/${createdId.current}`); };
  const close = (create: boolean) => {
    if (committed.current || (create && !name.trim())) return;
    committed.current = true;
    if (create) createdId.current = collections.create(name);
    Keyboard.dismiss();
    Animated.timing(progress, { toValue: 0, duration: reduceMotion ? 0 : 280, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeAnimation }).start(() => { setVisible(false); if (Platform.OS === 'android') dismissed(); });
  };
  return <Modal visible={visible} transparent animationType="none" presentationStyle="overFullScreen" onRequestClose={() => close(false)} onDismiss={dismissed} statusBarTranslucent navigationBarTranslucent onShow={() => {
    Animated.timing(progress, { toValue: 1, duration: reduceMotion ? 0 : 380, easing: Easing.out(Easing.cubic), useNativeDriver: nativeAnimation }).start(() => input.current?.focus());
  }}>
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: '#0008', opacity: progress }} />
    <Animated.View style={{ flex: 1, marginTop: insets.top + 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>
      <LinearGradient colors={[colors.elevated, colors.bg]} style={{ flex: 1 }}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 8} style={{ flex: 1 }}>
        <View style={{ alignItems: 'flex-end', padding: 12 }}><IconButton name="close" label={t("Cancel playlist name")} onPress={() => close(false)} /></View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 48, gap: 26 }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{t("Give your playlist a name")}</Text>
          <TextInput ref={input} accessibilityLabel={t("Playlist name")} value={name} onChangeText={setName} maxLength={100} selectTextOnFocus returnKeyType="done" onSubmitEditing={() => close(true)} selectionColor={colors.accent} style={{ width: '100%', color: colors.text, fontSize: 30, fontWeight: '700', textAlign: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line }} />
          <Button title={t("Create playlist")} onPress={() => close(true)} disabled={!name.trim()} style={{ minWidth: 110 }} />
        </View>
      </KeyboardAvoidingView></LinearGradient>
    </Animated.View>
  </Modal>;
}
