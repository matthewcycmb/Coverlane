import type { ElementRef, RefObject } from 'react';
import { PixelRatio, Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import type { Size, CropPosition } from './banner-crop';

export async function captureBanner(ref: RefObject<ElementRef<typeof View> | null>, _uri: string, _image: Size, frame: Size, _position: CropPosition): Promise<string> {
  // Android resizes in pixels; iOS's renderer applies the device scale.
  const width = Platform.OS === 'android' ? 1200 : 1200 / PixelRatio.get();
  return captureRef(ref, { format: 'jpg', quality: 0.9, result: 'base64', width, height: width * frame.height / frame.width });
}
