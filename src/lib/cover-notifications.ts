import { Platform, AppState } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { authStorage } from './auth-storage';
import { coverUploadRequest } from './cover-upload-client';

let activeUser: string | undefined;
export function setCoverNotificationUser(userId: string | undefined) { activeUser = userId; }
if (Platform.OS !== 'web') Notifications.setNotificationHandler({ handleNotification: async notification => {
  const data = notification.request.content.data || {};
  const show = data.type !== 'cover-ready' || (data.userId === activeUser && AppState.currentState !== 'active');
  return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
} });
export async function registerCoverNotifications(userId: string, ask = false, devicePushToken?: Notifications.DevicePushToken): Promise<boolean | null> {
  if (Platform.OS === 'web') return null;
  const capabilities = await coverUploadRequest<{ push: boolean }>(userId, 'capabilities');
  if (!capabilities.push) return null;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('covers', { name: 'Your covers', importance: AndroidImportance.DEFAULT });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted && permission.ios?.status !== IosAuthorizationStatus.PROVISIONAL) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
  if (!projectId) return false;
  // A native token callback must reuse the token it received. Asking APNs for
  // another token here fires the callback again and exhausts the upload API limit.
  const token = (await Notifications.getExpoPushTokenAsync({ projectId, ...(devicePushToken ? { devicePushToken } : {}) })).data;
  // Rotation and account switches rebind this phone to the current verified user.
  await coverUploadRequest(userId, 'device', { token });
  await authStorage.setItem(`coverlane.push.${userId}`, token);
  return true;
}
export function observeCoverNotificationToken(userId: string) {
  return Notifications.addPushTokenListener(token => {
    void registerCoverNotifications(userId, false, token).catch(() => {});
  });
}
export async function unregisterCoverNotifications(userId: string) {
  const token = await authStorage.getItem(`coverlane.push.${userId}`);
  if (token) await coverUploadRequest(userId, 'unregister', { token });
  await authStorage.removeItem(`coverlane.push.${userId}`);
}
