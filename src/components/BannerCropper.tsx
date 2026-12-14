import { useLayoutEffect, useMemo, useRef, useState, type ElementRef } from 'react';
import { Image, Modal, PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { useI18n } from '../lib/i18n';
import { bannerGeometry, INITIAL_CROP, type CropPosition, type Size } from '../lib/banner-crop';
import { captureBanner } from '../lib/capture-banner';
import { Button, IconButton, Message, useTheme } from './ui';

export function BannerCropper({ uri, aspect, onCancel, onSave }: { uri: string; aspect: number; onCancel: () => void; onSave: (base64: string) => Promise<void> }) {
  const { t, errorText } = useI18n(), { colors, s } = useTheme();
  const window = useWindowDimensions();
  const width = Math.min(window.width - 32, (window.height - 280) * aspect, 600);
  const frame = { width, height: width / aspect };
  const [image, setImage] = useState<Size>({ width: 1, height: 1 });
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [position, setPosition] = useState<CropPosition>(INITIAL_CROP);
  const latestPosition = useRef(position);
  useLayoutEffect(() => { latestPosition.current = position; }, [position]);
  const capture = useRef<ElementRef<typeof View>>(null), saving = useRef(false);
  const geometry = bannerGeometry(image, frame, position);
  const imageReady = (width: number, height: number) => {
    if (width > 0 && height > 0) { setImage({ width, height }); setLoaded(true); }
  };
  const imageFailed = () => { setLoaded(false); setError(t('Could not open that photo. Please choose another image.')); };
  const change = (next: CropPosition) => {
    const value = bannerGeometry(image, frame, next);
    setPosition({ x: value.x, y: value.y, zoom: value.zoom });
  };
  const gesture = useRef({ position: INITIAL_CROP, distance: 0, dx: 0, dy: 0, fingers: 0 });
  // The gesture stores its starting crop; rerendering does not reset a drag.
  /* eslint-disable react-hooks/refs -- These callbacks read refs only during touch events. */
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => loaded && !busy,
    onMoveShouldSetPanResponder: () => loaded && !busy,
    onPanResponderGrant: () => { gesture.current = { position: latestPosition.current, distance: 0, dx: 0, dy: 0, fingers: 0 }; },
    onPanResponderMove: (event, state) => {
      const touches = event.nativeEvent.touches;
      const distance = touches.length > 1 ? Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY) : 0;
      if (gesture.current.fingers !== touches.length) gesture.current = { position: latestPosition.current, distance, dx: state.dx, dy: state.dy, fingers: touches.length };
      const start = gesture.current;
      const zoom = Math.max(1, Math.min(4, start.distance && distance ? start.position.zoom * distance / start.distance : start.position.zoom));
      change({ zoom, x: start.position.x * zoom / start.position.zoom + state.dx - start.dx, y: start.position.y * zoom / start.position.zoom + state.dy - start.dy });
    },
    onPanResponderTerminationRequest: () => false,
  // Keep the responder stable while dragging; crop position is read at gesture time.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [loaded, busy, image.width, image.height, width, aspect]);
  /* eslint-enable react-hooks/refs */
  const save = async () => {
    if (!loaded || saving.current) return;
    saving.current = true; setBusy(true); setError('');
    try {
      // Let the latest zoom/drag commit before capturing; overlays are siblings
      // of the capture view and cannot enter the saved image.
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const base64 = await captureBanner(capture, uri, image, frame, position);
      await onSave(base64);
    } catch (e) { setError(errorText(e, 'Could not crop this photo. Try again.')); }
    finally { saving.current = false; setBusy(false); }
  };
  return <Modal visible animationType="slide" onRequestClose={() => { if (!busy) onCancel(); }}>
    <SafeAreaView style={[s.screen, { justifyContent: 'space-between' }]}>
      <View style={[s.row, s.content, { justifyContent: 'space-between', minHeight: 56 }]}><IconButton name="close" label={t('Cancel banner crop')} disabled={busy} onPress={onCancel} /><Text style={[s.heading, { fontSize: 20 }]}>{t('Crop banner')}</Text><View style={{ width: 44 }} /></View>
      <View style={{ alignItems: 'center', gap: 16 }}>
        <View testID="banner-crop-gesture" {...pan.panHandlers} style={frame}>
          <View ref={capture} collapsable={false} testID="banner-crop-frame" style={[frame, { backgroundColor: '#000', overflow: 'hidden' }]}>
            <Image source={{ uri }} resizeMode="stretch" style={{ position: 'absolute', width: geometry.width, height: geometry.height, left: geometry.left, top: geometry.top }} onLoad={event => {
              const source = event.nativeEvent?.source;
              if (source?.width && source.height) imageReady(source.width, source.height);
              // React Native Web emits the browser load event without source dimensions.
              else Image.getSize(uri, imageReady, imageFailed);
            }} onError={imageFailed} />
          </View>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: '#fff9' }]}>
            {[1, 2].map(n => <View key={n} style={{ position: 'absolute', left: `${n * 100 / 3}%`, top: 0, bottom: 0, width: 1, backgroundColor: '#fff5' }} />)}
            {[1, 2].map(n => <View key={n} style={{ position: 'absolute', top: `${n * 100 / 3}%`, left: 0, right: 0, height: 1, backgroundColor: '#fff5' }} />)}
          </View>
        </View>
        <Text style={s.body}>{t('Drag to position. Pinch or use the slider to zoom.')}</Text>
      </View>
      <View style={[s.content, { gap: 14, paddingBottom: 20 }]}>
        {!!error && <Message error>{error}</Message>}
        <Slider accessibilityRole="adjustable" accessibilityValue={{ min: 1, max: 4, now: position.zoom }} accessibilityLabel={t('Banner zoom')} disabled={!loaded || busy} minimumValue={1} maximumValue={4} value={position.zoom} minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.muted} thumbTintColor={colors.accent} onValueChange={zoom => change({ zoom, x: position.x * zoom / position.zoom, y: position.y * zoom / position.zoom })} />
        <Button title={t('Reset crop')} secondary disabled={busy} onPress={() => setPosition(INITIAL_CROP)} />
        <Button title={t(busy ? 'Saving banner…' : 'Use this crop')} disabled={!loaded || busy} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  </Modal>;
}
