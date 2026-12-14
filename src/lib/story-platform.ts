import { Share, type View } from 'react-native';
import type { ComponentRef } from 'react';
import type { StoryCoverFrame } from './story-share';

// The mobile editor uses native pasteboard/intent sharing. Web keeps real link
// sharing available without pretending that it can open Instagram's app editor.
export const prepareStoryVideo = async (_uri: string, _audioURI: string): Promise<string | undefined> => undefined;
export const supportsStoryCardVideo = false;
export const supportsTransparentStoryCard = false;
export async function prepareStoryCard(_canvasURI: string, _audioURI: string, _videoURI: string | null, _frame: StoryCoverFrame, _transparent = false): Promise<string> { throw new Error('Open Coverlane on your phone to share directly to Instagram Stories.'); }
export const releaseStoryVideo = async (_uri: string) => {};
export async function captureStoryView(_view: ComponentRef<typeof View>, _width: number, _height?: number): Promise<string> { return ''; }
export const releaseStoryCapture = (_uri: string) => {};
export async function shareStoryToInstagram(_assets: { sticker?: string; background: string; video?: string; url: string; colors: [string, string]; transparent?: boolean }) {
  throw new Error('Open Coverlane on your phone to share directly to Instagram Stories.');
}
export async function shareSongMessage(_channel: 'messages' | 'whatsapp', url: string) { await Share.share({ message: url }); }
export async function shareStoryToWhatsApp(url: string, _image: string) { await Share.share({ message: url }); }
export async function shareStoryMore(url: string, _image: string, _title?: string, _type?: string) { await Share.share({ message: url }); }
