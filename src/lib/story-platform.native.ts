import { Alert, Linking, PixelRatio, Platform, type View } from 'react-native';
import type { ComponentRef } from 'react';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import Share, { Social } from 'react-native-share';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { isMetaAppId, storyCaptureFileURL, storyCaptureSize, type StoryCoverFrame } from './story-share';
import { translateDevice } from './i18n';

const video = requireOptionalNativeModule<{
  prepare(uri: string, audioURI: string): Promise<string>;
  prepareCard?(canvasURI: string, audioURI: string, videoURI: string | null, frame: StoryCoverFrame): Promise<string>;
  prepareTransparentCard?(canvasURI: string, audioURI: string, videoURI: string | null, frame: StoryCoverFrame): Promise<string>;
  release(uri: string): Promise<void>;
}>('CoverlaneStoryVideo');
export const supportsStoryCardVideo = !!video?.prepareCard;
export const supportsTransparentStoryCard = !!video?.prepareTransparentCard;
export async function prepareStoryCard(canvasURI: string, audioURI: string, videoURI: string | null, frame: StoryCoverFrame, transparent = false) {
  if (transparent) {
    // Never let an older native binary flatten a transparent preview to H.264.
    if (!video?.prepareTransparentCard) throw new Error('Update Coverlane to share transparent videos with music.');
    return video.prepareTransparentCard(storyCaptureFileURL(canvasURI), audioURI, videoURI, frame);
  }
  if (!video?.prepareCard) throw new Error('Update Coverlane to share Stories with music.');
  return video.prepareCard(storyCaptureFileURL(canvasURI), audioURI, videoURI, frame);
}
export const prepareStoryVideo = async (uri: string, audioURI: string) => video ? video.prepare(uri, audioURI) : undefined;
export const releaseStoryVideo = async (uri: string) => {
  // Android resolves a chooser when the recipient is selected, before that app
  // necessarily reads its granted content URI. Keep the file available briefly.
  if (Platform.OS === 'android') setTimeout(() => { void video?.release(uri).catch(() => {}); }, 10 * 60 * 1000);
  else await video?.release(uri);
};
export async function captureStoryView(view: ComponentRef<typeof View>, width: number, height?: number) {
  const ratio = PixelRatio.get();
  const dimensions = await new Promise<{ width: number; height: number }>(resolve => view.measure((_x, _y, w, h) => resolve({ width: w, height: h })));
  if (dimensions.width <= 0 || dimensions.height <= 0) throw new Error('The card is still loading. Please try again.');
  const outputHeight = height ?? width * dimensions.height / dimensions.width;
  return captureRef(view, { format: 'png', quality: 1, result: 'tmpfile', ...storyCaptureSize(width, outputHeight, ratio, Platform.OS) });
}
export const releaseStoryCapture = (uri: string) => {
  if (Platform.OS === 'android') setTimeout(() => releaseCapture(uri), 10 * 60 * 1000);
  else releaseCapture(uri);
};
export async function shareStoryToInstagram(assets: { sticker?: string; background: string; video?: string; url: string; colors: [string, string]; transparent?: boolean }) {
  const appId = Constants.expoConfig?.extra?.instagramAppId;
  if (!isMetaAppId(appId)) throw new Error('Instagram Stories is being set up for Coverlane. You can share this card using More, or copy the song link.');
  const installed = Platform.OS === 'android'
    ? (await Share.isPackageInstalled('com.instagram.android')).isInstalled
    : await Linking.canOpenURL('instagram-stories://share');
  if (!installed) throw new Error('Install Instagram to share to Stories, or choose More to save your card.');
  const confirmed = await new Promise<boolean>(resolve => Alert.alert(
    translateDevice('Add a link to your Story'),
    [assets.transparent ? translateDevice('Instagram may fill the transparent area. Choose More to save the transparent video for apps that support it.') : '',
      translateDevice('We’ll copy the link with your card. In Instagram, tap Stickers → Link → Paste, then Done. Place the link sticker on your card before posting so viewers can open it.')].filter(Boolean).join('\n\n'),
    [{ text: translateDevice('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: translateDevice('Open Instagram'), onPress: () => resolve(true) }],
    { cancelable: true, onDismiss: () => resolve(false) },
  ));
  if (!confirmed) return;
  // iOS adds plain text in the SAME native pasteboard transaction as the
  // assets (withInstagramStoryLink). Never replace it with a later JS write.
  if (Platform.OS !== 'ios') await Clipboard.setStringAsync(assets.url);
  await Share.shareSingle({ social: Social.InstagramStories, appId,
    ...(assets.sticker ? { stickerImage: assets.sticker } : {}),
    ...(assets.video ? { backgroundVideo: assets.video } : { backgroundImage: assets.background }),
    // Do not add a Coverlane background to a transparent movie. Instagram may
    // still composite the video itself; its API has no animated sticker layer.
    ...(assets.transparent ? {} : { backgroundTopColor: assets.colors[0], backgroundBottomColor: assets.colors[1] }),
    // Retained as best-effort attribution for recipients that honor it. These
    // fields alone do not create Instagram's interactive Link sticker.
    attributionURL: assets.url, linkUrl: assets.url, linkText: translateDevice('Listen on Coverlane'),
  });
}
export async function shareSongMessage(channel: 'messages' | 'whatsapp', url: string) {
  if (channel === 'whatsapp') {
    if (!await Linking.canOpenURL('whatsapp://send')) throw new Error('WhatsApp is not installed. Choose Messages or More instead.');
    // Opening the compose screen never sends a message automatically.
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(url)}`);
  } else await Share.shareSingle({ social: Social.Sms, message: url });
}
export async function shareStoryToWhatsApp(url: string, image: string) {
  if (!await Linking.canOpenURL('whatsapp://send')) throw new Error('Install WhatsApp to share this card, or choose More to save it.');
  // WhatsApp owns the recipient/Status picker. Nothing is sent automatically.
  await Share.shareSingle({ social: Social.Whatsapp, message: url, url: image, type: 'image/png' });
}
export async function shareStoryMore(url: string, image: string, title = 'Share song', type = 'image/png') {
  await Share.open({ title, message: url, url: image, type, failOnCancel: false });
}
