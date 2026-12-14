import { Image } from 'react-native';
import { useAppIcon } from '../lib/app-icon';

export function AppLogo({ size = 44 }: { size?: number }) {
  const { icon } = useAppIcon();
  return <Image testID="app-logo" accessibilityLabel={`Coverlane, ${icon.name} logo`} source={icon.image} style={{ width: size, height: size, borderRadius: size / 2 }} />;
}
