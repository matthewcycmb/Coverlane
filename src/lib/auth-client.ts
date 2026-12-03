import { createClient, processLock } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import config from './auth-config.json';
import { authStorage } from './auth-storage';

export const AUTH_REDIRECT = 'coverlane://auth/callback';
WebBrowser.maybeCompleteAuthSession();
export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { storage: authStorage, storageKey: 'coverlane.auth.v1', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce', lock: processLock },
  global: { fetch: (url, options = {}) => fetch(url, { ...options, signal: options.signal || AbortSignal.timeout(15000) }) },
});
let exchanging: Promise<void> | null = null;
let completedCode = '';
export async function exchangeCallback(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'coverlane:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') throw new Error('Invalid Coverlane sign-in link.');
  if (parsed.searchParams.has('error')) throw new Error(parsed.searchParams.get('error_description') || 'Sign-in was cancelled.');
  const code = parsed.searchParams.get('code');
  if (!code) throw new Error('This sign-in link is incomplete. Request a new email or try signing in again.');
  if (completedCode === code) return;
  if (exchanging) return exchanging;
  exchanging = (async () => { const { error } = await supabase.auth.exchangeCodeForSession(code); if (error) throw error; completedCode = code; })().finally(() => { exchanging = null; });
  return exchanging;
}
export async function signInGoogle() {
  const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/auth/callback` : AUTH_REDIRECT;
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } });
  if (error) throw error;
  if (!data.url) throw new Error('Google sign-in is unavailable. Please try again.');
  if (Platform.OS === 'web') { window.location.assign(data.url); return; }
  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
  if (result.type === 'success') await exchangeCallback(result.url);
}
export async function signInApple() {
  if (Platform.OS !== 'ios' || !await Apple.isAvailableAsync()) throw new Error('Sign in with Apple is available on your iPhone. Use Google or email on this device.');
  const nonce = Crypto.randomUUID();
  const credential = await Apple.signInAsync({ requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL], nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce) });
  if (!credential.identityToken) throw new Error('Apple did not return a sign-in token. Please try again.');
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
  if (error) throw error;
  const name = credential.fullName ? Apple.formatFullName(credential.fullName) : '';
  if (name) { const { error: saveError } = await supabase.auth.updateUser({ data: { display_name: name } }); if (saveError) throw saveError; }
}
export async function accountRequest<T>(path: string, body: object = {}): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error('Sign in to your Coverlane account first.');
  const response = await fetch(`${config.supabaseUrl}/functions/v1/mobile-account/${path}`, { method: 'POST', headers: { apikey: config.supabaseKey, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Please try again.'); return result as T;
}
export async function deleteListenerAccount() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in first.');
  const response = await fetch(`${config.supabaseUrl}/functions/v1/web-player/account`, { method: 'DELETE', headers: { Authorization: `Bearer ${data.session.access_token}`, apikey: config.supabaseKey }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('Your account could not be deleted. Please try again.');
  await supabase.auth.signOut({ scope: 'local' });
}
