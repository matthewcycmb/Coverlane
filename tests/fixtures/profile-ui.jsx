import { useEffect, useState } from 'react';
import { Image, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ProfileButton, ProfileMenu } from '../../src/components/ProfileMenu';
import EditProfile from '../../src/app/edit-profile';
import { PaletteProvider } from '../../src/lib/theme';
import { Button } from '../../src/components/ui';
import { controls, useCreator, useFixture } from './profile-state';
import { File, Paths } from 'expo-file-system';

export default function ProfileFixture({ image }) {
  useEffect(() => { controls.configure({ image }); }, [image]);
  return <SafeAreaProvider><PaletteProvider><Contents /></PaletteProvider></SafeAreaProvider>;
}
function Contents() {
  const fixture = useFixture(), creator = useCreator();
  const name = creator.account?.profile.name || fixture.preferences.name;
  const banner = creator.account ? creator.photoUrl(creator.account.profile.banner) : fixture.preferences.banner;
  const owner = creator.account?.username || 'listener';
  const [imageInfo, setImageInfo] = useState('');
  useEffect(() => {
    if (!banner || Platform.OS === 'web') return;
    let active = true;
    void (async () => {
      const file = new File(Paths.document, `verified-banner-${owner}.jpg`);
      if (banner.startsWith('data:')) await file.write(banner.split(',')[1], { encoding: 'base64' });
      else await new File(banner).copy(file);
      Image.getSize(file.uri, (width, height) => { if (active) setImageInfo(`Saved image: ${width} x ${height}`); });
    })();
    return () => { active = false; };
  }, [banner, owner]);
  if (fixture.route === '/edit-profile') return <EditProfile />;
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#121212' }}><ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
    <Text style={{ color: 'white' }}>Profile regression fixture</Text>
    <ProfileButton />
    <Text testID="selected-name" style={{ color: 'white' }}>{name}</Text>
    <Text testID="saved-image-info" style={{ color: 'white' }}>{imageInfo}</Text>
    {banner && <Image testID="saved-banner" source={{ uri: banner }} style={{ width: '100%', aspectRatio: creator.account ? 1 / .62 : 390 / (Platform.OS === 'web' ? 198 : 258) }} />}
    {['alice', 'bob', null].map(username => <Button key={username || 'listener'} title={`Use ${username || 'listener'}`} onPress={() => void controls.select(username)} />)}
    <Button title="Edit active profile" onPress={controls.openEditor} />
    <Text testID="last-route" style={{ color: 'white' }}>{fixture.route}</Text>
  </ScrollView><ProfileMenu /></SafeAreaView>;
}
