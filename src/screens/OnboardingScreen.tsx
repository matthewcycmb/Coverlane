import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import * as Apple from 'expo-apple-authentication';
import { useAuth } from '../lib/auth';
import { AUTH_REDIRECT, signInApple, signInGoogle, supabase } from '../lib/auth-client';
import { isOldEnough, useOnboarding } from '../lib/onboarding';
import { OnboardingPlaylist } from '../components/OnboardingPlaylist';
import { OnboardingPicker } from '../components/OnboardingPicker';
import { OnboardingDiscovery } from '../components/OnboardingDiscovery';
import { onboardingDestination } from '../lib/onboarding-state';
import { MusicPreferences } from '../components/MusicPreferences';

const blue = '#90B8F0';
const go = (step: string) => router.push(`/onboarding/${step}` as never);
function Logo({ size = 44 }: { size?: number }) { return <Image accessibilityLabel="Coverlane" source={require('../../assets/icon.png')} style={{ width: size, height: size, borderRadius: size / 2 }} />; }
function Pill({ text, onPress, disabled, busy, primary, outline, small }: { text: string; onPress: () => void; disabled?: boolean; busy?: boolean; primary?: boolean; outline?: boolean; small?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={text} accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [s.pill, primary && { backgroundColor: blue }, outline && s.outline, small && { alignSelf: 'center', minWidth: 100, paddingHorizontal: 30 }, { opacity: busy ? 0.65 : disabled ? 0.4 : pressed ? 0.75 : 1 }]}><Text style={[s.buttonText, outline && { color: '#fff' }]}>{text}</Text></Pressable>;
}
export default function OnboardingScreen() {
  const { step: param } = useLocalSearchParams<{ step: string }>(); const step = param || 'welcome'; const pathname = usePathname();
  const auth = useAuth(), { draft, update, reset } = useOnboarding();
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [note, setNote] = useState(''), [showPassword, setShowPassword] = useState(false);
  const running = useRef(false);
  const [picker, setPicker] = useState<'birthday' | 'gender' | null>(null), [otp, setOtp] = useState('');
  const [resendAt, setResendAt] = useState(0), [now, setNow] = useState(() => Date.now());
  useEffect(() => { void Promise.resolve().then(() => { setError(''); setNote(''); setBusy(false); }); }, [step]);
  useEffect(() => { if (!resendAt) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [resendAt]);
  // A verified OAuth/email session resumes the saved step. Auth never jumps
  // over the birthday/terms gate or into the player before onboarding finishes.
  useEffect(() => {
    if (!auth.user || auth.progressLoading || pathname !== `/onboarding/${step}`) return;
    if (auth.recovery) {
      if (['welcome', 'login', 'verify', 'reset-code'].includes(step)) router.replace('/onboarding/new-password');
      return;
    }
    if (!['welcome', 'login', 'verify'].includes(step)) return;
    const next = onboardingDestination(auth.progress);
    if (next) router.replace(`/onboarding/${next}` as never);
  }, [auth.user, auth.progress, auth.progressLoading, auth.recovery, step, pathname]);
  const run = async (action: () => Promise<void>) => {
    if (running.current) return; running.current = true; setBusy(true); setError(''); setNote('');
    try { await action(); } catch (e) { if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') setError(e instanceof Error ? e.message : 'Please try again.'); } finally { running.current = false; setBusy(false); }
  };
  const advance = async (next: string) => {
    if (auth.user) await auth.saveProgress({ birthday: draft.birthday || null, gender: draft.gender || null, marketing: draft.marketing, terms_version: draft.termsVersion || null, artists: draft.artists, sounds: draft.sounds, notification_status: draft.notificationStatus, step: next });
    go(next);
  };
  const submit = () => run(async () => {
    if (step === 'email') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) throw new Error('Enter a valid email address.'); update({ email: draft.email.trim().toLowerCase() }); go('password'); }
    else if (step === 'password') { if (draft.password.length < 10) throw new Error('Use at least 10 characters.'); go('birthday'); }
    else if (step === 'birthday') { if (!isOldEnough(draft.birthday)) throw new Error('You must be at least 13 to use Coverlane.'); await advance('gender'); }
    else if (step === 'gender') { if (!draft.gender) throw new Error('Choose an option, including “Prefer not to say.”'); await advance('name'); }
    else if (step === 'name') {
      if (!draft.name.trim()) throw new Error('Enter your name.');
      if (!isOldEnough(draft.birthday)) throw new Error('Choose a valid date of birth first.');
      update({ termsVersion: '2026-11-30' });
      if (auth.user) { const { error } = await supabase.auth.updateUser({ data: { display_name: draft.name.trim() } }); if (error) throw error; await auth.saveProgress({ birthday: draft.birthday, gender: draft.gender, marketing: draft.marketing, terms_version: '2026-11-30', step: 'notifications' }); go('notifications'); }
      else {
        const { data, error } = await supabase.auth.signUp({ email: draft.email.trim(), password: draft.password, options: { emailRedirectTo: AUTH_REDIRECT, data: { display_name: draft.name.trim(), birthday: draft.birthday, gender: draft.gender, marketing: draft.marketing, terms_version: '2026-11-30' } } });
        if (error) throw error;
        update({ password: '' });
        if (data.user?.identities?.length === 0) { go('login'); throw new Error('An account may already use this email. Try logging in or resetting your password.'); }
        setResendAt(Date.now() + 60000); go('verify');
      }
    } else if (step === 'verify' || step === 'reset-code') {
      if (!/^\d{6,8}$/.test(otp)) throw new Error('Enter the code from your email.');
      if (step === 'reset-code') auth.setRecovery(true);
      const { error } = await supabase.auth.verifyOtp({ email: draft.email.trim(), token: otp, type: step === 'verify' ? 'signup' : 'recovery' });
      if (error) throw error;
      setOtp(''); // The focused route resumes after the authenticated account finishes loading.
    } else if (step === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: draft.email.trim(), password: draft.password }); if (error) throw error; update({ password: '' });
    } else if (step === 'forgot') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) throw new Error('Enter a valid email address.');
      const { error } = await supabase.auth.resetPasswordForEmail(draft.email.trim(), { redirectTo: `${AUTH_REDIRECT}?recovery=1` }); if (error) throw error;
      setResendAt(Date.now() + 60000); go('reset-code');
    } else if (step === 'new-password') {
      if (draft.password.length < 10) throw new Error('Use at least 10 characters.');
      const { error } = await supabase.auth.updateUser({ password: draft.password }); if (error) throw error;
      update({ password: '' }); auth.setRecovery(false); router.replace('/');
    }
  });
  const notifications = (ask: boolean) => run(async () => {
    let status = 'not-now';
    if (ask && Platform.OS !== 'web') {
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('music', { name: 'New music', importance: 3 });
      const result = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: true } }); status = result.status;
      if (result.granted && auth.user) {
        try {
          const token = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
          const { error } = await supabase.from('cl_push_devices').upsert({ token: token.data, user_id: auth.user.id, platform: Platform.OS, updated_at: new Date().toISOString() }); if (error) throw error;
        } catch { status = 'granted-pending-registration'; }
      }
    }
    update({ notificationStatus: status });
    await auth.saveProgress({ notification_status: status, step: 'artists' }); go('artists');
  });
  const back = () => { if (busy) return; if (step === 'birthday' && auth.user) { void run(() => auth.signOut()); return; } if (auth.recovery) { auth.setRecovery(false); } if (router.canGoBack()) router.back(); else { reset(); router.replace('/onboarding/welcome'); } };

  const alerts = <>{!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}{!!note && <Text style={s.note}>{note}</Text>}</>;

  if (step === 'welcome') return <SafeAreaView style={s.root}><ScrollView contentContainerStyle={s.welcome} bounces={false} showsVerticalScrollIndicator={false}><View style={{ alignSelf: 'center' }}><Logo /></View><Text style={s.welcomeTitle}>Your favorite covers.{"\n"}Free on Coverlane.</Text><View style={{ gap: 10 }}><Pill primary text="Sign up free" onPress={() => go('email')} disabled={busy} /><Pressable accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={busy} style={[s.pill, s.outline]} onPress={() => void run(signInGoogle)}><Ionicons name="logo-google" size={22} color="#fff" style={{ position: 'absolute', left: 20 }} /><Text style={[s.buttonText, { color: '#fff' }]}>Continue with Google</Text></Pressable>{Platform.OS === 'ios' ? <View pointerEvents={busy ? 'none' : 'auto'} style={{ borderWidth: 1, borderColor: '#858585', borderRadius: 24, overflow: 'hidden' }}><Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.CONTINUE} buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK} cornerRadius={24} style={{ height: 48, width: '100%' }} onPress={() => void run(signInApple)} /></View> : Platform.OS === 'web' ? <Pill outline text="Continue with Apple" onPress={() => void run(signInApple)} disabled={busy} /> : null}</View>{alerts}<Pressable accessibilityRole="button" style={s.login} onPress={() => go('login')}><Text style={s.bold}>Log in</Text></Pressable></ScrollView></SafeAreaView>;

  if (step === 'artists' || step === 'styles') return <OnboardingDiscovery key={step} artists={step === 'artists'} busy={busy} alerts={alerts} onContinue={() => void run(() => advance(step === 'artists' ? 'styles' : 'languages'))} onSkipCovers={() => void run(() => advance('languages'))} />;
  if (step === 'languages') return <SafeAreaView style={s.root}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 24, gap: 24, paddingBottom: 60 }}><Text accessibilityRole="header" style={s.title}>Music you connect with.</Text><MusicPreferences />{alerts}<Pill text="Continue" busy={busy} onPress={() => void run(() => advance('playlist'))} /></ScrollView></SafeAreaView>;
  if (step === 'notifications') return <SafeAreaView style={s.root}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.notification}><View style={s.notificationArt}><View style={[s.mockNotification, { left: 8, top: 0, backgroundColor: '#bbb' }]} /><View style={[s.mockNotification, { left: 4, top: 5, backgroundColor: '#ddd' }]} /><View style={s.mockNotification}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Logo size={10} /><Text style={{ color: '#888', fontSize: 6 }}>COVERLANE</Text></View><View style={{ width: 116, height: 5, backgroundColor: '#c9c9c9', marginTop: 5 }} /><View style={{ width: 60, height: 5, backgroundColor: '#c9c9c9', marginTop: 4 }} /></View></View><Text accessibilityRole="header" style={s.centerTitle}>Turn on push notifications.</Text><Text style={[s.centerDescription, { color: '#fff', marginBottom: 64 }]}>Get updates about new covers,{"\n"}your favorite artists, and more.</Text><Pill text="Turn on notifications" busy={busy} onPress={() => void notifications(true)} /><Pressable accessibilityRole="button" disabled={busy} onPress={() => void notifications(false)} style={{ padding: 18 }}><Text style={s.bold}>Not now</Text></Pressable><Text style={{ color: '#fff', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 52 }}>Manage your notification categories in Settings anytime.</Text>{alerts}</ScrollView></SafeAreaView>;
  if (['playlist', 'playlist-name', 'playlist-songs', 'loading', 'ready', 'playlist-view'].includes(step)) return <OnboardingPlaylist step={step} />;

  const titles: Record<string, string> = { email: 'What’s your email?', password: 'Create a password', birthday: 'What’s your date of birth?', gender: 'What’s your gender?', name: 'What’s your name?', verify: 'Check your email', login: 'Email address', forgot: 'Reset your password', 'reset-code': 'Check your email', 'new-password': 'Choose a new password' };
  const emailInput = <TextInput accessibilityLabel={step === 'login' || step === 'forgot' ? 'Email address' : titles.email} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email" value={draft.email} onChangeText={email => update({ email })} placeholder="Email address" placeholderTextColor="#ddd" style={s.input} returnKeyType="next" onSubmitEditing={() => void submit()} />;
  const passwordInput = <View style={s.password}><TextInput accessibilityLabel={step === 'login' ? 'Password' : titles.password} autoCapitalize="none" autoCorrect={false} secureTextEntry={!showPassword} textContentType={step === 'login' ? 'password' : 'newPassword'} value={draft.password} onChangeText={password => update({ password })} placeholder={step === 'login' ? 'Password' : ''} placeholderTextColor="#ddd" style={[s.input, { flex: 1, paddingRight: 50 }]} onSubmitEditing={() => void submit()} /><Pressable accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} onPress={() => setShowPassword(!showPassword)} style={s.eye}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={22} color="#fff" /></Pressable></View>;
  return <SafeAreaView style={s.root}><View style={s.topbar}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12} style={s.back}><Ionicons name="chevron-back" size={26} color="#fff" /></Pressable><Text style={s.topTitle}>{['login', 'forgot', 'reset-code', 'new-password'].includes(step) ? 'Log in' : 'Create account'}</Text><View style={{ width: 44 }} /></View><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.form}><Text accessibilityRole="header" style={s.title}>{titles[step] || 'Continue with Coverlane'}</Text>
    {['email', 'forgot'].includes(step) && emailInput}
    {['password', 'new-password'].includes(step) && passwordInput}
    {step === 'email' && <Text style={s.hint}>You’ll need to confirm this email later.</Text>}
    {['password', 'new-password'].includes(step) && <Text style={s.hint}>Use at least 10 characters.</Text>}
    {['birthday', 'gender'].includes(step) && <Pressable accessibilityRole="button" accessibilityLabel={`Select your ${step === 'birthday' ? 'date of birth' : 'gender'}${draft[step as 'birthday' | 'gender'] ? `, ${draft[step as 'birthday' | 'gender']}` : ''}`} style={s.input} onPress={() => setPicker(step as 'birthday' | 'gender')}><Text style={{ color: '#fff', fontSize: 17 }}>{step === 'birthday' ? (draft.birthday ? new Date(`${draft.birthday}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'Select your date of birth') : draft.gender || 'Select your gender'}</Text><Ionicons name="chevron-down" color="#fff" size={16} /></Pressable>}


    {step === 'name' && <><TextInput accessibilityLabel="What’s your name?" value={draft.name} onChangeText={name => update({ name })} autoComplete="name" textContentType="name" maxLength={60} style={[s.input, { backgroundColor: '#414141' }]} /><Text style={s.hint}>This appears on your Coverlane profile.</Text><View style={s.divider} /><Text style={s.legal}>By tapping on “{auth.user ? 'Continue' : 'Create account'}”, you agree to the Coverlane Terms of Use.</Text><Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://coverlane.app/terms/')}><Text style={s.legalLink}>Terms of Use</Text></Pressable><Text style={s.legal}>To learn more about how Coverlane collects, uses, shares and protects your personal data, please see the Coverlane Privacy Policy.</Text><Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://coverlane.app/privacy/')}><Text style={s.legalLink}>Privacy Policy</Text></Pressable><Pressable accessibilityRole="checkbox" accessibilityLabel="Receive news and music updates" accessibilityState={{ checked: draft.marketing }} style={s.consent} onPress={() => update({ marketing: !draft.marketing })}><Text style={s.consentText}>I’d like to receive news and music updates from Coverlane.</Text><View style={[s.checkbox, draft.marketing && { backgroundColor: blue }]}>{draft.marketing && <Ionicons name="checkmark" size={17} color="#111" />}</View></Pressable></>}
    {step === 'login' && <View>{emailInput}<Text style={[s.title, { marginTop: 25 }]}>Password</Text>{passwordInput}<Pressable accessibilityRole="button" onPress={() => go('forgot')}><Text style={s.legalLink}>Forgot your password?</Text></Pressable></View>}
    {['verify', 'reset-code'].includes(step) && <><Text style={[s.legal, { marginBottom: 20 }]}>{step === 'reset-code' ? 'If an account uses this email, we’ve sent a reset code to ' : 'Enter the confirmation code sent to '}{draft.email}.</Text><TextInput accessibilityLabel="Email verification code" keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={8} value={otp} onChangeText={value => setOtp(value.replace(/\D/g, ''))} style={[s.input, { letterSpacing: 6, fontSize: 24 }]} /><Pressable accessibilityRole="button" disabled={busy || now < resendAt} style={{ paddingVertical: 16 }} onPress={() => void run(async () => { const r = step === 'verify' ? await supabase.auth.resend({ type: 'signup', email: draft.email, options: { emailRedirectTo: AUTH_REDIRECT } }) : await supabase.auth.resetPasswordForEmail(draft.email, { redirectTo: `${AUTH_REDIRECT}?recovery=1` }); if (r.error) throw r.error; setResendAt(Date.now() + 60000); setNote('New code sent. Check your inbox and spam folder.'); })}><Text style={s.legalLink}>{now < resendAt ? `Resend in ${Math.ceil((resendAt - now) / 1000)}s` : 'Resend code'}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => go(step === 'verify' ? 'email' : 'forgot')}><Text style={s.legalLink}>Use a different email</Text></Pressable></>}
    {alerts}<View style={{ marginTop: step === 'name' ? 'auto' : 32, paddingTop: step === 'name' ? 30 : 0 }}><Pill small busy={busy} text={step === 'name' ? auth.user ? 'Continue' : 'Create account' : step === 'login' ? 'Log in' : step === 'forgot' ? 'Send code' : step === 'new-password' ? 'Save password' : step === 'verify' || step === 'reset-code' ? 'Verify email' : 'Next'} disabled={busy || ((step === 'email' || step === 'forgot') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) || ((step === 'password' || step === 'new-password') && draft.password.length < 10) || (step === 'birthday' && !draft.birthday) || (step === 'gender' && !draft.gender) || (step === 'name' && !draft.name.trim()) || (step === 'login' && (!draft.email.trim() || !draft.password))} onPress={() => void submit()} /></View>
  </ScrollView></KeyboardAvoidingView>{picker && <OnboardingPicker kind={picker} value={draft[picker]} onClose={() => setPicker(null)} onSave={value => { update({ [picker]: value }); setPicker(null); }} />}</SafeAreaView>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111' }, welcome: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 32, paddingTop: 36, paddingBottom: 25, width: '100%', maxWidth: 540, alignSelf: 'center' }, welcomeTitle: { fontSize: 32, lineHeight: 37, fontWeight: '800', letterSpacing: -1.1, textAlign: 'center', color: '#fff', marginTop: 28, marginBottom: 40 }, pill: { minHeight: 48, borderRadius: 26, backgroundColor: '#fff', paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' }, outline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#858585' }, buttonText: { color: '#111', fontSize: 16, fontWeight: '700' }, google: { position: 'absolute', left: 20, color: '#fff', fontWeight: '700', fontSize: 23 }, bold: { fontSize: 16, fontWeight: '700', color: '#fff' }, login: { padding: 20, alignItems: 'center', marginTop: 6 }, topbar: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }, back: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, topTitle: { color: '#fff', fontSize: 16, fontWeight: '700' }, form: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, width: '100%', maxWidth: 540, alignSelf: 'center' }, title: { fontSize: 24, lineHeight: 29, fontWeight: '700', color: '#fff', marginBottom: 4, letterSpacing: -0.65 }, input: { height: 48, paddingHorizontal: 16, color: '#fff', fontSize: 16, backgroundColor: '#727272', borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, password: { position: 'relative', flexDirection: 'row' }, eye: { position: 'absolute', right: 0, top: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, hint: { color: '#fff', fontSize: 11, lineHeight: 16, marginTop: 7 }, divider: { backgroundColor: '#333', height: 1, marginHorizontal: 16, marginTop: 20, marginBottom: 36 }, legal: { color: '#fff', fontSize: 11, lineHeight: 16, marginBottom: 5 }, legalLink: { color: blue, fontWeight: '600', fontSize: 11, marginBottom: 21, marginTop: 5 }, consent: { flexDirection: 'row', gap: 15, alignItems: 'center', marginTop: 12 }, checkbox: { width: 24, height: 24, borderWidth: 1, borderColor: '#777', borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, consentText: { flex: 1, color: '#fff', fontSize: 11, lineHeight: 16 }, error: { color: '#ffb0aa', fontSize: 14, lineHeight: 20, marginTop: 16 }, note: { color: '#b3b3b3', fontSize: 14, lineHeight: 20, marginTop: 16 }, discovery: { flex: 1, maxWidth: 540, width: '100%', alignSelf: 'center' }, discoveryTitle: { color: '#fff', fontWeight: '800', letterSpacing: -0.9, marginBottom: 20 }, search: { backgroundColor: '#fff', height: 44, borderRadius: 4, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, rowGap: 28 }, artistLabel: { color: '#fff', fontWeight: '600', fontSize: 13, lineHeight: 18, textAlign: 'center', minHeight: 36 }, badge: { width: 26, height: 26, borderRadius: 13, backgroundColor: blue, alignItems: 'center', justifyContent: 'center', position: 'absolute', right: 0, top: 1 }, soundName: { color: '#fff', fontSize: 17, fontWeight: '800', position: 'absolute', left: 10, right: 8, bottom: 12 }, selectionFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 30 }, selectionCount: { color: '#b3b3b3', fontSize: 12, textAlign: 'center', marginBottom: 12 }, notification: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 0, paddingBottom: 42, maxWidth: 540, width: '100%', alignSelf: 'center' }, notificationArt: { width: 154, height: 64, marginTop: 115, marginBottom: 42 }, mockNotification: { position: 'absolute', top: 10, left: 0, width: 146, height: 50, padding: 8, borderRadius: 6, backgroundColor: '#fff' }, centerTitle: { color: '#fff', textAlign: 'center', fontSize: 24, fontWeight: '800', marginBottom: 18 }, centerDescription: { color: '#b3b3b3', textAlign: 'center', fontSize: 16, lineHeight: 24, marginBottom: 30 }, ready: { flex: 1, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 40, width: '100%', maxWidth: 480 }, selectedPortraits: { flexDirection: 'row', justifyContent: 'center', marginBottom: 35 }, readyTitle: { color: '#fff', fontSize: 36, fontWeight: '800', textAlign: 'center', marginBottom: 16 },
});
