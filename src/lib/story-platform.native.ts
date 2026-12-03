import { Linking, PixelRatio, type View } from 'react-native';
import type { ComponentRef } from 'react';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import Share, { Social } from 'react-native-share';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { isMetaAppId } from './story-share';

const video = requireOptionalNativeModule<{ prepare(uri: string, audioURI: string): Promise<string>; release(uri: string): Promise<void> }>('CoverlaneStoryVideo');
export const prepareStoryVideo = async (uri: string, audioURI: string) => video ? video.prepare(uri, audioURI) : undefined;
export const releaseStoryVideo = async (uri: string) => { await video?.release(uri); };
export async function captureStoryView(view: ComponentRef<typeof View>, width: number, height?: number) {
  const ratio = PixelRatio.get();
  const dimensions = await new Promise<{ width: number; height: number }>(resolve => view.measure((_x, _y, w, h) => resolve({ width: w, height: h })));
  if (dimensions.width <= 0 || dimensions.height <= 0) throw new Error('The card is still loading. Please try again.');
  const outputHeight = height ?? width * dimensions.height / dimensions.width;
  return captureRef(view, { format: 'png', quality: 1, result: 'tmpfile', width: width / ratio, height: outputHeight / ratio });
}
export const releaseStoryCapture = releaseCapture;
export async function shareStoryToInstagram(assets: { sticker: string; background: string; video?: string; url: string; colors: [string, string] }) {
  const appId = Constants.expoConfig?.extra?.instagramAppId;
  if (!isMetaAppId(appId)) throw new Error('Instagram Stories is being set up for Coverlane. You can share this card using More, or copy the song link.');
  if (!await Linking.canOpenURL('instagram-stories://share')) throw new Error('Install Instagram to share to Stories, or choose More to save your card.');
  await Share.shareSingle({ social: Social.InstagramStories, appId,
    stickerImage: assets.sticker,
    ...(assets.video ? { backgroundVideo: assets.video } : { backgroundImage: assets.background }),
    backgroundTopColor: assets.colors[0], backgroundBottomColor: assets.colors[1],
    attributionURL: assets.url, linkUrl: assets.url, linkText: 'Listen on Coverlane',
  });
}
export async function shareSongMessage(channel: 'messages' | 'whatsapp', url: string) {
  if (channel === 'whatsapp') {
    if (!await Linking.canOpenURL('whatsapp://send')) throw new Error('WhatsApp is not installed. Choose Messages or More instead.');
    // Opening the compose screen never sends a message automatically.
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(url)}`);
  } else await Share.shareSingle({ social: Social.Sms, message: url });
}
export async function shareStoryMore(url: string, image: string) {
  await Share.open({ title: 'Share song', message: url, url: image, type: 'image/png', failOnCancel: false });
}
