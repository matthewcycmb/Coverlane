import { router } from 'expo-router';
import { useI18n } from '../lib/i18n';
import { ThemePicker } from '../components/ThemePicker';

export default function AppearanceScreen() {
  const { t } = useI18n();
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');
  return <ThemePicker onBack={back} onContinue={back} buttonTitle={t('Done')} />;
}
