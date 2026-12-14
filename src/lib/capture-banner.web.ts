import type { ElementRef, RefObject } from 'react';
import type { View } from 'react-native';
import { bannerGeometry, type Size, type CropPosition } from './banner-crop';

export async function captureBanner(_ref: RefObject<ElementRef<typeof View> | null>, uri: string, image: Size, frame: Size, position: CropPosition): Promise<string> {
  const photo = new globalThis.Image(); photo.crossOrigin = 'anonymous';
  photo.src = uri; await photo.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = Math.round(1200 * frame.height / frame.width);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Could not crop this photo.');
  const geometry = bannerGeometry(image, frame, position), scale = canvas.width / frame.width;
  ctx.drawImage(photo, geometry.left * scale, geometry.top * scale, geometry.width * scale, geometry.height * scale);
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}
