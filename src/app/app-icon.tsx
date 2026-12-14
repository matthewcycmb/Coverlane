import { router } from 'expo-router';
import { useI18n } from '../lib/i18n';
import { AppIconPicker } from '../components/AppIconPicker';

export default function AppIconScreen() {
  const { t } = useI18n();
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');
  return <AppIconPicker onBack={back} onContinue={async () => back()} buttonTitle={t('Done')} />;
}
