export type Size = { width: number; height: number };
export type CropPosition = { x: number; y: number; zoom: number };
export const INITIAL_CROP: CropPosition = { x: 0, y: 0, zoom: 1 };
export function bannerGeometry(image: Size, frame: Size, position: CropPosition) {
  const zoom = Math.max(1, Math.min(4, position.zoom));
  const scale = Math.max(frame.width / image.width, frame.height / image.height) * zoom;
  const width = image.width * scale, height = image.height * scale;
  const x = Math.max(-(width - frame.width) / 2, Math.min((width - frame.width) / 2, position.x));
  const y = Math.max(-(height - frame.height) / 2, Math.min((height - frame.height) / 2, position.y));
  return { width, height, left: (frame.width - width) / 2 + x, top: (frame.height - height) / 2 + y, x, y, zoom };
}
